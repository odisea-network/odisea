import { describe, expect, it } from 'vitest';
import { currencyMark, formatAmount, parseMoneyText } from './money-parse';

const amount = (value: number) => ({ kind: 'amount', value });

describe('parseMoneyText', () => {
  it('reads a comma or a dot as the decimal mark', () => {
    expect(parseMoneyText('1500,50')).toEqual(amount(1500.5));
    expect(parseMoneyText('1500.50')).toEqual(amount(1500.5));
    expect(parseMoneyText('12,5')).toEqual(amount(12.5));
    expect(parseMoneyText(',5')).toEqual(amount(0.5));
    expect(parseMoneyText('12,')).toEqual(amount(12));
    expect(parseMoneyText('450')).toEqual(amount(450));
  });

  it('reads spaces and a consistent second mark as thousands', () => {
    expect(parseMoneyText('1 500,00')).toEqual(amount(1500));
    expect(parseMoneyText('15 000,00')).toEqual(amount(15000));
    expect(parseMoneyText('1 234 567,89')).toEqual(amount(1234567.89));
    expect(parseMoneyText('1.234.567,89')).toEqual(amount(1234567.89));
    expect(parseMoneyText('1,234,567.89')).toEqual(amount(1234567.89));
    expect(parseMoneyText('1.234.567')).toEqual(amount(1234567));
  });

  it('accepts what the portal itself shows, currency included', () => {
    expect(parseMoneyText('1500,00 €')).toEqual(amount(1500));
    expect(parseMoneyText('EUR 99,90')).toEqual(amount(99.9));
    expect(parseMoneyText('250 лв.')).toEqual(amount(250));
  });

  it('refuses rather than guesses', () => {
    // One thousand five hundred or one and a half? Three decimals are never money: an error.
    expect(parseMoneyText('1.500')).toEqual({ kind: 'invalid', reason: 'decimals' });
    expect(parseMoneyText('12,345')).toEqual({ kind: 'invalid', reason: 'decimals' });
    for (const text of ['abc', '12abc', '1e3', '1.23.4', '1,5,0.00', '1.500.5,00,1', '.', '--5', '5-']) {
      expect(parseMoneyText(text), text).toEqual({ kind: 'invalid', reason: 'format' });
    }
  });

  it('tells empty apart and keeps the sign', () => {
    expect(parseMoneyText('   ')).toEqual({ kind: 'empty' });
    expect(parseMoneyText('-12,50')).toEqual(amount(-12.5));
    expect(parseMoneyText('-0')).toEqual(amount(0));
  });
});

describe('formatting', () => {
  it('formats with two decimals and the Bulgarian grouping', () => {
    expect(formatAmount(1500)).toBe('1500,00');
    expect(formatAmount(15000).replace(/\s/g, ' ')).toBe('15 000,00');
    expect(formatAmount(0.5)).toBe('0,50');
  });

  it('reads its own output back', () => {
    for (const value of [0, 0.5, 1500, 15000.25, 1234567.89]) {
      expect(parseMoneyText(formatAmount(value))).toEqual(amount(value));
    }
  });

  it('marks currencies as the money pipe does', () => {
    expect(currencyMark('EUR')).toBe('€');
    expect(currencyMark('CHF')).toBe('CHF');
    expect(currencyMark('nope')).toBe('nope');
  });
});
