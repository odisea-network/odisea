/**
 * Calendar dates as the portal types and shows them. Values are ISO `yyyy-mm-dd` strings: a
 * calendar date, never an instant, so nothing here goes through the viewer's time zone.
 */

const pad = (n: number) => String(n).padStart(2, '0');

export function toIso(year: number, month: number, day: number): string {
  return `${year}-${pad(month)}-${pad(day)}`;
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** `{ y, m, d }` of an ISO date, or null when the text is not one. */
export function isoParts(iso: string | null | undefined): { y: number; m: number; d: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  if (!match) return null;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  return m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m) ? { y, m, d } : null;
}

/** The ISO date itself when valid (a longer ISO string is cut to its date), else ''. */
export function normalizeIso(value: string | null | undefined): string {
  const parts = isoParts(value);
  return parts ? toIso(parts.y, parts.m, parts.d) : '';
}

/** `15.09.2026` — what the field shows. */
export function displayDate(iso: string): string {
  const parts = isoParts(iso);
  return parts ? `${pad(parts.d)}.${pad(parts.m)}.${parts.y}` : '';
}

export function addDays(iso: string, days: number): string {
  const parts = isoParts(iso);
  if (!parts) return iso;
  const date = new Date(Date.UTC(parts.y, parts.m - 1, parts.d + days));
  return toIso(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

/** The same day in another month, held to that month's last day (31.01 + 1 month = 28.02). */
export function addMonths(iso: string, months: number): string {
  const parts = isoParts(iso);
  if (!parts) return iso;
  const index = parts.y * 12 + (parts.m - 1) + months;
  const y = Math.floor(index / 12);
  const m = (index % 12) + 1;
  return toIso(y, m, Math.min(parts.d, daysInMonth(y, m)));
}

/** 0 = Monday … 6 = Sunday. */
export function weekdayIndex(iso: string): number {
  const parts = isoParts(iso);
  if (!parts) return 0;
  return (new Date(Date.UTC(parts.y, parts.m - 1, parts.d)).getUTCDay() + 6) % 7;
}

/**
 * Which century a two-digit year belongs to: `past` (birth dates) never lands after this year,
 * `future` (expiry dates) is always 20xx so an expired document still reads as expired, `near`
 * takes the nearest year at most 20 years ahead.
 */
export type TwoDigitYears = 'near' | 'past' | 'future';

function fullYear(text: string, todayYear: number, mode: TwoDigitYears): number {
  if (text.length === 4) return Number(text);
  const year = 2000 + Number(text);
  switch (mode) {
    case 'past': return year > todayYear ? year - 100 : year;
    case 'future': return year;
    default: return year > todayYear + 20 ? year - 100 : year;
  }
}

function valid(year: number, month: number, day: number): string | null {
  if (year < 1900 || year > 2200 || month < 1 || month > 12 || day < 1) return null;
  return day <= daysInMonth(year, month) ? toIso(year, month, day) : null;
}

export type DateTextResult = { kind: 'empty' } | { kind: 'date'; iso: string } | { kind: 'invalid' };

/**
 * Reads what was typed. Day first, as written in Bulgaria: `15.09.2026`, `15.9.26`, `15/09/2026`,
 * `15-09-2026`, `15092026`, `150926`; `15.09` means this year. An ISO date (pasted) is read too.
 */
export function parseDateText(text: string, today: string, years: TwoDigitYears = 'near'): DateTextResult {
  const value = text.trim().replace(/\s*г\.?$/i, '');
  if (value === '') return { kind: 'empty' };
  const todayYear = isoParts(today)?.y ?? new Date().getFullYear();

  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value);
  if (match) return wrap(valid(Number(match[1]), Number(match[2]), Number(match[3])));

  match = /^(\d{1,2})[.\/\-\s]+(\d{1,2})[.\/\-\s]+(\d{4}|\d{2})$/.exec(value);
  if (match) return wrap(valid(fullYear(match[3], todayYear, years), Number(match[2]), Number(match[1])));

  match = /^(\d{1,2})[.\/\-](\d{1,2})\.?$/.exec(value);
  if (match) return wrap(valid(todayYear, Number(match[2]), Number(match[1])));

  match = /^(\d{2})(\d{2})(\d{4}|\d{2})$/.exec(value);
  if (match) return wrap(valid(fullYear(match[3], todayYear, years), Number(match[2]), Number(match[1])));

  return { kind: 'invalid' };
}

function wrap(iso: string | null): DateTextResult {
  return iso === null ? { kind: 'invalid' } : { kind: 'date', iso };
}

export interface CalendarDay {
  iso: string;
  day: number;
  /** Belongs to the month on show (the grid also shows the edges of its neighbours). */
  inMonth: boolean;
}

/** Six Monday-first weeks covering the month. */
export function calendarWeeks(year: number, month: number): CalendarDay[][] {
  const first = toIso(year, month, 1);
  const start = addDays(first, -weekdayIndex(first));
  const weeks: CalendarDay[][] = [];
  for (let w = 0; w < 6; w++) {
    const week: CalendarDay[] = [];
    for (let d = 0; d < 7; d++) {
      const iso = addDays(start, w * 7 + d);
      const parts = isoParts(iso)!;
      week.push({ iso, day: parts.d, inMonth: parts.m === month && parts.y === year });
    }
    weeks.push(week);
  }
  return weeks;
}

/** Within [min, max]; an empty bound does not limit. ISO strings compare correctly as text. */
export function inRange(iso: string, min: string | null | undefined, max: string | null | undefined): boolean {
  return (!min || iso >= min) && (!max || iso <= max);
}
