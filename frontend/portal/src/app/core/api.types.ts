// Mirrors of the backend DTOs (camelCase over the wire). Money fields are
// numbers for DISPLAY only — the frontend never computes prices.

export interface BrandingDto {
  displayName: string;
  primaryColor: string;
  accentColor: string;
  supportEmail: string | null;
  supportPhone: string | null;
  legalFooter: string | null;
  hasLogo: boolean;
  logoUrl: string | null;
  logoVersion: string | null;
  updatedAt: string | null;
}

/** A row of the operator program list or the agency catalogue. */
export interface ProgramListItem {
  id: string;
  name: string;
  slug: string;
  destinationId: string;
  providerCode: string;
  season: string | null;
  description: string | null;
  tagline: string | null;
  summary: string | null;
  tags: string[];
  coverImageUrl: string | null;
  status: string;
  createdAt: string;
  destinationName: string | null;
  country: string | null;
  /** First departure starting today or later. */
  nextDeparture: string | null;
  upcomingDepartures: number;
}

export interface DepartureDto {
  id: string;
  startDate: string;
  endDate: string;
  nights: number;
  transportNote: string | null;
}

export type TransportMode = 'Unspecified' | 'Flight' | 'Bus' | 'Train' | 'Ship' | 'OwnTransport' | 'Mixed';

/** Flags over the wire: 'None', 'Breakfast' or e.g. 'Breakfast, Dinner'. */
export type MealPlan = string;

export interface ProgramContentDto {
  tagline: string | null;
  summary: string | null;
  highlights: string[];
  inclusions: string[];
  exclusions: string[];
  tags: string[];
  transportMode: TransportMode;
  transportDetails: string | null;
  departurePoint: string | null;
  minGroupSize: number | null;
  maxGroupSize: number | null;
  practicalInfo: string | null;
  cancellationPolicy: string | null;
  paymentTerms: string | null;
  insurancePolicy: string | null;
  childPolicy: string | null;
}

export interface ItineraryDayDto {
  id: string;
  day: number;
  title: string;
  description: string | null;
  meals: MealPlan;
  overnight: string | null;
}

export interface ProgramImageDto {
  id: string;
  /** Public, cacheable URL; works in an <img> without the bearer token. */
  url: string;
  contentType: string;
  sizeBytes: number;
  width: number;
  height: number;
  caption: string | null;
  altText: string | null;
  sortOrder: number;
  isCover: boolean;
  createdAt: string;
}

export interface ReadinessCheckDto {
  code: string;
  title: string;
  detail: string;
  required: boolean;
  passed: boolean;
}

export interface ProgramReadinessDto {
  score: number;
  canPublish: boolean;
  checks: ReadinessCheckDto[];
}

export interface ProgramDetail {
  id: string;
  name: string;
  slug: string;
  destinationId: string;
  providerCode: string;
  season: string | null;
  description: string | null;
  status: string;
  content: ProgramContentDto;
  itinerary: ItineraryDayDto[];
  images: ProgramImageDto[];
  departures: DepartureDto[];
  hotelIds: string[];
  /** Operator view only; null in the agency catalogue. */
  readiness: ProgramReadinessDto | null;
  destination: { id: string; name: string; country: string } | null;
  hotels: { id: string; name: string; stars: number }[];
}

export interface ItineraryDayRequest {
  day: number;
  title: string;
  description: string | null;
  meals: MealPlan;
  overnight: string | null;
}

/** Replaces the whole content block and the itinerary. */
export interface SaveProgramContentRequest extends ProgramContentDto {
  itinerary: ItineraryDayRequest[];
  /** Null keeps the current slug. */
  slug: string | null;
}

export interface HotelOffer {
  hotelId: string;
  hotelName: string;
  stars: number;
  roomType: string;
  board: string;
  sellPrice: number;
  currency: string;
  agencyCommission: number;
  offerToken: string;
  offerExpiresAt: string | null;
}

export interface SearchResponse {
  programId: string;
  programName: string;
  departureId: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  offers: HotelOffer[];
}

export type Gender = 'Male' | 'Female';
export type TravelDocumentType = 'Passport' | 'IdCard';
export type PassengerType = 'Adult' | 'Child' | 'Infant';

/** What the API accepts for a passenger (POST /bookings, PUT /bookings/{id}/passengers). */
export interface PassengerRequest {
  title: string | null;
  gender: Gender | null;
  firstName: string;
  lastName: string;
  birthDate: string | null;
  nationality: string | null;
  documentType: TravelDocumentType | null;
  documentNumber: string | null;
  documentIssuingCountry: string | null;
  documentExpiryDate: string | null;
  isLead: boolean;
  email: string | null;
  phone: string | null;
}

export interface PassengerDto {
  id: string;
  title: string | null;
  gender: string | null;
  firstName: string;
  lastName: string;
  birthDate: string | null;
  passengerType: string | null;
  nationality: string | null;
  documentType: string | null;
  documentNumber: string | null;
  documentIssuingCountry: string | null;
  documentExpiryDate: string | null;
  isLead: boolean;
  email: string | null;
  phone: string | null;
}

export interface StatusHistoryDto {
  at: string;
  from: string;
  to: string;
  note: string | null;
  /** Agency | ApiClient | Operator | System — never an operator's identity. */
  actor: string;
}

export type BookingStatus =
  | 'Draft'
  | 'PriceConfirmed'
  | 'PendingConfirmation'
  | 'AwaitingPayment'
  | 'Confirmed'
  | 'Rejected'
  | 'Expired'
  | 'Cancelled'
  | 'Failed';

export interface BookingDto {
  id: string;
  ref: string;
  status: BookingStatus | string;
  programName: string;
  hotelName: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  sellPrice: number | null;
  agencyCommission: number | null;
  currency: string;
  paidAmount: number;
  balanceDue: number;
  paymentDueAt: string | null;
  providerBookingRef: string | null;
  createdAt: string;
  passengers: PassengerDto[];
  history: StatusHistoryDto[];
}

export interface RePriceResponse {
  booking: BookingDto;
  priceChanged: boolean;
  previousSellPrice: number | null;
}

export interface FinancialDocumentDto {
  id: string;
  number: string;
  kind: string;
  status: string;
  issueDate: string;
  taxEventDate: string;
  bookingRef: string | null;
  relatedDocumentNumber: string | null;
  total: number;
  currency: string;
  description: string;
  dueDate: string | null;
}

export interface ProblemDetails {
  type?: string;
  /** Stable machine code on some rejections, mapped to the portal's own wording. */
  code?: string;
  title?: string;
  detail?: string;
  status?: number;
}

// --- Operator-only shapes (served by /api/v1/admin/** and /api/v1/agencies) ---

export interface AgencyDto {
  id: string;
  name: string;
  country: string;
  status: string;
  creditLimit: number;
  contactEmail: string | null;
}

export interface PagedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
}

export interface OperatorBookingSummary {
  id: string;
  ref: string;
  status: BookingStatus | string;
  agencyId: string;
  programName: string;
  hotelName: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  sellAmount: number | null;
  paidAmount: number;
  balanceDue: number;
  currency: string;
  paymentDueAt: string | null;
  createdAt: string;
  /** Giving the supplier hold back after the booking closed. */
  providerRelease: ProviderReleaseStatus;
}

export type ProviderReleaseStatus = 'None' | 'Pending' | 'Released' | 'Failed';

export interface OperatorStatusHistory {
  at: string;
  from: string;
  to: string;
  note: string | null;
  actorType: string;
  actorUserId: string | null;
}

export type PaymentMethod = 'BankTransfer' | 'Card' | 'Cash' | 'Other';

export interface OperatorPayment {
  id: string;
  amount: number;
  currency: string;
  method: PaymentMethod | string;
  reference: string | null;
  receivedOn: string;
  recordedByUserId: string;
  note: string | null;
  recordedAt: string;
  voidedAt: string | null;
  voidedByUserId: string | null;
  voidReason: string | null;
}

export interface OperatorBooking extends OperatorBookingSummary {
  agentUserId: string;
  programId: string;
  departureId: string;
  hotelId: string;
  providerCode: string;
  providerBookingRef: string | null;
  netAmount: number | null;
  commissionAmount: number | null;
  /** The pricing breakdown persisted at re-price time, verbatim (PascalCase keys). */
  breakdown: unknown;
  passengers: PassengerDto[];
  payments: OperatorPayment[];
  history: OperatorStatusHistory[];
  providerReleaseAttempts: number;
  providerReleaseError: string | null;
  providerReleaseUpdatedAt: string | null;
}

export interface RecordPaymentRequest {
  amount: number;
  currency: string;
  method: PaymentMethod;
  receivedOn: string;
  reference: string | null;
  note: string | null;
}

// --- Agencies admin (served by /api/v1/agencies/**) ---

export type AgencyStatus = 'Active' | 'Suspended';
export type AgencyPlan = 'Core' | 'Ledger' | 'Workspace';

export type AgencyFeature = 'ExternalReservations' | 'InquiryForms' | 'EmailNotifications' | 'ReservationLedger';

/** `GET /api/v1/agency/plan` — what the caller's agency may use. */
export interface AgencyPlanDto {
  agencyId: string;
  plan: AgencyPlan;
  isActive: boolean;
  features: AgencyFeature[];
}

export type AgencyUserRole = 'AgencyAdmin' | 'Agent';

export interface AgencyBillingDto {
  legalName: string | null;
  eik: string | null;
  vatNumber: string | null;
  address: string | null;
  city: string | null;
  mol: string | null;
}

export interface AgencyDetailDto extends AgencyDto {
  plan: AgencyPlan;
  commissionLevelId: string | null;
  billing: AgencyBillingDto | null;
  createdAt: string;
}

export interface SaveAgencyRequest {
  name: string;
  country: string;
  creditLimit: number;
  contactEmail: string | null;
}

export interface UpdateAgencyRequest extends SaveAgencyRequest {
  status: AgencyStatus;
}

export interface UpdateAgencyBillingRequest {
  legalName: string;
  eik: string;
  vatNumber: string | null;
  address: string;
  city: string;
  mol: string;
}

export interface AgencyUserDto {
  id: string;
  agencyId: string;
  email: string;
  fullName: string;
  role: AgencyUserRole | string;
  isActive: boolean;
  createdAt: string;
}

export interface CreateAgencyUserRequest {
  email: string;
  fullName: string;
  role: AgencyUserRole;
  password: string;
}

export interface ApiKeyDto {
  id: string;
  agencyId: string;
  name: string;
  keyPrefix: string;
  createdAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
  lastUsedAt: string | null;
}

/** Returned once from the create call; the secret is never shown again. */
export interface ApiKeyCreatedDto {
  key: ApiKeyDto;
  secret: string;
}

export interface UpdateBrandingRequest {
  displayName: string;
  primaryColor: string;
  accentColor: string;
  supportEmail: string | null;
  supportPhone: string | null;
  legalFooter: string | null;
}

// --- Catalog admin (served by /api/v1/destinations, /api/v1/hotels, /api/v1/programs) ---

export type ProgramStatus = 'Draft' | 'Published' | 'Archived';

export interface DestinationDto {
  id: string;
  name: string;
  country: string;
  createdAt: string;
}

export interface LocationMappingDto {
  id: string;
  destinationId: string;
  providerCode: string;
  externalLocationCode: string;
}

export interface HotelDto {
  id: string;
  name: string;
  destinationId: string;
  stars: number;
  createdAt: string;
}

export interface HotelMappingDto {
  id: string;
  hotelId: string;
  providerCode: string;
  externalHotelCode: string;
}

export interface CreateProgramRequest {
  name: string;
  destinationId: string;
  providerCode: string;
  season: string | null;
  description: string | null;
}

export interface UpdateProgramRequest {
  name: string;
  season: string | null;
  description: string | null;
}

export interface CreateDepartureRequest {
  startDate: string;
  endDate: string;
  transportNote: string | null;
}

// --- Pricing admin (served by /api/v1/pricing-rules, /api/v1/exchange-rates) ---

export type RuleScope = 'Global' | 'Program' | 'Agency';
export type RuleKind = 'Markup' | 'Fee' | 'Commission';
export type RuleValueType = 'Percent' | 'FixedAmount';

export interface PricingRuleDto {
  id: string;
  name: string;
  scope: RuleScope | string;
  scopeId: string | null;
  kind: RuleKind | string;
  valueType: RuleValueType | string;
  value: number;
  priority: number;
  validFrom: string | null;
  validTo: string | null;
  enabled: boolean;
}

export interface SavePricingRuleRequest {
  name: string;
  scope: RuleScope;
  scopeId: string | null;
  kind: RuleKind;
  valueType: RuleValueType;
  value: number;
  priority: number;
  validFrom: string | null;
  validTo: string | null;
  enabled: boolean;
}

export interface ExchangeRateDto {
  id: string;
  fromCurrency: string;
  toCurrency: string;
  rate: number;
  asOf: string;
}

export interface SaveExchangeRateRequest {
  fromCurrency: string;
  rate: number;
  asOf: string;
}

// --- Documents admin (served by /api/v1/documents, /api/v1/company-profile) ---

export interface PartyDto {
  name: string;
  eik: string;
  vatNumber: string | null;
  address: string;
  city: string;
  mol: string | null;
}

/** The operator's view carries both parties and the VAT lines; agencies get the trimmed FinancialDocumentDto. */
export interface OperatorDocumentDto extends FinancialDocumentDto {
  supplier: PartyDto;
  recipient: PartyDto;
  relatedDocumentDate: string | null;
  vatTreatment: string;
  vatRatePercent: number;
  taxBase: number;
  vatAmount: number;
  legalNote: string | null;
  annulmentReason: string | null;
}

export interface IssueInvoiceRequest {
  bookingId: string;
  vatTreatment: string;
  exemptionGrounds: string | null;
  dueInDays: number;
}

export interface IssueCreditNoteRequest {
  invoiceId: string;
  reason: string;
}

export interface CompanyProfileDto {
  name: string;
  eik: string;
  vatNumber: string | null;
  address: string;
  city: string;
  mol: string;
  iban: string | null;
  bankName: string | null;
}

// --- Operator dashboard (served by /api/v1/admin/dashboard) ---

export interface OperatorDashboardKpi {
  count: number;
  amount: number;
  currency: string;
}

export type AttentionKind = 'overdue' | 'failed' | 'ready' | 'soon' | 'partial';

export interface OperatorAttentionItem {
  id: string;
  ref: string;
  agencyId: string;
  kind: AttentionKind | string;
  text: string;
  amount: number;
  currency: string;
  at: string | null;
}

export interface OperatorAgencyFigure {
  agencyId: string;
  bookings: number;
  sell: number;
  currency: string;
}

export interface OperatorDashboardDto {
  asOf: string;
  days: number;
  readyToConfirm: OperatorDashboardKpi;
  dueSoon: OperatorDashboardKpi;
  overdue: OperatorDashboardKpi;
  failedHolds: OperatorDashboardKpi;
  queue: OperatorAttentionItem[];
  created: number;
  createdPrevious: number;
  createdViaApi: number;
  confirmedSell: number;
  confirmedMargin: number;
  currency: string;
  topAgencies: OperatorAgencyFigure[];
}

// --- Reservation ledger (served by /api/v1/agency/ledger/** and /api/v1/agency/tour-operators) ---

export type LedgerReservationStatus = 'Draft' | 'Confirmed' | 'Cancelled' | 'Completed';
export type LedgerInstallmentLabel = 'Deposit' | 'Balance' | 'Other';
export type LedgerPaymentMethod = 'BankTransfer' | 'Card' | 'Cash' | 'Other';
export type InstallmentPaymentStatus = 'Unpaid' | 'PartiallyPaid' | 'Paid';
export type CommissionType = 'Percent' | 'Fixed';
export type CommissionBase = 'OperatorTotal' | 'CustomerSale' | 'Manual';
export type CommissionStatus = 'Expected' | 'PartiallyReceived' | 'Received';
export type LedgerDocumentType = 'OperatorContract' | 'Confirmation' | 'Invoice' | 'PaymentProof' | 'Other';

export interface TourOperatorDto {
  id: string;
  name: string;
  contactEmail: string | null;
  contactPhone: string | null;
  notes: string | null;
  isArchived: boolean;
}

export interface SaveTourOperatorRequest {
  name: string;
  contactEmail: string | null;
  contactPhone: string | null;
  notes: string | null;
}

export interface InstallmentRequest {
  label: LedgerInstallmentLabel;
  amount: number;
  /** Calendar date, `yyyy-MM-dd`. */
  dueDate: string;
}

export interface CommissionRequest {
  type: CommissionType;
  rate: number | null;
  base: CommissionBase | null;
  amount: number | null;
}

export interface SaveLedgerReservationRequest {
  tourOperatorId: string;
  reference: string;
  holderName: string;
  bookedOn: string;
  travelStart: string;
  travelEnd: string | null;
  operatorTotal: number;
  currency: string;
  customerSaleAmount: number | null;
  notes: string | null;
  commission: CommissionRequest | null;
}

export interface CreateLedgerReservationRequest extends SaveLedgerReservationRequest {
  status: LedgerReservationStatus;
  installments: InstallmentRequest[];
}

/** `version` is the value last read; a stale one is answered with 409 `stale_version`. */
export interface UpdateLedgerReservationRequest extends SaveLedgerReservationRequest {
  version: number;
  reason: string | null;
}

export interface LedgerInstallmentDto {
  id: string;
  label: LedgerInstallmentLabel;
  amount: number;
  dueDate: string;
  sortOrder: number;
  paidAmount: number;
  remainingAmount: number;
  status: InstallmentPaymentStatus;
  isOverdue: boolean;
}

export interface LedgerPaymentDto {
  id: string;
  amount: number;
  currency: string;
  paidOn: string;
  method: LedgerPaymentMethod;
  reference: string | null;
  note: string | null;
  recordedByUserId: string;
  createdAt: string;
  isVoided: boolean;
  voidedAt: string | null;
  voidReason: string | null;
}

export interface LedgerCommissionDto {
  type: CommissionType;
  rate: number | null;
  base: CommissionBase;
  expectedAmount: number | null;
  receivedAmount: number;
  status: CommissionStatus | null;
}

export interface LedgerReservationDto {
  id: string;
  reference: string;
  tourOperatorId: string;
  tourOperatorName: string;
  holderName: string;
  bookedOn: string;
  travelStart: string;
  travelEnd: string | null;
  operatorTotal: number;
  currency: string;
  customerSaleAmount: number | null;
  status: LedgerReservationStatus;
  notes: string | null;
  cancellationNote: string | null;
  commission: LedgerCommissionDto | null;
  scheduledTotal: number;
  /** Operator price minus the scheduled instalments; not zero means the schedule is incomplete. */
  scheduleDifference: number;
  paidTotal: number;
  outstanding: number;
  overpaid: number;
  overdueAmount: number;
  nextDueDate: string | null;
  installments: LedgerInstallmentDto[];
  payments: LedgerPaymentDto[];
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface LedgerReservationSummaryDto {
  id: string;
  reference: string;
  tourOperatorId: string;
  tourOperatorName: string;
  holderName: string;
  travelStart: string;
  travelEnd: string | null;
  operatorTotal: number;
  currency: string;
  paidTotal: number;
  outstanding: number;
  overdueAmount: number;
  nextDueDate: string | null;
  expectedCommission: number | null;
  status: LedgerReservationStatus;
}

export interface RecordLedgerPaymentRequest {
  amount: number;
  currency: string | null;
  paidOn: string;
  method: LedgerPaymentMethod;
  reference: string | null;
  note: string | null;
  /** Made once per opened form, so a retried save records nothing twice. */
  idempotencyKey: string;
}

export interface LedgerAuditEventDto {
  id: string;
  entityType: string;
  entityId: string;
  action: string;
  actorType: string;
  actorId: string;
  reason: string | null;
  changes: Record<string, { from?: unknown; to?: unknown; changed?: boolean }>;
  occurredAt: string;
}

export interface LedgerDocumentDto {
  id: string;
  paymentId: string | null;
  type: LedgerDocumentType;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  uploadedByUserId: string;
  uploadedAt: string;
}

export interface LedgerCurrencyTotalsDto {
  currency: string;
  outstanding: number;
  overdue: number;
  dueIn7Days: number;
  dueIn30Days: number;
  commissionExpected: number;
  commissionReceived: number;
}

export interface LedgerDueItemDto {
  reservationId: string;
  reference: string;
  tourOperatorName: string;
  holderName: string;
  reservationStatus: LedgerReservationStatus;
  label: LedgerInstallmentLabel;
  dueDate: string;
  remainingAmount: number;
  currency: string;
  isOverdue: boolean;
}

/** A pre-filled new-reservation form read from a contract. Nothing is saved by reading it. */
export interface LedgerContractDraftDto {
  /** Set when the operator named in the document is one of the agency's own. */
  tourOperatorId: string | null;
  operatorName: string | null;
  reference: string | null;
  holderName: string | null;
  bookedOn: string | null;
  travelStart: string | null;
  travelEnd: string | null;
  operatorTotal: number | null;
  currency: string | null;
  customerSaleAmount: number | null;
  commission: CommissionRequest | null;
  installments: InstallmentRequest[];
  /** Fields the reader was unsure about, by their API name. */
  reviewFields: string[];
}

export interface LedgerDashboardDto {
  today: string;
  activeReservations: number;
  overdueReservations: number;
  dueIn7DaysReservations: number;
  dueIn30DaysReservations: number;
  totals: LedgerCurrencyTotalsDto[];
  needsAction: LedgerDueItemDto[];
}
