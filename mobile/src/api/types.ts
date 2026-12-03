export type ThemeMode = 'system' | 'light' | 'dark';
export type Role = 'owner' | 'admin' | 'member';
export type MemberStatus = 'active' | 'inactive';
export type TripStatus = 'upcoming' | 'active' | 'completed' | 'archived';
export type PaymentMethod =
  | 'cash'
  | 'upi'
  | 'debit_card'
  | 'credit_card'
  | 'bank_transfer'
  | 'other';
export type SplitMethod =
  | 'equal'
  | 'exact'
  | 'percentage'
  | 'shares'
  | 'itemized'
  | 'adjustment'
  | 'individual';
export type ExpenseStatus = 'draft' | 'recorded' | 'voided';
export type SettlementStatus =
  | 'pending'
  | 'confirmed'
  | 'rejected'
  | 'cancelled'
  | 'reversed';
export type BudgetScope = 'trip' | 'category' | 'personal' | 'daily';

export interface PaginationLink {
  url: string | null;
  label: string;
  active: boolean;
}

export interface Paginated<T> {
  data: T[];
  links: {
    first: string | null;
    last: string | null;
    prev: string | null;
    next: string | null;
  };
  meta: {
    current_page: number;
    from: number | null;
    last_page: number;
    links: PaginationLink[];
    path: string;
    per_page: number;
    to: number | null;
    total: number;
  };
}

export interface NotificationPreferences {
  expense_activity: boolean;
  settlements: boolean;
  budgets: boolean;
  reminders: boolean;
  invitations: boolean;
  comments: boolean;
}

export interface User {
  id: number;
  name: string;
  email: string;
  mobile: string | null;
  upi_id: string | null;
  preferred_currency: string;
  timezone: string;
  theme: ThemeMode;
  avatar_url: string | null;
  notification_preferences: NotificationPreferences;
  last_login_at: string | null;
  created_at: string | null;
}

export interface MemberUser {
  id: number;
  name: string;
  email?: string;
  mobile?: string | null;
  avatar_url: string | null;
  upi_id?: string | null;
}

export interface TripMember {
  id: number;
  trip_id: number;
  user_id: number | null;
  display_name: string;
  email: string | null;
  mobile?: string | null;
  role: Role;
  status: MemberStatus;
  is_placeholder: boolean;
  avatar_url: string | null;
  joined_at: string | null;
  user?: MemberUser | null;
  created_at: string;
}

export interface TripCreator {
  id: number;
  name: string;
  avatar_url: string | null;
}

export interface Trip {
  id: number;
  uuid: string;
  name: string;
  destination: string;
  description: string | null;
  cover_image_url: string | null;
  start_date: string;
  end_date: string;
  currency: string;
  timezone: string;
  planned_budget_minor: number | null;
  per_person_budget_minor: number | null;
  status: TripStatus;
  effective_status: TripStatus;
  is_read_only: boolean;
  closed_at: string | null;
  archived_at: string | null;
  created_by: number;
  my_member_id?: number | null;
  my_role?: Role | null;
  members_count?: number;
  expenses_count?: number;
  settings?: Record<string, unknown> | null;
  members?: TripMember[];
  creator?: TripCreator | null;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: number;
  trip_id: number | null;
  name: string;
  slug: string;
  icon: string;
  color: string;
  parent_id: number | null;
  is_default: boolean;
  is_archived: boolean;
  sort_order: number;
  children?: Category[];
}

export interface ExpensePayer {
  id: number;
  payer_type: 'member' | 'fund';
  member_id: number | null;
  display_name: string;
  avatar_url: string | null;
  amount_minor: number;
}

export interface ExpenseSplit {
  id: number;
  member_id: number;
  display_name: string | null;
  avatar_url: string | null;
  amount_minor: number;
  ledger_share_minor: number;
  fund_share_minor: number;
  percentage: string | number | null;
  shares: number | null;
  adjustment_minor: number;
}

export interface ExpenseItemMember {
  member_id: number;
  amount_minor: number;
  weight: number | null;
}

export interface ExpenseItem {
  id: number;
  name: string;
  quantity: string | number;
  unit_price_minor: number;
  discount_minor: number;
  line_total_minor: number;
  split_method: SplitMethod;
  members: ExpenseItemMember[];
}

export interface Receipt {
  id: number;
  uuid: string;
  trip_id: number;
  expense_id: number | null;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  width: number | null;
  height: number | null;
  sha256: string;
  url: string;
  uploaded_by: number | null;
  created_at: string;
}

export interface Refund {
  id: number;
  uuid: string;
  trip_id: number;
  expense_id: number | null;
  deposit_id: number | null;
  type: string;
  amount_minor: number;
  currency: string;
  received_by_member_id: number | null;
  received_by: string | null;
  refund_date: string;
  reason: string | null;
  status: 'recorded' | 'voided';
  created_by: number;
  created_at: string;
}

export interface ExpenseComment {
  id: number;
  body: string;
  user: { id: number; name: string } | null;
  created_at: string;
}

export interface Expense {
  id: number;
  uuid: string;
  trip_id: number;
  title: string;
  description: string | null;
  category_id: number | null;
  subcategory_id: number | null;
  category: Pick<Category, 'id' | 'name' | 'icon' | 'color'> | null;
  merchant_name: string | null;
  location_name: string | null;
  latitude: number | null;
  longitude: number | null;
  amount_minor: number;
  currency: string;
  exchange_rate_scaled: number;
  exchange_rate: string;
  exchange_rate_source: string | null;
  exchange_rate_at: string | null;
  base_amount_minor: number;
  base_currency: string;
  subtotal_minor: number | null;
  cgst_minor: number;
  sgst_minor: number;
  igst_minor: number;
  service_charge_minor: number;
  delivery_charge_minor: number;
  tip_minor: number;
  discount_minor: number;
  round_off_minor: number;
  additional_charges: AdditionalCharge[];
  transaction_date: string;
  transaction_time: string | null;
  payment_method: PaymentMethod;
  split_method: SplitMethod;
  notes: string | null;
  tags: string[];
  status: ExpenseStatus;
  source: string;
  invoice_number: string | null;
  version: number;
  duplicate_of_id: number | null;
  duplicate_override: boolean;
  recurring_expense_id: number | null;
  refunded_minor: number;
  refunds?: Refund[];
  payers?: ExpensePayer[];
  splits?: ExpenseSplit[];
  items?: ExpenseItem[];
  receipts?: Receipt[];
  comments?: ExpenseComment[];
  created_by: number | { id: number; name: string } | null;
  updated_by?: { id: number; name: string } | null;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface AdditionalCharge {
  type: string;
  amount_minor: number;
  distribution?: 'equal' | 'proportional' | 'custom';
  allocations?: Record<string, number> | null;
  position?: number;
}

export interface BalanceMember {
  member_id: number;
  user_id: number | null;
  display_name: string;
  avatar_url: string | null;
  role: Role;
  status: MemberStatus;
  is_placeholder: boolean;
  paid_minor: number;
  share_minor: number;
  total_consumption_minor: number;
  fund_consumption_minor: number;
  settlements_sent_minor: number;
  settlements_received_minor: number;
  net_minor: number;
}

export interface DebtEnd {
  member_id: number;
  display_name: string;
  avatar_url: string | null;
}

export interface DebtSuggestion {
  from_member_id: number;
  to_member_id: number;
  amount_minor: number;
  from: DebtEnd | null;
  to: DebtEnd | null;
}

export interface Balances {
  members: BalanceMember[];
  totals: {
    paid_minor: number;
    share_minor: number;
    settlements_confirmed_minor: number;
    total_spent_minor: number;
    net_sum_minor: number;
    unsplit_equal_expenses_count?: number;
  };
  pairwise: DebtSuggestion[];
  suggestions: DebtSuggestion[];
}

export interface BalancesResponse {
  currency: string;
  balances: Balances;
  generated_at: string;
}

export interface SplitEquallyResponse extends BalancesResponse {
  updated_count: number;
}

export interface MemberDetailResponse {
  currency: string;
  member: {
    id: number;
    display_name: string;
    user_id: number | null;
    mobile?: string | null;
    avatar_url: string | null;
    role: Role;
    status: MemberStatus;
    is_placeholder: boolean;
  };
  stats: BalanceMember;
  participation: Array<{
    expense_id: number;
    title: string;
    transaction_date: string;
    base_amount_minor: number;
    my_share_minor: number | null;
    paid_minor: number;
    role: 'both' | 'payer' | 'participant';
  }>;
  settlements: Array<{
    id: number;
    from_member_id: number;
    to_member_id: number;
    amount_minor: number;
    currency: string;
    status: SettlementStatus;
    payment_date: string;
  }>;
}

export interface SettlementMember {
  id: number;
  display_name: string;
  avatar_url: string | null;
  user_id: number | null;
  role: Role;
}

export interface Settlement {
  id: number;
  uuid: string;
  trip_id: number;
  from_member_id: number;
  to_member_id: number;
  from_member?: SettlementMember | null;
  to_member?: SettlementMember | null;
  amount_minor: number;
  currency: string;
  payment_method: PaymentMethod;
  payment_date: string;
  transaction_reference: string | null;
  notes: string | null;
  status: SettlementStatus;
  confirmed_by: number | null;
  confirmed_at: string | null;
  rejected_by: number | null;
  rejected_at: string | null;
  rejection_reason: string | null;
  reversed_by: number | null;
  reversed_at: string | null;
  reversal_reason: string | null;
  created_by: number;
  created_at: string;
  updated_at: string;
}

export interface BudgetSummary {
  days: number;
  elapsed_days: number;
  remaining_days: number;
  group_spent_minor: number;
  group_budget_minor: number | null;
  group_remaining_minor: number | null;
  group_percent: number;
  per_person_budget_minor: number | null;
  personal_budget_minor: number | null;
  personal_remaining_minor: number | null;
  personal_percent: number;
  my_shared_consumption_minor: number;
  personal_spent_minor: number;
  my_total_cost_minor: number;
  daily_budget_minor: number | null;
  average_daily_spend_minor: number;
  estimated_remaining_cost_minor: number;
  remaining_daily_allowance_minor: number | null;
  categories: Array<{
    budget_id: number;
    category_id: number | null;
    name: string | null;
    color: string | null;
    budget_minor: number;
    spent_minor: number;
    remaining_minor: number;
    percent: number;
  }>;
  daily: Array<{ date: string; spent_minor: number }>;
  trip_budget_id: number | null;
  daily_budget_id: number | null;
}

export interface Budget {
  id: number;
  trip_id: number;
  scope: BudgetScope;
  category_id: number | null;
  member_id: number | null;
  category: { id: number; name: string; color: string } | null;
  member: { id: number; display_name: string } | null;
  amount_minor: number;
  currency: string;
  alert_thresholds: number[];
  created_by: number;
  created_at: string;
  updated_at: string;
}

export interface BudgetsResponse {
  budgets: Budget[];
  summary: BudgetSummary;
}

export interface Dashboard {
  trip: {
    id: number;
    name: string;
    destination: string;
    start_date: string;
    end_date: string;
    effective_status: TripStatus;
    is_read_only: boolean;
    days: number;
    day_number: number;
    members_count: number;
    expenses_count: number;
  };
  totals: {
    gross_spend_minor: number;
    refunded_minor: number;
    net_spend_minor: number;
    my_paid_minor: number;
    my_consumption_minor: number;
    my_net_minor: number;
    pending_settlements: number;
    fund_available_minor: number | null;
  };
  budget: BudgetSummary;
  suggestions: DebtSuggestion[];
  recent_expenses: Expense[];
  activity: Array<{
    id: number;
    action: string;
    actor: { id: number; name: string } | null;
    meta: Record<string, unknown>;
    created_at: string;
  }>;
}

export interface PersonalExpense {
  id: number;
  uuid: string;
  trip_id: number;
  user_id: number;
  title: string;
  amount_minor: number;
  currency: string;
  exchange_rate_scaled: number;
  exchange_rate: string;
  base_amount_minor: number;
  category_id: number | null;
  category: { id: number; name: string; color: string; icon: string } | null;
  merchant_name: string | null;
  transaction_date: string;
  payment_method: PaymentMethod;
  notes: string | null;
  receipt_id: number | null;
  converted_expense_id: number | null;
  created_at: string;
  updated_at: string;
}

export interface FundTransaction {
  id: number;
  trip_fund_id: number;
  type: 'contribution' | 'expense' | 'withdrawal' | 'refund' | 'adjustment';
  amount_minor: number;
  member_id: number | null;
  member: { id: number; display_name: string; avatar_url: string | null } | null;
  expense_id: number | null;
  allocations: Record<string, number> | null;
  note: string | null;
  created_by: number;
  created_at: string;
}

export interface FundSummary {
  currency: string;
  fund: {
    id: number;
    name: string;
    status: string;
    custodian_member_id: number | null;
    created_at: string;
  };
  available_minor: number;
  contributed_minor: number;
  spent_minor: number;
  withdrawn_minor: number;
  refunded_minor: number;
  positions: Array<{
    member_id: number;
    display_name: string;
    amount_minor: number;
  }>;
  transactions: FundTransaction[];
}

export interface Deposit {
  id: number;
  uuid: string;
  trip_id: number;
  title: string;
  amount_minor: number;
  currency: string;
  paid_by_member_id: number | null;
  paid_by: { id: number; display_name: string } | null;
  deposit_date: string;
  status: string;
  returned_amount_minor: number;
  forfeited_amount_minor: number;
  held_amount_minor: number;
  forfeiture_expense_id: number | null;
  notes: string | null;
  refunds?: Refund[];
  created_by: number;
  created_at: string;
}

export interface Activity {
  id: number;
  action: string;
  actor: { id: number; name: string } | null;
  subject_type: string;
  subject_id: number;
  expense_id: number | null;
  meta: Record<string, unknown>;
  created_at: string;
}

export interface AppNotification {
  id: string;
  type: string;
  title: string | null;
  body: string | null;
  data: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
}

export interface OcrTotalCandidate {
  label: string;
  amount_minor: number;
  line: number;
  line_text: string;
  confidence: number;
  arithmetic_match: boolean;
}

export interface ParsedReceipt {
  currency: string;
  merchant_name: string | null;
  invoice_number: string | null;
  receipt_date: string | null;
  receipt_time: string | null;
  subtotal_minor: number | null;
  cgst_minor: number | null;
  sgst_minor: number | null;
  igst_minor: number | null;
  service_charge_minor: number | null;
  delivery_charge_minor: number | null;
  tip_minor: number | null;
  discount_minor: number;
  round_off_minor: number;
  grand_total_minor: number | null;
  amount_paid_minor: number | null;
  payment_method: PaymentMethod | null;
  line_items: Array<{
    name: string;
    quantity: string;
    unit_price_minor: number;
    line_total_minor: number;
  }>;
  total_candidates: OcrTotalCandidate[];
  confidence: {
    grand_total: number;
    merchant_name: number;
    receipt_date: number;
    invoice_number: number;
    basis: string;
  };
  warnings: string[];
  computed_total_minor: number | null;
  parsed_at: string;
}

export interface OcrScan {
  id: number;
  uuid: string;
  trip_id: number;
  receipt_id: number | null;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  provider: string;
  engine: number;
  language: string;
  confidence: number | null;
  parsed: ParsedReceipt | null;
  candidates: OcrTotalCandidate[];
  extracted_text?: string | null;
  error_code: string | null;
  error_message: string | null;
  cached_from_scan_id: number | null;
  cached: boolean;
  attempts: number;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface Invitation {
  id: number;
  trip_id: number;
  code: string;
  role: Role;
  invited_email: string | null;
  member_id: number | null;
  member: { id: number; display_name: string } | null;
  created_by: number;
  creator: { id: number; name: string } | null;
  expires_at: string;
  max_uses: number;
  uses: number;
  uses_left: number;
  is_usable: boolean;
  revoked_at: string | null;
  created_at: string;
}

export interface CreatedInvitation extends Invitation {
  token: string;
  invite_url: string;
}

export interface InvitationPreview {
  valid: boolean;
  trip: {
    id: number;
    name: string;
    destination: string;
    start_date: string;
    end_date: string;
    currency: string;
    cover_image_url: string | null;
  };
  inviter: { name: string | null };
  role: Role;
  expires_at: string;
  uses_left: number;
  requires_email: string | null;
}

export interface ReportCategory {
  category_id: number | null;
  name: string;
  color: string;
  icon: string | null;
  gross_minor: number;
  refunded_minor: number;
  net_minor: number;
  count: number;
  percent: number;
}

export interface ReportDaily {
  date: string;
  spend_minor: number;
  gross_minor: number;
  refunded_minor: number;
  expense_count: number;
  cumulative_minor: number;
  budget_minor: number | null;
  over_budget: boolean;
}

export interface ReportMonth {
  month: string;
  net_minor: number;
  gross_minor: number;
  refunded_minor: number;
  count: number;
}

export interface ReportMember extends BalanceMember {
  personal_spend_minor: number;
  total_cost_minor: number;
}

export interface ReportSummary {
  currency: string;
  expense_count: number;
  gross_spend_minor: number;
  refunded_minor: number;
  net_spend_minor: number;
  personal_spend_minor: number;
  combined_spend_minor: number;
  average_per_day_minor: number;
  average_per_member_minor: number;
  days: number;
  active_members: number;
  settled_minor: number;
  largest_expense: {
    id: number;
    title: string;
    base_amount_minor: number;
    transaction_date: string;
  } | null;
  budget: BudgetSummary | null;
  balances: Balances;
  by_category: ReportCategory[];
  by_payment_method: Array<{ method: string; amount_minor: number; count: number }>;
  by_month: ReportMonth[];
  generated_at: string;
}

export interface ExpenseTemplate {
  id: number;
  trip_id: number;
  name: string;
  payload: ExpensePayload;
  created_by: number;
  created_at: string;
  updated_at: string;
}

export interface RecurringExpense {
  id: number;
  trip_id: number;
  title: string;
  payload: ExpensePayload;
  frequency: 'daily' | 'weekly' | 'monthly' | 'yearly';
  interval: number;
  next_run_at: string;
  ends_on: string | null;
  last_run_at: string | null;
  is_active: boolean;
  created_by: number;
  created_at: string;
}

export interface SavedSplitGroup {
  id: number;
  trip_id: number;
  name: string;
  split_method: SplitMethod;
  participant_ids: number[];
  created_by: number;
  created_at: string;
}

export interface ExchangeRate {
  base_currency: string;
  quote_currency: string;
  rate_scaled: number;
  rate: string;
  source: string | null;
  fetched_at: string | null;
}

export interface ExchangeRateResponse {
  base_currency: string;
  supported_currencies: string[];
  rates: ExchangeRate[];
  note: string;
}

export interface SyncPullResponse {
  server_time: string;
  since: string;
  trips: Trip[];
  expenses: Expense[];
  settlements: Settlement[];
  personal_expenses: PersonalExpense[];
  budgets: Budget[];
  deposits: Deposit[];
  refunds: Refund[];
  categories: Category[];
  notes: string[];
}

export interface ParticipantPayload {
  member_id: number;
  amount_minor?: number;
  percentage?: number;
  shares?: number;
  adjustment_minor?: number;
}

export interface PayerPayload {
  payer_type?: 'member' | 'fund';
  member_id?: number | null;
  amount_minor: number;
  fund?: boolean;
}

export interface ItemPayload {
  name: string;
  quantity?: number | string;
  unit_price_minor: number;
  discount_minor?: number;
  line_total_minor?: number;
  split_method?: SplitMethod;
  members: Array<{
    member_id: number;
    amount_minor?: number;
    percentage?: number;
    shares?: number;
    weight?: number;
  }>;
}

export interface ExpensePayload {
  title: string;
  description?: string | null;
  category_id?: number | null;
  subcategory_id?: number | null;
  merchant_name?: string | null;
  location_name?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  amount_minor: number;
  currency?: string;
  exchange_rate?: number | string;
  exchange_rate_scaled?: number;
  transaction_date: string;
  transaction_time?: string | null;
  payment_method?: PaymentMethod;
  split_method: SplitMethod;
  participants?: ParticipantPayload[];
  payers?: PayerPayload[];
  items?: ItemPayload[];
  additional_charges?: AdditionalCharge[];
  subtotal_minor?: number | null;
  cgst_minor?: number;
  sgst_minor?: number;
  igst_minor?: number;
  service_charge_minor?: number;
  delivery_charge_minor?: number;
  tip_minor?: number;
  discount_minor?: number;
  round_off_minor?: number;
  notes?: string | null;
  tags?: string[];
  status?: 'draft' | 'recorded';
  source?: string;
  invoice_number?: string | null;
  client_uuid?: string;
  receipt_ids?: number[];
  allow_duplicate?: boolean;
  version?: number;
}

export interface SplitPreview {
  amount_minor: number;
  base_amount_minor: number;
  currency: string;
  base_currency: string;
  exchange_rate_scaled: number;
  split_method: SplitMethod;
  splits: Array<{
    member_id: number;
    amount_minor: number;
    percentage?: string | number;
    shares?: number;
    adjustment_minor?: number;
    display_name: string | null;
    avatar_url: string | null;
  }>;
  payers: Array<{
    payer_type: 'member' | 'fund';
    member_id: number | null;
    amount_minor: number;
    display_name: string;
    avatar_url?: string | null;
  }>;
  items: Array<unknown>;
  additional_charges: AdditionalCharge[];
  total_allocated_minor: number;
  warnings: string[];
}

export interface DuplicateCandidate {
  expense_id: number;
  title?: string;
  amount_minor?: number;
  transaction_date?: string;
  merchant_name?: string | null;
  reasons?: string[];
}

export interface OcrStatus {
  enabled: boolean;
  provider: string;
  manual_entry_available: boolean;
  message: string;
}

export interface ApiErrorBody {
  message?: string;
  code?: string;
  errors?: Record<string, string[]>;
  duplicates?: DuplicateCandidate[];
}

export interface LocalFile {
  uri: string;
  name: string;
  type: string;
  size?: number;
}

export type JourneyMode = 'driving' | 'bike' | 'walking';

export interface JourneyPoint {
  lng: number;
  lat: number;
  recorded_at?: string | null;
}

export interface TripJourney {
  id: number;
  uuid: string;
  trip_id: number;
  created_by_member_id: number;
  creator: {
    id: number;
    display_name: string;
    avatar_url: string | null;
  } | null;
  title: string;
  notes: string | null;
  mode: JourneyMode;
  distance_meters: number;
  duration_seconds: number;
  points_count: number;
  route_geojson: {
    type: 'Feature';
    geometry: {
      type: 'LineString';
      coordinates: Array<[number, number]>;
    };
    properties?: {
      timestamps?: Array<string | null>;
    };
  };
  started_at: string | null;
  ended_at: string | null;
  created_at: string | null;
}

export interface TripMemberLocation {
  member_id: number;
  user_id: number | null;
  display_name: string;
  mobile?: string | null;
  avatar_url: string | null;
  role: string;
  is_placeholder: boolean;
  is_sharing: boolean;
  latitude: number | null;
  longitude: number | null;
  accuracy_meters: number | null;
  heading: number | null;
  speed_mps: number | null;
  recorded_at: string | null;
}

export interface TripGeofence {
  id: number;
  uuid: string;
  trip_id: number;
  created_by_member_id: number;
  name: string;
  latitude: number;
  longitude: number;
  radius_meters: number;
  notify_on_enter: boolean;
  notify_on_exit: boolean;
  is_active: boolean;
  created_at: string | null;
}

export interface TripLocationAlert {
  id: number;
  uuid: string;
  trip_id: number;
  trip_name: string | null;
  triggered_by_member_id: number;
  triggered_by: {
    id: number;
    display_name: string;
    avatar_url: string | null;
  } | null;
  target_member_id: number;
  target_member: {
    id: number;
    display_name: string;
    avatar_url: string | null;
  } | null;
  alert_type: string;
  message: string | null;
  status: 'ringing' | 'acknowledged' | 'cancelled';
  acknowledged_at: string | null;
  resolved_at: string | null;
  created_at: string | null;
}

export interface TripLocationsSnapshot {
  members: TripMemberLocation[];
  geofences: TripGeofence[];
  alerts: TripLocationAlert[];
}
