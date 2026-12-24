import { HttpClient, HttpParams } from '@angular/common/http';
import { Component, computed, effect, inject, input, resource, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  CreateDepartureRequest, DepartureDto, HotelDto, HotelMappingDto, ProgramDetail, UpdateProgramRequest,
} from '../../core/api.types';
import { t } from '../../core/i18n/i18n';
import { problemMessage } from '../../core/problem';
import { placeName } from '../../core/program-format';
import { OdDatePipe } from '../../shared/pipes/date.pipe';
import { TPipe } from '../../shared/pipes/t.pipe';
import {
  Banner, ButtonDirective, Card, DialogService, EmptyState, Field, Icon, InputDirective, PageHeader, Pill, Sheet,
  Skeleton, TabOption, Tabs, ToastService,
} from '../../shared/ui';
import { DateField } from '../../shared/ui/date-field/date-field';
import { MonthGrid, monthGrid, nightsBetween, shiftMonth } from './calendar';
import {
  CONTENT_LIMITS, ContentDraft, ProgramTab, checkTitle, draftFrom, draftProblems, expectedDays, toRequest,
} from './program-content.model';
import { ProgramContentForm } from './program-content-form';
import { ProgramGallery } from './program-gallery';
import { ProgramItinerary } from './program-itinerary';
import { AdminProgramReadiness } from './program-readiness';
import { programStatusLabel, programTone } from './programs';

/** One program: what agencies read, its photos, the departures and hotels they can book, and whether it can go live. */
@Component({
  selector: 'app-admin-program-detail',
  imports: [
    FormsModule, RouterLink, OdDatePipe, TPipe,
    Banner, ButtonDirective, Card, DateField, EmptyState, Field, Icon, InputDirective, PageHeader, Pill, Sheet, Skeleton, Tabs,
    AdminProgramReadiness, ProgramContentForm, ProgramGallery, ProgramItinerary,
  ],
  templateUrl: './program-detail.html',
  styleUrl: './program-detail.scss',
})
export class AdminProgramDetail {
  private readonly http = inject(HttpClient);
  private readonly dialogs = inject(DialogService);
  private readonly toasts = inject(ToastService);

  readonly id = input.required<string>();

  readonly tab = signal<ProgramTab>('content');
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly editOpen = signal(false);
  readonly departureOpen = signal(false);
  readonly hotelOpen = signal(false);
  readonly calendar = signal<{ year: number; month: number } | null>(null);

  readonly tone = programTone;
  readonly statusLabel = programStatusLabel;
  readonly today = new Date().toISOString().slice(0, 10);
  readonly descriptionMax = CONTENT_LIMITS.description;

  readonly loaded = resource({
    params: () => ({ id: this.id() }),
    loader: ({ params }) => firstValueFrom(this.http.get<ProgramDetail>(`/api/v1/programs/${params.id}`)),
  });
  readonly program = computed(() => this.loaded.value() ?? null);
  readonly subtitle = computed(() => {
    const p = this.program();
    if (!p) return '';
    return [
      p.destination ? placeName(p.destination.name, p.destination.country) : '',
      t('programEditor.supplier', { code: p.providerCode }),
      p.season ?? '',
      `/${p.slug}`,
    ].filter(Boolean).join(' · ');
  });

  /** Every hotel of the destination; attached ones are filtered from it. */
  readonly hotels = resource({
    params: () => {
      const destinationId = this.program()?.destinationId;
      return destinationId ? { destinationId } : undefined;
    },
    loader: ({ params }) => firstValueFrom(this.http.get<HotelDto[]>(
      '/api/v1/hotels', { params: new HttpParams().set('destinationId', params.destinationId) })),
  });
  readonly availableHotels = computed(() => {
    const ids = new Set(this.program()?.hotelIds ?? []);
    return (this.hotels.value() ?? []).filter(h => !ids.has(h.id));
  });

  /** Which attached hotels have a code at the program's supplier. */
  readonly mappings = resource({
    params: () => {
      const p = this.program();
      return p && p.hotelIds.length > 0 ? { ids: p.hotelIds, provider: p.providerCode } : undefined;
    },
    loader: async ({ params }) => {
      const lists = await Promise.all(params.ids.map(id =>
        firstValueFrom(this.http.get<HotelMappingDto[]>(`/api/v1/hotels/${id}/mappings`))));
      const mapped = new Set<string>();
      lists.forEach((list, i) => {
        if (list.some(m => m.providerCode === params.provider)) mapped.add(params.ids[i]);
      });
      return mapped;
    },
  });

  /** The content and itinerary being edited; saved together with one PUT. */
  readonly draft = signal<ContentDraft | null>(null);
  private baseline = '';

  readonly readiness = computed(() => this.program()?.readiness ?? null);
  readonly blocking = computed(() =>
    (this.readiness()?.checks ?? []).filter(c => c.required && !c.passed).map(c => checkTitle(c).toLowerCase()));
  readonly expected = computed(() => {
    const p = this.program();
    return p ? expectedDays(p) : null;
  });

  readonly tabs = computed<TabOption[]>(() => {
    const p = this.program();
    return [
      { value: 'content', label: t('programEditor.tabContent') },
      { value: 'itinerary', label: t('programEditor.tabItinerary'), count: this.draft()?.itinerary.length ?? null },
      { value: 'gallery', label: t('programEditor.tabGallery'), count: p?.images.length ?? null },
      { value: 'departures', label: t('programEditor.tabDepartures'), count: p?.departures.length ?? null },
      { value: 'hotels', label: t('nav.hotels'), count: p?.hotelIds.length ?? null },
    ];
  });

  readonly grid = computed<MonthGrid | null>(() => {
    const p = this.program();
    if (!p) return null;
    const marks = new Map<string, 'ok' | 'warn'>();
    for (const d of p.departures) marks.set(d.startDate, d.transportNote?.trim() ? 'ok' : 'warn');
    const focus = this.calendar() ?? this.defaultMonth(p.departures);
    return monthGrid(focus.year, focus.month, marks);
  });

  readonly dow = t('programEditor.weekdays').split(' ');

  edit: UpdateProgramRequest = { name: '', season: '', description: '' };
  departure: CreateDepartureRequest = { startDate: '', endDate: '', transportNote: '' };
  hotelToAttach = '';

  constructor() {
    // A reload (after any save) refreshes the draft unless the operator has unsaved edits.
    effect(() => {
      const p = this.program();
      if (!p) return;
      untracked(() => {
        if (this.draft() === null || !this.dirty()) this.resetDraft(p);
      });
    });
  }

  /** Called from the template on every change detection; the draft is a plain object edited by ngModel. */
  dirty(): boolean {
    const d = this.draft();
    const p = this.program();
    return !!d && !!p && JSON.stringify(toRequest(d, p.slug)) !== this.baseline;
  }

  problems(): string[] {
    const d = this.draft();
    return d ? draftProblems(d) : [];
  }

  canPublish(): boolean {
    const p = this.program();
    return !!p && p.status === 'Draft' && !!p.readiness?.canPublish && !this.dirty();
  }

  publishBlockedBy(): string | null {
    if (this.dirty()) return t('programEditor.saveFirst');
    const missing = this.blocking();
    return missing.length > 0 ? t('programEditor.missing', { items: missing.join(', ') }) : null;
  }

  isMapped(hotelId: string): boolean | null {
    const mapped = this.mappings.value();
    return mapped ? mapped.has(hotelId) : null;
  }

  nights(): number {
    return nightsBetween(this.departure.startDate, this.departure.endDate);
  }

  setTab(value: string): void {
    this.tab.set(value as ProgramTab);
  }

  go(target: ProgramTab | 'details'): void {
    if (target === 'details') this.openEdit();
    else this.tab.set(target);
  }

  shift(by: number): void {
    const g = this.grid();
    if (g) this.calendar.set(shiftMonth(g.year, g.month, by));
  }

  discard(): void {
    const p = this.program();
    if (p) this.resetDraft(p);
    this.error.set(null);
  }

  async saveContent(): Promise<void> {
    const p = this.program();
    const d = this.draft();
    if (!p || !d) return;
    const problems = draftProblems(d);
    if (problems.length > 0) {
      this.error.set(problems.join(' '));
      return;
    }
    const request = toRequest(d, p.slug);
    await this.act(async () => {
      const saved = await firstValueFrom(this.http.put<ProgramDetail>(`/api/v1/programs/${p.id}/content`, request));
      // The server normalises (trims, lowercases tags); start again from what it stored.
      this.resetDraft(saved);
    }, t('programEditor.contentSaved'));
  }

  openEdit(): void {
    const p = this.program();
    if (!p) return;
    this.edit = { name: p.name, season: p.season ?? '', description: p.description ?? '' };
    this.error.set(null);
    this.editOpen.set(true);
  }

  async saveEdit(): Promise<void> {
    const p = this.program();
    if (!p || !this.edit.name.trim()) return;
    await this.act(() => firstValueFrom(this.http.put<ProgramDetail>(`/api/v1/programs/${p.id}`, {
      name: this.edit.name.trim(), season: this.edit.season?.trim() || null, description: this.edit.description?.trim() || null,
    })), t('programEditor.saved'), () => this.editOpen.set(false));
  }

  openDeparture(): void {
    this.departure = { startDate: '', endDate: '', transportNote: '' };
    this.error.set(null);
    this.departureOpen.set(true);
  }

  departureValid(): boolean {
    return !!this.departure.startDate && !!this.departure.endDate && this.nights() > 0;
  }

  async addDeparture(): Promise<void> {
    const p = this.program();
    if (!p || !this.departureValid()) return;
    await this.act(() => firstValueFrom(this.http.post<DepartureDto>(`/api/v1/programs/${p.id}/departures`, {
      startDate: this.departure.startDate, endDate: this.departure.endDate,
      transportNote: this.departure.transportNote?.trim() || null,
    })), t('programEditor.departureAdded'), () => this.departureOpen.set(false));
  }

  openHotel(): void {
    this.hotelToAttach = this.availableHotels()[0]?.id ?? '';
    this.error.set(null);
    this.hotelOpen.set(true);
  }

  async attachHotel(): Promise<void> {
    const p = this.program();
    if (!p || !this.hotelToAttach) return;
    await this.act(() => firstValueFrom(this.http.post(`/api/v1/programs/${p.id}/hotels/${this.hotelToAttach}`, {})),
      t('programEditor.hotelAttached'), () => this.hotelOpen.set(false));
  }

  async publish(): Promise<void> {
    const p = this.program();
    if (!p || !this.canPublish()) return;
    const open = (p.readiness?.checks ?? []).filter(c => !c.required && !c.passed);
    const decision = await this.dialogs.confirm({
      title: t('programEditor.publishTitle', { name: p.name }),
      message: open.length > 0
        ? `${t('programEditor.publishMessage')} ${t(open.length === 1 ? 'programEditor.publishOpenOne' : 'programEditor.publishOpenMany', {
          n: open.length, items: open.map(c => checkTitle(c).toLowerCase()).join(', '),
        })}`
        : `${t('programEditor.publishMessage')} ${t('programEditor.publishKeeps')}`,
      facts: [{ label: t('programEditor.readinessScore'), value: `${p.readiness?.score ?? 0} / 100` }],
      confirmLabel: t('programEditor.publish'),
    });
    if (!decision) return;
    await this.act(() => firstValueFrom(this.http.post<ProgramDetail>(`/api/v1/programs/${p.id}/publish`, {})),
      t('programEditor.published', { name: p.name }));
  }

  reload(): void {
    this.loaded.reload();
  }

  private resetDraft(p: ProgramDetail): void {
    const draft = draftFrom(p);
    this.baseline = JSON.stringify(toRequest(draft, p.slug));
    this.draft.set(draft);
  }

  private defaultMonth(departures: DepartureDto[]): { year: number; month: number } {
    const next = departures.map(d => d.startDate).filter(d => d >= this.today).sort()[0]
      ?? departures.map(d => d.startDate).sort().at(-1)
      ?? this.today;
    const [y, m] = next.split('-').map(Number);
    return { year: y, month: m - 1 };
  }

  private async act(request: () => Promise<unknown>, done: string, after?: () => void): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await request();
      this.loaded.reload();
      this.toasts.show(done);
      after?.();
    } catch (err) {
      this.error.set(problemMessage(err, t('programEditor.saveFailed')));
    } finally {
      this.busy.set(false);
    }
  }
}
