import {
  ChangeDetectorRef, Component, DestroyRef, ElementRef, booleanAttribute, computed, effect, forwardRef, inject, input,
  signal, untracked, viewChild,
} from '@angular/core';
import { ControlValueAccessor, NG_VALIDATORS, NG_VALUE_ACCESSOR, ValidationErrors, Validator } from '@angular/forms';
import { t } from '../../../core/i18n/i18n';
import { TPipe } from '../../pipes/t.pipe';
import { Icon } from '../icon/icon';
import {
  TwoDigitYears, addDays, addMonths, calendarWeeks, displayDate, inRange, isoParts, normalizeIso, parseDateText, toIso,
  weekdayIndex,
} from './date-parse';

let nextId = 0;

const utc = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('bg-BG', { ...options, timeZone: 'UTC' });
const WEEKDAY_LONG = utc({ weekday: 'long' });
const WEEKDAY_SHORT = utc({ weekday: 'short' });
const FULL = utc({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const MONTH = utc({ month: 'long' });
const asDate = (iso: string) => {
  const p = isoParts(iso)!;
  return new Date(Date.UTC(p.y, p.m - 1, p.d));
};
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Monday-first column heads: short text, long name for screen readers. */
const WEEKDAY_HEADS = Array.from({ length: 7 }, (_, i) => {
  const date = new Date(Date.UTC(2024, 0, 1 + i)); // 1 January 2024 was a Monday
  return { short: WEEKDAY_SHORT.format(date), long: WEEKDAY_LONG.format(date) };
});
const MONTH_NAMES = Array.from({ length: 12 }, (_, i) => capital(MONTH.format(new Date(Date.UTC(2024, i, 1)))));

export function localToday(now = new Date()): string {
  return toIso(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/**
 * The portal's one date field. Typed as `дд.мм.гггг` (other day-first forms are read too) or picked
 * from a Monday-first calendar; the model value is an ISO date, '' when empty. The weekday shows once
 * a date is set. `min`/`max` limit the calendar and report a validation error when typed outside.
 */
@Component({
  selector: 'ui-date-field',
  imports: [Icon, TPipe],
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => DateField), multi: true },
    { provide: NG_VALIDATORS, useExisting: forwardRef(() => DateField), multi: true },
  ],
  templateUrl: './date-field.html',
  styleUrl: './date-field.scss',
})
export class DateField implements ControlValueAccessor, Validator {
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** id of the text box, for `<ui-field for>`. */
  readonly inputId = input<string | null>(null);
  readonly ariaLabel = input<string | null>(null);
  readonly size = input<'sm' | 'md'>('md');
  readonly min = input<string | null | undefined>(null);
  readonly max = input<string | null | undefined>(null);
  readonly required = input(false, { transform: booleanAttribute });
  /** Two-digit years: `past` for birth dates, `future` for expiry dates, else the nearest year. */
  readonly twoDigitYears = input<TwoDigitYears>('near');
  /** Extra invalid state from the parent (a missing required value, a cross-field rule). */
  readonly invalid = input(false, { transform: booleanAttribute });

  protected readonly popId = `ui-date-${++nextId}`;
  protected readonly errorId = `${this.popId}-error`;
  protected readonly hintId = `${this.popId}-keys`;
  protected readonly placeholder = t('dateField.placeholder');
  protected readonly weekdayHeads = WEEKDAY_HEADS;
  protected readonly monthNames = MONTH_NAMES;
  protected readonly today = localToday();

  protected readonly value = signal('');
  protected readonly text = signal('');
  protected readonly unreadable = signal(false);
  protected readonly focused = signal(false);
  protected readonly disabled = signal(false);
  protected readonly open = signal(false);
  protected readonly view = signal({ y: 2000, m: 1 });
  protected readonly focusIso = signal('');

  private readonly box = viewChild.required<ElementRef<HTMLInputElement>>('box');
  private readonly opener = viewChild.required<ElementRef<HTMLButtonElement>>('opener');
  private readonly pop = viewChild.required<ElementRef<HTMLElement>>('pop');

  private onChange: (value: string) => void = () => {};
  private onTouched: () => void = () => {};
  private onValidatorChange: () => void = () => {};

  private readonly minIso = computed(() => normalizeIso(this.min()));
  private readonly maxIso = computed(() => normalizeIso(this.max()));

  protected readonly weekday = computed(() => {
    const value = this.value();
    if (!value || this.unreadable()) return null;
    return (this.size() === 'sm' ? WEEKDAY_SHORT : WEEKDAY_LONG).format(asDate(value));
  });

  protected readonly outOfRange = computed(() => !!this.value() && !inRange(this.value(), this.minIso(), this.maxIso()));
  protected readonly showInvalid = computed(() => this.invalid() || this.outOfRange() || (this.unreadable() && !this.focused()));

  protected readonly error = computed(() => {
    if (this.unreadable() && !this.focused()) return t('dateField.invalid');
    if (!this.outOfRange()) return null;
    const value = this.value();
    return value < this.minIso()
      ? t('dateField.min', { date: displayDate(this.minIso()) })
      : t('dateField.max', { date: displayDate(this.maxIso()) });
  });

  protected readonly weeks = computed(() => calendarWeeks(this.view().y, this.view().m));
  protected readonly years = computed(() => {
    const now = isoParts(this.today)!.y;
    const from = isoParts(this.minIso())?.y ?? now - 110;
    const to = isoParts(this.maxIso())?.y ?? now + 10;
    const shown = this.view().y;
    return Array.from({ length: Math.max(to, shown) - Math.min(from, shown) + 1 }, (_, i) => Math.min(from, shown) + i);
  });

  private readonly reposition = () => this.position();

  constructor() {
    effect(() => {
      this.minIso();
      this.maxIso();
      untracked(() => this.onValidatorChange());
    });
    inject(DestroyRef).onDestroy(() => this.follow(false));
  }

  writeValue(value: string | null | undefined): void {
    const iso = normalizeIso(value);
    this.value.set(iso);
    this.text.set(displayDate(iso));
    this.unreadable.set(false);
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  registerOnValidatorChange(fn: () => void): void {
    this.onValidatorChange = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.disabled.set(disabled);
  }

  validate(): ValidationErrors | null {
    if (this.unreadable()) return { date: true };
    const value = this.value();
    if (value && this.minIso() && value < this.minIso()) return { dateMin: this.minIso() };
    if (value && this.maxIso() && value > this.maxIso()) return { dateMax: this.maxIso() };
    return null;
  }

  protected fullLabel(iso: string): string {
    return FULL.format(asDate(iso));
  }

  protected allowed(iso: string): boolean {
    return inRange(iso, this.minIso(), this.maxIso());
  }

  protected onInput(text: string): void {
    this.text.set(text);
    const result = parseDateText(text, this.today, this.twoDigitYears());
    const wasUnreadable = this.unreadable();
    this.unreadable.set(result.kind === 'invalid');
    const changed = this.emit(result.kind === 'date' ? result.iso : '');
    // An unreadable entry over an empty field leaves the value as it was: the error must still count.
    if (!changed && wasUnreadable !== this.unreadable()) this.onValidatorChange();
  }

  protected onBlur(): void {
    this.focused.set(false);
    if (this.value() && !this.unreadable()) this.text.set(displayDate(this.value()));
    this.onTouched();
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown' && event.altKey) {
      event.preventDefault();
      this.opener().nativeElement.click();
    }
  }

  protected onBeforeToggle(event: Event): void {
    if ((event as ToggleEvent).newState !== 'open') {
      this.open.set(false);
      this.follow(false);
      return;
    }
    const start = this.value() || this.clampToRange(this.today);
    const parts = isoParts(start)!;
    this.view.set({ y: parts.y, m: parts.m });
    this.focusIso.set(start);
    this.open.set(true);
    // The calendar must be in the DOM before the popover shows, so it can be measured and focused.
    this.cdr.detectChanges();
  }

  protected onToggle(event: Event): void {
    if ((event as ToggleEvent).newState !== 'open') return;
    this.position();
    this.follow(true);
    this.focusDay(this.focusIso());
  }

  /** While open, the calendar follows the field through scrolling and resizing. */
  private follow(on: boolean): void {
    if (on) {
      window.addEventListener('resize', this.reposition, { passive: true });
      window.addEventListener('scroll', this.reposition, { passive: true, capture: true });
    } else {
      window.removeEventListener('resize', this.reposition);
      window.removeEventListener('scroll', this.reposition, { capture: true });
    }
  }

  protected setView(year: number, month: number): void {
    const day = Math.min(isoParts(this.focusIso())?.d ?? 1, 28);
    this.view.set({ y: year, m: month });
    this.focusIso.set(toIso(year, month, day));
  }

  protected shiftMonth(months: number): void {
    const next = addMonths(toIso(this.view().y, this.view().m, 1), months);
    const parts = isoParts(next)!;
    this.setView(parts.y, parts.m);
  }

  protected onGridKey(event: KeyboardEvent, iso: string): void {
    let next: string;
    switch (event.key) {
      case 'ArrowLeft': next = addDays(iso, -1); break;
      case 'ArrowRight': next = addDays(iso, 1); break;
      case 'ArrowUp': next = addDays(iso, -7); break;
      case 'ArrowDown': next = addDays(iso, 7); break;
      case 'Home': next = addDays(iso, -weekdayIndex(iso)); break;
      case 'End': next = addDays(iso, 6 - weekdayIndex(iso)); break;
      case 'PageUp': next = addMonths(iso, event.shiftKey ? -12 : -1); break;
      case 'PageDown': next = addMonths(iso, event.shiftKey ? 12 : 1); break;
      default: return;
    }
    event.preventDefault();
    const parts = isoParts(next)!;
    this.view.set({ y: parts.y, m: parts.m });
    this.focusIso.set(next);
    this.cdr.detectChanges();
    this.focusDay(next);
  }

  protected pick(iso: string): void {
    if (!this.allowed(iso)) return;
    this.unreadable.set(false);
    this.text.set(displayDate(iso));
    this.emit(iso);
    this.onTouched();
    this.close();
  }

  protected clear(): void {
    this.unreadable.set(false);
    this.text.set('');
    this.emit('');
    this.close();
  }

  private close(): void {
    const pop = this.pop().nativeElement;
    if (pop.matches(':popover-open')) pop.hidePopover();
    this.box().nativeElement.focus();
  }

  private emit(iso: string): boolean {
    if (iso === this.value()) return false;
    this.value.set(iso);
    this.onChange(iso);
    return true;
  }

  private clampToRange(iso: string): string {
    if (this.minIso() && iso < this.minIso()) return this.minIso();
    if (this.maxIso() && iso > this.maxIso()) return this.maxIso();
    return iso;
  }

  private focusDay(iso: string): void {
    this.pop().nativeElement.querySelector<HTMLButtonElement>(`[data-iso="${iso}"]`)?.focus();
  }

  /** Below the field, else above it, else as low as fits; always inside the viewport. */
  private position(): void {
    const anchor = this.host.nativeElement.querySelector('.dt')?.getBoundingClientRect();
    const pop = this.pop().nativeElement;
    if (!anchor) return;
    const gap = 4;
    const margin = 8;
    const height = pop.offsetHeight;
    let top = anchor.bottom + gap;
    if (top + height > window.innerHeight - margin) {
      const above = anchor.top - gap - height;
      top = above >= margin ? above : Math.max(margin, window.innerHeight - height - margin);
    }
    const left = Math.max(margin, Math.min(anchor.left, window.innerWidth - pop.offsetWidth - margin));
    pop.style.top = `${top}px`;
    pop.style.left = `${left}px`;
  }
}
