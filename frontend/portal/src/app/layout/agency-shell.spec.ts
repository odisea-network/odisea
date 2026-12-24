import { describe, expect, it } from 'vitest';
import { primaryActionFor } from './agency-shell';

describe('primaryActionFor', () => {
  it('creates a ledger reservation anywhere in the ledger', () => {
    for (const url of ['/agency/ledger', '/agency/ledger/reservations?status=Confirmed', '/agency/ledger/operators', '/agency/ledger?x=1']) {
      expect(primaryActionFor(url), url).toMatchObject({ label: 'Нова резервация', link: '/agency/ledger/reservations/new' });
    }
  });

  it('starts an online booking everywhere else', () => {
    for (const url of ['/agency/search', '/agency/bookings', '/agency/ledgerish', '/agency']) {
      expect(primaryActionFor(url), url).toMatchObject({ label: 'Нова онлайн резервация', link: '/agency/search' });
    }
  });
});
