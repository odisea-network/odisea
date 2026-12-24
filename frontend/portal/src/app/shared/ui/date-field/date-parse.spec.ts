import { describe, expect, it } from 'vitest';
import {
  addDays, addMonths, calendarWeeks, displayDate, inRange, normalizeIso, parseDateText, weekdayIndex,
} from './date-parse';

const TODAY = '2026-12-10';
const read = (text: string) => parseDateText(text, TODAY);

describe('parseDateText', () => {
  it('reads the Bulgarian day-first forms', () => {
    for (const text of ['15.09.2026', '15.9.2026', '15/09/2026', '15-09-2026', '15 09 2026', '15092026', '15.09.2026 г.', ' 15.09.2026 ']) {
      expect(read(text), text).toEqual({ kind: 'date', iso: '2026-09-15' });
    }
  });

  it('reads two-digit years as the nearest year not more than 20 years ahead', () => {
    expect(read('15.09.26')).toEqual({ kind: 'date', iso: '2026-09-15' });
    expect(read('150926')).toEqual({ kind: 'date', iso: '2026-09-15' });
    expect(read('01.02.46')).toEqual({ kind: 'date', iso: '2046-02-01' });
    expect(read('01.02.58')).toEqual({ kind: 'date', iso: '1958-02-01' });
  });

  it('takes day and month alone as this year', () => {
    expect(read('15.09')).toEqual({ kind: 'date', iso: '2026-09-15' });
    expect(read('3.1.')).toEqual({ kind: 'date', iso: '2026-01-03' });
  });

  it('reads a pasted ISO date', () => {
    expect(read('2026-09-15')).toEqual({ kind: 'date', iso: '2026-09-15' });
  });

  it('tells empty from unreadable', () => {
    expect(read('  ')).toEqual({ kind: 'empty' });
    for (const text of ['15.0', '15.09.202', 'утре', '31.02.2026', '29.02.2027', '00.01.2026', '15.13.2026', '09/15/2026x']) {
      expect(read(text), text).toEqual({ kind: 'invalid' });
    }
  });

  it('never reads the US order as a date when the month would be out of range', () => {
    expect(read('09/15/2026')).toEqual({ kind: 'invalid' });
  });

  it('accepts the leap day only in leap years', () => {
    expect(read('29.02.2028')).toEqual({ kind: 'date', iso: '2028-02-29' });
  });
});

describe('date helpers', () => {
  it('formats and normalises', () => {
    expect(displayDate('2026-09-05')).toBe('05.09.2026');
    expect(displayDate('')).toBe('');
    expect(normalizeIso('2026-09-05T10:00:00Z')).toBe('2026-09-05');
    expect(normalizeIso('2026-02-30')).toBe('');
    expect(normalizeIso(null)).toBe('');
  });

  it('moves by days and months across edges', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-01-15', -1)).toBe('2025-12-15');
    expect(addMonths('2026-05-10', 12)).toBe('2027-05-10');
  });

  it('counts weekdays from Monday', () => {
    expect(weekdayIndex('2026-12-07')).toBe(0); // Monday
    expect(weekdayIndex('2026-12-13')).toBe(6); // Sunday
  });

  it('lays a month out in six Monday-first weeks', () => {
    const weeks = calendarWeeks(2026, 9);
    expect(weeks).toHaveLength(6);
    expect(weeks.every(w => w.length === 7)).toBe(true);
    // 1 September 2026 is a Tuesday: the grid starts on Monday 31 August.
    expect(weeks[0][0]).toEqual({ iso: '2026-08-31', day: 31, inMonth: false });
    expect(weeks[0][1]).toEqual({ iso: '2026-09-01', day: 1, inMonth: true });
  });

  it('checks a range with open ends', () => {
    expect(inRange('2026-09-15', '2026-09-15', null)).toBe(true);
    expect(inRange('2026-09-14', '2026-09-15', '')).toBe(false);
    expect(inRange('2026-09-16', null, '2026-09-15')).toBe(false);
    expect(inRange('2026-09-16', undefined, undefined)).toBe(true);
  });
});

describe('two-digit years by kind of date', () => {
  it('puts birth dates in the past and expiry dates in the future', () => {
    expect(parseDateText('15.09.46', TODAY, 'past')).toEqual({ kind: 'date', iso: '1946-09-15' });
    expect(parseDateText('15.09.26', TODAY, 'past')).toEqual({ kind: 'date', iso: '2026-09-15' });
    expect(parseDateText('15.09.47', TODAY, 'future')).toEqual({ kind: 'date', iso: '2047-09-15' });
    // An expired passport must read as expired, not as valid for another century.
    expect(parseDateText('150925', TODAY, 'future')).toEqual({ kind: 'date', iso: '2025-09-15' });
    expect(parseDateText('15.09.60', TODAY, 'future')).toEqual({ kind: 'date', iso: '2060-09-15' });
  });
});
