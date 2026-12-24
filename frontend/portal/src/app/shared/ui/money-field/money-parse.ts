/**
 * Amounts as people type them in Bulgaria: a comma or a dot for the decimals, spaces (or the other
 * mark, used consistently) between thousands. Anything that could be read two ways is refused, never
 * guessed: `1.500` is not taken as one thousand five hundred, it is three decimals and an error.
 */

export type MoneyTextResult =
  | { kind: 'empty' }
  | { kind: 'amount'; value: number }
  | { kind: 'invalid'; reason: 'format' | 'decimals' };

const CURRENCY_MARK = /^(?:€|\$|£|EUR|USD|GBP|CHF|TRY|BGN|лв\.?)|(?:€|\$|£|EUR|USD|GBP|CHF|TRY|BGN|лв\.?|щ\.д\.)$/gi;

/** `1`, `1 500`, `1500`, `12 345 678`: a first group of one to three digits, then groups of three. */
function groupsOk(text: string, mark: string): boolean {
  const groups = text.split(mark);
  return /^\d{1,3}$/.test(groups[0]) && groups.slice(1).every(g => /^\d{3}$/.test(g));
}

export function parseMoneyText(text: string): MoneyTextResult {
  let value = text.replace(/[\s  ']/g, '').replace(CURRENCY_MARK, '');
  if (value === '') return { kind: 'empty' };

  const negative = value.startsWith('-');
  if (negative) value = value.slice(1);

  const comma = value.lastIndexOf(',');
  const dot = value.lastIndexOf('.');
  let whole: string;
  let fraction = '';

  if (comma >= 0 && dot >= 0) {
    // Both marks: the last one separates the decimals, the other one the thousands.
    const at = Math.max(comma, dot);
    const decimal = value[at];
    const thousands = decimal === ',' ? '.' : ',';
    const head = value.slice(0, at);
    if (head.includes(decimal) || !groupsOk(head, thousands)) return { kind: 'invalid', reason: 'format' };
    whole = head.split(thousands).join('');
    fraction = value.slice(at + 1);
  } else if (comma >= 0 || dot >= 0) {
    const mark = comma >= 0 ? ',' : '.';
    const parts = value.split(mark);
    if (parts.length > 2) {
      // The same mark more than once can only separate thousands.
      if (!groupsOk(value, mark)) return { kind: 'invalid', reason: 'format' };
      whole = parts.join('');
    } else {
      [whole, fraction] = parts;
    }
  } else {
    whole = value;
  }

  if (!/^\d*$/.test(whole) || !/^\d*$/.test(fraction) || (whole === '' && fraction === '')) {
    return { kind: 'invalid', reason: 'format' };
  }
  if (fraction.length > 2) return { kind: 'invalid', reason: 'decimals' };
  const amount = Number(`${whole || '0'}.${fraction || '0'}`);
  return { kind: 'amount', value: negative && amount !== 0 ? -amount : amount };
}

const AMOUNT = new Intl.NumberFormat('bg-BG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** `1500,00`, `15 000,00` — the same grouping the money pipe shows, without the currency. */
export function formatAmount(value: number): string {
  return AMOUNT.format(value);
}

/** The mark the money pipe prints for a currency: `€` for EUR; the code when there is no symbol. */
export function currencyMark(code: string): string {
  try {
    const parts = new Intl.NumberFormat('bg-BG', { style: 'currency', currency: code }).formatToParts(0);
    return parts.find(p => p.type === 'currency')?.value ?? code;
  } catch {
    return code;
  }
}
