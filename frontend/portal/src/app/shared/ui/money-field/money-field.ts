import { Component, booleanAttribute, computed, effect, forwardRef, input, signal, untracked } from '@angular/core';
import { ControlValueAccessor, NG_VALIDATORS, NG_VALUE_ACCESSOR, ValidationErrors, Validator } from '@angular/forms';
import { formatMoney } from '../../../core/format';
import { t } from '../../../core/i18n/i18n';
import { currencyMark, formatAmount, parseMoneyText } from './money-parse';

let nextId = 0;

/**
 * The portal's one amount field: right-aligned figures with the currency inside the field. Takes a
 * comma or a dot, shows the amount formatted once the field is left and never rewrites it while the
 * user types. The model value is a number, null when empty or unreadable.
 */
@Component({
  selector: 'ui-money-field',
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => MoneyField), multi: true },
    { provide: NG_VALIDATORS, useExisting: forwardRef(() => MoneyField), multi: true },
  ],
  template: `
    <div class="mf" [class.mf--sm]="size() === 'sm'" [class.mf--lg]="size() === 'lg'">
      <input
        #box
        class="ui-inp mf__box"
        [class.ui-inp--sm]="size() === 'sm'"
        [class.ui-inp--error]="showInvalid()"
        [style.padding-right]="pad()"
        type="text"
        inputmode="decimal"
        autocomplete="off"
        [attr.id]="inputId()"
        [attr.aria-label]="ariaLabel()"
        [attr.aria-required]="required() || null"
        [attr.aria-invalid]="showInvalid() ? 'true' : null"
        [attr.aria-describedby]="describedBy()"
        [attr.title]="size() === 'sm' ? error() : null"
        [value]="text()"
        [disabled]="disabled()"
        (input)="onInput(box.value)"
        (focus)="focused.set(true)"
        (blur)="onBlur()"
      />
      @if (mark(); as m) {
        <span class="mf__cur" aria-hidden="true">{{ m }}</span>
      }
    </div>
    @if (currency(); as code) {
      <span class="sr-only" [id]="currencyId">{{ code }}</span>
    }
    @if (error(); as message) {
      <span [class]="size() === 'sm' ? 'sr-only' : 'mf__err'" [id]="errorId" [attr.role]="size() === 'sm' ? null : 'alert'">{{ message }}</span>
    }
  `,
  styleUrl: './money-field.scss',
})
export class MoneyField implements ControlValueAccessor, Validator {
  /** id of the text box, for `<ui-field for>`. */
  readonly inputId = input<string | null>(null);
  readonly ariaLabel = input<string | null>(null);
  /** `lg` is for the one amount a form is about (recording a payment). */
  readonly size = input<'sm' | 'md' | 'lg'>('md');
  /** ISO code; shown inside the field as the money pipe would print it. */
  readonly currency = input<string | null>(null);
  readonly min = input<number | null>(null);
  readonly max = input<number | null>(null);
  readonly required = input(false, { transform: booleanAttribute });
  readonly invalid = input(false, { transform: booleanAttribute });

  private readonly id = `ui-money-${++nextId}`;
  protected readonly currencyId = `${this.id}-currency`;
  protected readonly errorId = `${this.id}-error`;

  protected readonly value = signal<number | null>(null);
  protected readonly text = signal('');
  protected readonly unreadable = signal<'format' | 'decimals' | null>(null);
  protected readonly focused = signal(false);
  protected readonly disabled = signal(false);

  private onChange: (value: number | null) => void = () => {};
  private onTouched: () => void = () => {};
  private onValidatorChange: () => void = () => {};

  protected readonly mark = computed(() => {
    const code = this.currency();
    return code ? currencyMark(code) : null;
  });
  protected readonly pad = computed(() => {
    const mark = this.mark();
    return mark ? `calc(${this.size() === 'sm' ? 16 : 20}px + ${mark.length}ch)` : null;
  });

  private readonly belowMin = computed(() => {
    const value = this.value();
    const min = this.min();
    return value !== null && min !== null && value < min;
  });
  private readonly aboveMax = computed(() => {
    const value = this.value();
    const max = this.max();
    return value !== null && max !== null && value > max;
  });

  protected readonly error = computed(() => {
    const unreadable = this.unreadable();
    if (unreadable && !this.focused()) return t(unreadable === 'decimals' ? 'moneyField.decimals' : 'moneyField.invalid');
    const code = this.currency() ?? undefined;
    if (this.belowMin()) return t('moneyField.min', { amount: formatMoney(this.min(), code) });
    if (this.aboveMax()) return t('moneyField.max', { amount: formatMoney(this.max(), code) });
    return null;
  });
  protected readonly showInvalid = computed(() =>
    this.invalid() || this.belowMin() || this.aboveMax() || (this.unreadable() !== null && !this.focused()));
  protected readonly describedBy = computed(() =>
    [this.currency() ? this.currencyId : null, this.error() ? this.errorId : null].filter(Boolean).join(' ') || null);

  constructor() {
    effect(() => {
      this.min();
      this.max();
      untracked(() => this.onValidatorChange());
    });
  }

  writeValue(value: number | string | null | undefined): void {
    const number = value === null || value === undefined || value === '' ? null : Number(value);
    const known = number !== null && Number.isFinite(number) ? number : null;
    this.value.set(known);
    this.unreadable.set(null);
    // A value set from outside while the user is typing in this field must not replace their text.
    if (!this.focused() || known !== this.parsedText()) this.text.set(known === null ? '' : formatAmount(known));
  }

  registerOnChange(fn: (value: number | null) => void): void {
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
    const unreadable = this.unreadable();
    if (unreadable) return { money: unreadable };
    if (this.belowMin()) return { min: { min: this.min(), actual: this.value() } };
    if (this.aboveMax()) return { max: { max: this.max(), actual: this.value() } };
    return null;
  }

  protected onInput(text: string): void {
    this.text.set(text);
    const result = parseMoneyText(text);
    const wasUnreadable = this.unreadable();
    this.unreadable.set(result.kind === 'invalid' ? result.reason : null);
    const changed = this.emit(result.kind === 'amount' ? result.value : null);
    // An unreadable entry over an empty field leaves the value as it was: the error must still count.
    if (!changed && wasUnreadable !== this.unreadable()) this.onValidatorChange();
  }

  protected onBlur(): void {
    this.focused.set(false);
    const value = this.value();
    if (value !== null && this.unreadable() === null) this.text.set(formatAmount(value));
    this.onTouched();
  }

  private parsedText(): number | null {
    const result = parseMoneyText(this.text());
    return result.kind === 'amount' ? result.value : null;
  }

  private emit(value: number | null): boolean {
    if (value === this.value()) return false;
    this.value.set(value);
    this.onChange(value);
    return true;
  }
}
