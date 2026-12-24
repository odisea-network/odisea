import { describe, expect, it } from 'vitest';
import { LedgerCommissionDto, LedgerReservationStatus } from '../../../core/api.types';
import { detailPrimary } from './reservation-detail';

const commission = (expectedAmount: number | null, status: LedgerCommissionDto['status']) =>
  ({ expectedAmount, status }) as LedgerCommissionDto;

const r = (status: LedgerReservationStatus, outstanding: number, c: LedgerCommissionDto | null = null) =>
  ({ status, outstanding, commission: c });

describe('detailPrimary', () => {
  it('asks for a payment while money is owed', () => {
    expect(detailPrimary(r('Confirmed', 1400))).toBe('payment');
    expect(detailPrimary(r('Draft', 0.01, commission(140, 'Expected')))).toBe('payment');
  });

  it('then asks for the commission still to come', () => {
    expect(detailPrimary(r('Confirmed', 0, commission(140, 'Expected')))).toBe('commission');
    expect(detailPrimary(r('Confirmed', 0, commission(140, 'PartiallyReceived')))).toBe('commission');
  });

  it('then offers to close the reservation', () => {
    expect(detailPrimary(r('Confirmed', 0, commission(140, 'Received')))).toBe('complete');
    expect(detailPrimary(r('Confirmed', 0))).toBe('complete');
    // A commission that cannot be calculated (no sale price) does not hold the reservation open.
    expect(detailPrimary(r('Confirmed', 0, commission(null, 'Expected')))).toBe('complete');
    expect(detailPrimary(r('Draft', 0))).toBe('confirm');
  });

  it('has nothing to push on a closed or cancelled reservation', () => {
    expect(detailPrimary(r('Completed', 0))).toBeNull();
    expect(detailPrimary(r('Cancelled', 500))).toBeNull();
  });
});
