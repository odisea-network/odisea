import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map } from 'rxjs/operators';
import { EntitlementsService } from '../core/entitlements.service';
import { t } from '../core/i18n/i18n';
import { Shell } from './shell';
import { NavAction, NavGroup, NavItem } from './side-nav';

const LEDGER = '/agency/ledger';

/** The sidebar's one primary button creates what the area the user is in is about. */
export function primaryActionFor(url: string): NavAction {
  return url === LEDGER || url.startsWith(`${LEDGER}/`) || url.startsWith(`${LEDGER}?`)
    ? { label: t('ledger.list.add'), link: `${LEDGER}/reservations/new`, icon: 'plus' }
    : { label: t('nav.newBooking'), link: '/agency/search', icon: 'plus' };
}

@Component({
  selector: 'app-agency-shell',
  imports: [Shell],
  template: `<app-shell [area]="area" [groups]="groups()" [primaryAction]="primaryAction()" [tabs]="tabs()" />`,
})
export class AgencyShell {
  readonly area = t('nav.agencyArea');

  private readonly router = inject(Router);
  private readonly url = toSignal(
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      map(event => (event as NavigationEnd).urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  readonly primaryAction = computed(() => primaryActionFor(this.url()));

  private readonly baseTabs: NavItem[] = [
    { label: t('nav.search'), link: '/agency/search', icon: 'search' },
    { label: t('nav.programs'), link: '/agency/programs', icon: 'layers' },
    { label: t('nav.bookings'), link: '/agency/bookings', icon: 'bookings' },
    { label: t('nav.documentsShort'), link: '/agency/documents', icon: 'documents' },
  ];

  private readonly entitlements = inject(EntitlementsService);

  private readonly main: NavGroup = {
    items: [
      { label: t('nav.search'), link: '/agency/search', icon: 'search' },
      { label: t('nav.programs'), link: '/agency/programs', icon: 'layers' },
      { label: t('nav.onlineBookings'), link: '/agency/bookings', icon: 'bookings' },
      { label: t('nav.documents'), link: '/agency/documents', icon: 'documents' },
    ],
  };

  private readonly ledger: NavGroup = {
    label: t('ledger.nav.group'),
    items: [
      { label: t('ledger.nav.overview'), link: LEDGER, icon: 'home', exact: true },
      { label: t('ledger.nav.reservations'), link: `${LEDGER}/reservations`, icon: 'card' },
      { label: t('ledger.nav.operators'), link: `${LEDGER}/operators`, icon: 'building' },
    ],
  };

  /** The ledger appears only for agencies whose plan includes it. */
  readonly groups = computed<NavGroup[]>(() =>
    this.entitlements.has('ReservationLedger') ? [this.main, this.ledger] : [this.main]);

  readonly tabs = computed<NavItem[]>(() => this.entitlements.has('ReservationLedger')
    ? [...this.baseTabs, { label: t('ledger.nav.tab'), link: LEDGER, icon: 'card' }]
    : this.baseTabs);

  constructor() {
    void this.entitlements.load();
  }
}
