import { describe, expect, it } from 'vitest';
import { FormModel, conflictKeys, emptyForm, lockedByPayments, mergeAfterConflict, takeTheirs } from './reservation-form';

const opened: FormModel = {
  ...emptyForm(),
  operatorId: 'op-1', reference: 'BH-771', holderName: 'Maria Georgieva', bookedOn: '2026-11-02',
  travelStart: '2027-06-10', travelEnd: '2027-06-17', operatorTotal: 2000, currency: 'EUR', customerSale: 2300,
  commissionType: 'Percent', commissionRate: 7, commissionBase: 'OperatorTotal', commissionAmount: null,
};

describe('version conflict on the ledger form', () => {
  it('lists only what someone else changed', () => {
    const theirs = { ...opened, operatorTotal: 1900, notes: 'отстъпка от оператора' };
    const mine = { ...opened, holderName: 'Maria Ivanova' };
    expect(conflictKeys(opened, theirs, mine)).toEqual(['operatorTotal', 'notes']);
  });

  it('leaves out a change both made the same way', () => {
    const theirs = { ...opened, travelEnd: '2027-06-18' };
    const mine = { ...opened, travelEnd: '2027-06-18' };
    expect(conflictKeys(opened, theirs, mine)).toEqual([]);
  });

  it('treats the commission as one item', () => {
    const theirs = { ...opened, commissionRate: 8 };
    expect(conflictKeys(opened, theirs, opened)).toEqual(['commission']);
    const taken = takeTheirs({ ...opened, commissionType: 'Fixed', commissionAmount: 150 }, theirs, 'commission');
    expect(taken).toMatchObject({ commissionType: 'Percent', commissionRate: 8, commissionAmount: null });
  });

  it('reads empty and missing optional values as the same', () => {
    const theirs = { ...opened, customerSale: null };
    const mine = { ...opened, customerSale: null, notes: '  ' };
    expect(conflictKeys(opened, theirs, mine)).toEqual([]);
  });

  it('takes one recorded value and keeps every other edit', () => {
    const theirs = { ...opened, operatorTotal: 1900 };
    const mine = { ...opened, holderName: 'Maria Ivanova', operatorTotal: 2100 };
    const taken = takeTheirs(mine, theirs, 'operatorTotal');
    expect(taken.operatorTotal).toBe(1900);
    expect(taken.holderName).toBe('Maria Ivanova');
    expect(conflictKeys(opened, theirs, taken)).toEqual([]);
  });
});

describe('three-way merge after a conflict', () => {
  it('takes what only they changed and keeps what only the user changed', () => {
    const theirs = { ...opened, operatorTotal: 1900, notes: 'отстъпка от оператора' };
    const mine = { ...opened, holderName: 'Maria Ivanova' };
    const merged = mergeAfterConflict(opened, theirs, mine);
    expect(merged.taken).toEqual(['operatorTotal', 'notes']);
    expect(merged.form).toMatchObject({ holderName: 'Maria Ivanova', operatorTotal: 1900, notes: 'отстъпка от оператора' });
    expect(conflictKeys(opened, theirs, merged.form)).toEqual([]);
  });

  it('leaves an item both changed to the user', () => {
    const theirs = { ...opened, operatorTotal: 1900 };
    const mine = { ...opened, operatorTotal: 2100 };
    const merged = mergeAfterConflict(opened, theirs, mine);
    expect(merged.taken).toEqual([]);
    expect(merged.form.operatorTotal).toBe(2100);
    expect(conflictKeys(opened, theirs, merged.form)).toEqual(['operatorTotal']);
  });
});

describe('fields a payment locked meanwhile', () => {
  it('go back to what is recorded, even when the user changed them', () => {
    const theirs = { ...opened };
    const mine = { ...opened, currency: 'USD', operatorTotal: 2100, holderName: 'Maria Ivanova' };
    const merged = mergeAfterConflict(opened, theirs, mine, lockedByPayments(true, false));
    expect(merged.reverted).toEqual(['currency', 'operatorTotal']);
    expect(merged.form).toMatchObject({ currency: 'EUR', operatorTotal: 2000, holderName: 'Maria Ivanova' });
  });

  it('leave an admin the price but never the currency', () => {
    expect(lockedByPayments(true, true)).toEqual(['currency']);
    expect(lockedByPayments(false, false)).toEqual([]);
    const mine = { ...opened, operatorTotal: 2100 };
    const merged = mergeAfterConflict(opened, opened, mine, lockedByPayments(true, true));
    expect(merged.reverted).toEqual([]);
    expect(merged.form.operatorTotal).toBe(2100);
  });
});
