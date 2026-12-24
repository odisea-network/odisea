import { Component, computed, effect, inject, input, resource, signal, viewChild } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  CommissionBase, CommissionRequest, CommissionType, LedgerContractDraftDto, LedgerReservationDto, LedgerReservationStatus,
  SaveLedgerReservationRequest,
} from '../../../core/api.types';
import { AuthService } from '../../../core/auth.service';
import { formatDate, formatMoney } from '../../../core/format';
import { MessageKey, t } from '../../../core/i18n/i18n';
import { localizedProblem, problemCode } from '../../../core/problem';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { TPipe } from '../../../shared/pipes/t.pipe';
import {
  Banner, ButtonDirective, Card, Crumb, EmptyState, Field, Icon, InputDirective, PageHeader, Sheet, Skeleton,
  ToastService,
} from '../../../shared/ui';
import { DateField } from '../../../shared/ui/date-field/date-field';
import { MoneyField } from '../../../shared/ui/money-field/money-field';
import { LedgerApi } from './ledger-api';
import {
  CURRENCIES, ScheduleRow, isoToday, previewCommission, scheduleValid, toInstallments,
} from './ledger.model';
import { LedgerScheduleEditor } from './schedule-editor';

export interface FormModel {
  operatorId: string;
  reference: string;
  holderName: string;
  bookedOn: string;
  travelStart: string;
  travelEnd: string;
  operatorTotal: number | null;
  currency: string;
  customerSale: number | null;
  status: LedgerReservationStatus;
  notes: string;
  commissionType: CommissionType | '';
  commissionRate: number | null;
  commissionBase: CommissionBase;
  commissionAmount: number | null;
  reason: string;
}

export function emptyForm(): FormModel {
  return {
    operatorId: '', reference: '', holderName: '', bookedOn: isoToday(), travelStart: '', travelEnd: '',
    operatorTotal: null, currency: 'EUR', customerSale: null, status: 'Confirmed', notes: '',
    commissionType: '', commissionRate: null, commissionBase: 'OperatorTotal', commissionAmount: null, reason: '',
  };
}

export function formOf(r: LedgerReservationDto): FormModel {
  const c = r.commission;
  const manual = c !== null && (c.type === 'Fixed' || c.base === 'Manual');
  return {
    operatorId: r.tourOperatorId, reference: r.reference, holderName: r.holderName, bookedOn: r.bookedOn,
    travelStart: r.travelStart, travelEnd: r.travelEnd ?? '', operatorTotal: r.operatorTotal, currency: r.currency,
    customerSale: r.customerSaleAmount, status: r.status, notes: r.notes ?? '',
    // A percentage with a typed amount is stored as a manual amount; the form shows it as a fixed sum.
    commissionType: c === null ? '' : manual ? 'Fixed' : 'Percent',
    commissionRate: c?.rate ?? null,
    commissionBase: c !== null && c.base === 'CustomerSale' ? 'CustomerSale' : 'OperatorTotal',
    commissionAmount: manual ? c.expectedAmount : null,
    reason: '',
  };
}

export function commissionOf(form: FormModel): CommissionRequest | null {
  if (form.commissionType === '') return null;
  return form.commissionType === 'Fixed'
    ? { type: 'Fixed', rate: null, base: 'Manual', amount: form.commissionAmount }
    : { type: 'Percent', rate: form.commissionRate, base: form.commissionBase, amount: null };
}

/** What can be changed on an existing reservation, as the user sees it; the commission is one item. */
export const CONFLICT_KEYS = [
  'operatorId', 'reference', 'holderName', 'bookedOn', 'travelStart', 'travelEnd', 'operatorTotal', 'currency',
  'customerSale', 'commission', 'notes',
] as const;
export type ConflictKey = typeof CONFLICT_KEYS[number];

const COMMISSION_KEYS = ['commissionType', 'commissionRate', 'commissionBase', 'commissionAmount'] as const;

function valueOf(form: FormModel, key: ConflictKey): string {
  return key === 'commission'
    ? COMMISSION_KEYS.map(k => String(form[k] ?? '')).join('|')
    : String(form[key] ?? '').trim();
}

/**
 * After a version conflict: what someone else changed since the user opened the form (`before` →
 * `theirs`) and the user's form does not already say. Their own edits are never part of it.
 */
export function conflictKeys(before: FormModel, theirs: FormModel, mine: FormModel): ConflictKey[] {
  return CONFLICT_KEYS.filter(k => valueOf(theirs, k) !== valueOf(before, k) && valueOf(theirs, k) !== valueOf(mine, k));
}

/**
 * Three-way merge after a conflict: what only the other person changed is taken over, what only the
 * user changed stays. Items both changed differently are left as the user typed them, for the user
 * to decide (see conflictKeys).
 */
export function mergeAfterConflict(
  before: FormModel, theirs: FormModel, mine: FormModel, locked: readonly ConflictKey[] = [],
): { form: FormModel; taken: ConflictKey[]; reverted: ConflictKey[] } {
  // Items the user may no longer change (a payment arrived meanwhile) go back to what is recorded.
  const reverted = locked.filter(k => valueOf(theirs, k) !== valueOf(mine, k));
  const taken = CONFLICT_KEYS.filter(k => !locked.includes(k)
    && valueOf(theirs, k) !== valueOf(before, k) && valueOf(mine, k) === valueOf(before, k));
  const form = [...reverted, ...taken].reduce((f, key) => takeTheirs(f, theirs, key), mine);
  return { form, taken, reverted };
}

/** What an existing reservation's form lets the user change once payments are recorded. */
export function lockedByPayments(hasPayments: boolean, isAdmin: boolean): ConflictKey[] {
  if (!hasPayments) return [];
  return isAdmin ? ['currency'] : ['currency', 'operatorTotal', 'operatorId'];
}

/** The user's form with one item taken from what is recorded now. */
export function takeTheirs(mine: FormModel, theirs: FormModel, key: ConflictKey): FormModel {
  if (key !== 'commission') return { ...mine, [key]: theirs[key] };
  return {
    ...mine,
    commissionType: theirs.commissionType, commissionRate: theirs.commissionRate,
    commissionBase: theirs.commissionBase, commissionAmount: theirs.commissionAmount,
  };
}

const CONFLICT_LABELS: Record<ConflictKey, MessageKey> = {
  operatorId: 'ledger.form.operator', reference: 'ledger.form.reference', holderName: 'ledger.form.holder',
  bookedOn: 'ledger.form.bookedOn', travelStart: 'ledger.form.travelStart', travelEnd: 'ledger.form.travelEnd',
  operatorTotal: 'ledger.form.operatorTotal', currency: 'ledger.form.currency', customerSale: 'ledger.form.customerSale',
  commission: 'ledger.form.sectionCommission', notes: 'ledger.form.notes',
};

/** The draft's field names; anything else in `reviewFields` is ignored. */
export const DRAFT_FIELDS = [
  'operatorName', 'reference', 'holderName', 'bookedOn', 'travelStart', 'travelEnd', 'operatorTotal', 'currency',
  'customerSaleAmount', 'commission', 'installments',
] as const;
export type DraftField = typeof DRAFT_FIELDS[number];

export interface AppliedDraft {
  form: FormModel;
  rows: ScheduleRow[];
  /** Fields to look at again: the reader's doubts plus what the form could not take as it was. */
  review: DraftField[];
  /** Nothing usable was found in the document. */
  empty: boolean;
  /** The document's currency when the form does not offer it; its amounts are then left out. */
  unsupportedCurrency: string | null;
}

/**
 * Lays a contract draft over the form. A value the document did not give leaves what the user
 * already typed; the schedule is replaced only when the document has one.
 */
export function applyDraft(current: FormModel, rows: ScheduleRow[], draft: LedgerContractDraftDto): AppliedDraft {
  const review = new Set<DraftField>(DRAFT_FIELDS.filter(f => draft.reviewFields.includes(f)));
  // Amounts in a currency the form cannot record would be saved under the wrong one: they are not taken over.
  const foreign = draft.currency !== null && !(CURRENCIES as readonly string[]).includes(draft.currency);
  const form: FormModel = {
    ...current,
    operatorId: draft.tourOperatorId ?? current.operatorId,
    reference: draft.reference ?? current.reference,
    holderName: draft.holderName ?? current.holderName,
    bookedOn: draft.bookedOn ?? current.bookedOn,
    travelStart: draft.travelStart ?? current.travelStart,
    travelEnd: draft.travelEnd ?? current.travelEnd,
    operatorTotal: foreign ? current.operatorTotal : draft.operatorTotal ?? current.operatorTotal,
    customerSale: foreign ? current.customerSale : draft.customerSaleAmount ?? current.customerSale,
  };
  if (foreign) {
    review.add('currency');
    review.add('operatorTotal');
    if (draft.installments.length > 0) review.add('installments');
  } else if (draft.currency !== null) {
    form.currency = draft.currency;
  }
  if (draft.operatorName !== null && draft.tourOperatorId === null) review.add('operatorName');

  const c = foreign && draft.commission?.type === 'Fixed' ? null : draft.commission;
  if (draft.commission !== null && c === null) review.add('commission');
  if (c !== null) {
    form.commissionType = c.type;
    form.commissionRate = c.type === 'Percent' ? c.rate : null;
    form.commissionBase = c.base === 'CustomerSale' ? 'CustomerSale' : 'OperatorTotal';
    form.commissionAmount = c.type === 'Fixed' ? c.amount : null;
  }

  const empty = draft.operatorName === null && draft.reference === null && draft.holderName === null
    && draft.bookedOn === null && draft.travelStart === null && draft.travelEnd === null && draft.operatorTotal === null
    && draft.customerSaleAmount === null && draft.commission === null && draft.installments.length === 0;
  return {
    form,
    rows: draft.installments.length > 0 && !foreign
      ? draft.installments.map(i => ({ label: i.label, amount: i.amount, dueDate: i.dueDate }))
      : rows,
    review: DRAFT_FIELDS.filter(f => review.has(f)),
    empty,
    unsupportedCurrency: foreign ? draft.currency : null,
  };
}

/** Create or edit one ledger reservation. The schedule is entered here on create and edited on the reservation page later. */
@Component({
  selector: 'app-ledger-reservation-form',
  imports: [
    FormsModule, RouterLink, MoneyPipe, TPipe,
    Banner, ButtonDirective, Card, DateField, EmptyState, Field, Icon, InputDirective, MoneyField, PageHeader, Sheet,
    Skeleton, LedgerScheduleEditor,
  ],
  templateUrl: './reservation-form.html',
  styleUrl: './reservation-form.scss',
})
export class LedgerReservationForm {
  private readonly api = inject(LedgerApi);
  private readonly router = inject(Router);
  private readonly toasts = inject(ToastService);
  private readonly auth = inject(AuthService);

  /** Route parameter; absent on `/new`. */
  readonly id = input<string>();

  protected readonly currencies = CURRENCIES;
  protected readonly today = isoToday();
  protected readonly isAdmin = computed(() => this.auth.user()?.role === 'AgencyAdmin');

  protected form = emptyForm();
  protected readonly rows = signal<ScheduleRow[]>([]);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly operators = resource({ loader: () => this.api.operators(false) });
  protected readonly existing = resource({
    params: () => this.id(),
    loader: ({ params }) => this.api.get(params),
  });

  /** Only asked for a new reservation; a failed check simply leaves the action hidden. */
  protected readonly importAvailable = resource({
    params: () => (this.id() === undefined ? true : undefined),
    loader: () => this.api.importAvailable().catch(() => false),
  });
  protected readonly reading = signal(false);
  protected readonly importError = signal<string | null>(null);
  protected readonly importNote = signal<string | null>(null);
  protected readonly review = signal<DraftField[]>([]);
  protected readonly contract = signal<File | null>(null);
  protected attachContract = true;

  /** A resource's value() throws while it is in its error state; these read it only when there is one. */
  protected readonly loadedExisting = computed(() => (this.existing.hasValue() ? this.existing.value() : undefined));
  protected readonly operatorList = computed(() => (this.operators.hasValue() ? this.operators.value() ?? [] : []));

  /** The recorded values the form was opened with; a conflict is measured against them. */
  private opened: FormModel | null = null;
  private appliedId: string | null = null;
  /** Set after a version conflict: what was recorded before and what is recorded now. */
  protected readonly conflict = signal<
    { stale: boolean; before: FormModel; theirs: FormModel; taken: string; locked: string; differed: boolean } | null
  >(null);
  /** The main form: a field holding text the portal could not read keeps it invalid. */
  private readonly mainForm = viewChild<NgForm>('mainForm');

  protected readonly operatorSheet = signal(false);
  protected operatorName = '';
  protected readonly operatorError = signal<string | null>(null);

  protected readonly crumbs = computed<Crumb[]>(() => {
    const list: Crumb[] = [{ label: t('ledger.form.crumb'), link: '/agency/ledger/reservations' }];
    const existing = this.loadedExisting();
    if (existing) list.push({ label: existing.reference, link: ['/agency/ledger/reservations', existing.id] });
    return list;
  });

  constructor() {
    effect(() => {
      // Filled once per reservation: a later reload (after a conflict) must not overwrite what the user typed.
      const existing = this.loadedExisting();
      if (!existing || existing.id === this.appliedId) return;
      this.appliedId = existing.id;
      this.form = formOf(existing);
      this.opened = formOf(existing);
    });
  }

  protected get hasPayments(): boolean {
    return (this.loadedExisting()?.payments ?? []).some(p => !p.isVoided);
  }

  /** After a payment the price is a correction to recorded money: admin only, with a reason. */
  protected get priceLocked(): boolean {
    return this.hasPayments && !this.isAdmin();
  }

  protected get needsReason(): boolean {
    const existing = this.loadedExisting();
    return !!existing && this.hasPayments
      && (this.form.operatorTotal !== existing.operatorTotal || this.form.operatorId !== existing.tourOperatorId);
  }

  protected get commissionPreview(): number | null {
    const f = this.form;
    return previewCommission(f.commissionType, f.commissionRate, f.commissionBase, f.operatorTotal, f.customerSale, f.commissionAmount);
  }

  protected get valid(): boolean {
    const f = this.form;
    return !!f.operatorId && !!f.reference.trim() && !!f.holderName.trim() && !!f.bookedOn && !!f.travelStart
      && f.operatorTotal !== null && f.operatorTotal >= 0
      && (!this.needsReason || !!f.reason.trim())
      && (this.id() !== undefined || scheduleValid(this.rows()))
      && !this.mainForm()?.invalid;
  }

  protected conflictRows(): { key: ConflictKey; label: string; theirs: string; mine: string }[] {
    const conflict = this.conflict();
    if (!conflict) return [];
    return conflictKeys(conflict.before, conflict.theirs, this.form).map(key => ({
      key,
      label: t(CONFLICT_LABELS[key]),
      theirs: this.describe(conflict.theirs, key),
      mine: this.describe(this.form, key),
    }));
  }

  protected takeTheirs(key: ConflictKey): void {
    const conflict = this.conflict();
    if (conflict) this.form = takeTheirs(this.form, conflict.theirs, key);
  }

  protected takeAllTheirs(): void {
    for (const row of this.conflictRows()) this.takeTheirs(row.key);
  }

  private describe(f: FormModel, key: ConflictKey): string {
    switch (key) {
      case 'operatorId': {
        const existing = this.loadedExisting();
        return this.operatorList().find(o => o.id === f.operatorId)?.name
          ?? (existing?.tourOperatorId === f.operatorId ? existing.tourOperatorName : '—');
      }
      case 'bookedOn': case 'travelStart': case 'travelEnd': return formatDate(f[key] || null);
      case 'operatorTotal': case 'customerSale': return formatMoney(f[key], f.currency);
      case 'commission':
        if (f.commissionType === '') return t('ledger.form.commissionNone');
        return f.commissionType === 'Fixed'
          ? `${t('ledger.form.commissionFixed')} ${formatMoney(f.commissionAmount, f.currency)}`
          : `${f.commissionRate ?? '—'}% · ${t(f.commissionBase === 'CustomerSale' ? 'ledger.form.baseCustomerSale' : 'ledger.form.baseOperatorTotal')}`;
      default: return String(f[key] ?? '').trim() || '—';
    }
  }

  /** An archived operator is not offered for new bookings but must still show on its old ones. */
  protected operatorListed(id: string): boolean {
    return this.operatorList().some(o => o.id === id);
  }

  protected title(): string {
    const existing = this.loadedExisting();
    return existing ? t('ledger.form.editTitle', { reference: existing.reference }) : t('ledger.form.newTitle');
  }

  /** The hint under a field the reader was unsure about; otherwise the field's usual hint. */
  protected hintFor(field: DraftField, usual: string | null = null): string | null {
    return this.review().includes(field) ? t('ledger.import.check') : usual;
  }

  protected reviewText(): string {
    return this.review().map(f => t(`ledger.import.field.${f}` as MessageKey)).join(', ');
  }

  protected async readContract(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    this.reading.set(true);
    this.importError.set(null);
    this.importNote.set(null);
    // A new reading starts clean: the previous file must not be attached on the quiet if this one fails.
    this.contract.set(null);
    this.review.set([]);
    try {
      const draft = await this.api.readContract(file);
      const applied = applyDraft(this.form, this.rows(), draft);
      if (applied.empty) {
        this.importError.set(t('ledger.import.nothing', { file: file.name }));
        return;
      }
      this.form = applied.form;
      this.rows.set(applied.rows);
      this.review.set(applied.review);
      this.contract.set(file);
      this.importNote.set(t('ledger.import.done', { file: file.name }));
      if (applied.unsupportedCurrency !== null) {
        this.importError.set(t('ledger.import.currency', { currency: applied.unsupportedCurrency }));
      }
      if (draft.operatorName !== null && draft.tourOperatorId === null) {
        // One click to add the operator the document names; nothing is created without it.
        this.operatorName = draft.operatorName;
        this.operatorError.set(t('ledger.import.operatorUnknown', { name: draft.operatorName }));
        this.operatorSheet.set(true);
      }
    } catch (err) {
      this.importError.set(localizedProblem(err));
    } finally {
      this.reading.set(false);
    }
  }

  /**
   * After a refused save the form shows what is recorded now without losing what the user typed.
   * When someone else saved first, their version becomes the one this form saves against (so the
   * next attempt is not refused again) and their changes are merged in or listed. Either way, fields
   * a payment recorded meanwhile has locked go back to the recorded value, or every retry would fail.
   */
  private async refreshKeepingEdits(id: string, err: unknown): Promise<void> {
    const stale = problemCode(err) === 'stale_version';
    try {
      const fresh = await this.api.get(id);
      const theirs = formOf(fresh);
      const before = stale ? this.opened ?? theirs : theirs;
      const paid = fresh.payments.some(p => !p.isVoided);
      const merged = mergeAfterConflict(before, theirs, this.form, lockedByPayments(paid, this.isAdmin()));
      const names = (keys: ConflictKey[]) => keys.map(k => t(CONFLICT_LABELS[k])).join(', ');
      this.form = { ...merged.form, reason: this.form.reason };
      this.conflict.set(stale || merged.reverted.length > 0
        ? {
          stale, before, theirs,
          taken: names(merged.taken),
          locked: names(merged.reverted),
          differed: conflictKeys(before, theirs, merged.form).length > 0,
        }
        : null);
      this.opened = theirs;
      this.existing.set(fresh);
      this.error.set(stale ? null : localizedProblem(err));
    } catch {
      this.error.set(localizedProblem(err));
    }
  }

  protected async addOperator(): Promise<void> {
    this.operatorError.set(null);
    try {
      const created = await this.api.createOperator({
        name: this.operatorName, contactEmail: null, contactPhone: null, notes: null,
      });
      this.operators.reload();
      this.form.operatorId = created.id;
      this.operatorName = '';
      this.operatorSheet.set(false);
      this.review.update(list => list.filter(f => f !== 'operatorName'));
    } catch (err) {
      this.operatorError.set(localizedProblem(err));
    }
  }

  protected async submit(): Promise<void> {
    if (this.reading()) return;
    if (!this.valid) {
      this.error.set(t('ledger.form.missing'));
      return;
    }
    const f = this.form;
    const request: SaveLedgerReservationRequest = {
      tourOperatorId: f.operatorId,
      reference: f.reference.trim(),
      holderName: f.holderName.trim(),
      bookedOn: f.bookedOn,
      travelStart: f.travelStart,
      travelEnd: f.travelEnd || null,
      operatorTotal: f.operatorTotal ?? 0,
      currency: f.currency,
      customerSaleAmount: f.customerSale,
      notes: f.notes.trim() || null,
      commission: commissionOf(f),
    };

    this.busy.set(true);
    this.error.set(null);
    try {
      const existing = this.loadedExisting();
      const saved = existing
        ? await this.api.update(existing.id, { ...request, version: existing.version, reason: f.reason.trim() || null })
        : await this.api.create({ ...request, status: f.status, installments: toInstallments(this.rows()) });
      let attached = true;
      const contract = this.contract();
      if (!existing && contract && this.attachContract) {
        // The reservation is saved either way; a failed attachment is reported, not rolled back.
        attached = await this.api.uploadDocument(saved.id, contract, 'OperatorContract').then(() => true, () => false);
      }
      this.toasts.show(attached ? t('ledger.form.saved', { reference: saved.reference }) : t('ledger.import.attachFailed'));
      this.conflict.set(null);
      await this.router.navigate(['/agency/ledger/reservations', saved.id]);
    } catch (err) {
      const existing = this.loadedExisting();
      if (existing) await this.refreshKeepingEdits(existing.id, err);
      else this.error.set(localizedProblem(err));
    } finally {
      this.busy.set(false);
    }
  }
}
