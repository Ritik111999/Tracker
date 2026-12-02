export interface User {
  id: number;
  name: string;
  email: string;
  mobile: string | null;
  upi_id: string | null;
  preferred_currency: string;
  timezone: string;
  theme: 'system' | 'light' | 'dark';
  avatar_url: string | null;
  notification_preferences: Record<string, boolean>;
  last_login_at: string | null;
  created_at: string | null;
}

export interface TripMember {
  id: number;
  trip_id: number;
  user_id: number | null;
  display_name: string;
  email: string | null;
  role: 'owner' | 'admin' | 'member';
  status: 'active' | 'inactive';
  is_placeholder: boolean;
  avatar_url: string | null;
  joined_at: string | null;
  user: {
    id: number;
    name: string;
    email: string;
    avatar_url: string | null;
  } | null;
  created_at: string | null;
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
  status: string;
  effective_status: 'upcoming' | 'active' | 'completed' | 'archived';
  is_read_only: boolean;
  closed_at: string | null;
  archived_at: string | null;
  created_by: number;
  my_member_id: number | null;
  my_role: 'owner' | 'admin' | 'member' | null;
  members_count?: number;
  expenses_count?: number;
  settings: Record<string, unknown> | null;
  members?: TripMember[];
  creator?: {id: number; name: string; avatar_url: string | null} | null;
  created_at: string | null;
  updated_at: string | null;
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
  uploaded_by: number;
  created_at: string;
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

export interface ExpenseItem {
  id: number;
  name: string;
  quantity: string | number;
  unit_price_minor: number;
  discount_minor: number;
  line_total_minor: number;
  split_method: string;
  members: Array<{member_id: number; amount_minor: number; weight: number | null}>;
}

export interface ExpenseComment {
  id: number;
  body: string;
  user: {id: number; name: string} | null;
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
  category?: {id: number; name: string; icon: string; color: string} | null;
  merchant_name: string | null;
  location_name: string | null;
  latitude: string | number | null;
  longitude: string | number | null;
  amount_minor: number;
  currency: string;
  exchange_rate_scaled: number;
  exchange_rate: string | number;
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
  additional_charges: Array<Record<string, unknown>>;
  transaction_date: string;
  transaction_time: string | null;
  payment_method: string;
  split_method: string;
  notes: string | null;
  tags: string[];
  status: 'draft' | 'recorded' | 'voided';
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
  created_by?: {id: number; name: string} | null;
  updated_by?: {id: number; name: string} | null;
  created_at: string | null;
  updated_at: string | null;
  deleted_at: string | null;
  comments_count?: number;
}

export interface BalanceMember {
  member_id: number;
  user_id: number | null;
  display_name: string;
  avatar_url: string | null;
  role: string;
  status: string;
  is_placeholder: boolean;
  paid_minor: number;
  share_minor: number;
  total_consumption_minor: number;
  fund_consumption_minor: number;
  settlements_sent_minor: number;
  settlements_received_minor: number;
  net_minor: number;
}

export interface Debt {
  from_member_id: number;
  to_member_id: number;
  amount_minor: number;
  from?: {member_id: number; display_name: string; avatar_url: string | null} | null;
  to?: {member_id: number; display_name: string; avatar_url: string | null} | null;
}

export interface BalancesResponse {
  currency: string;
  balances: {
    members: BalanceMember[];
    totals: {
      paid_minor: number;
      share_minor: number;
      settlements_confirmed_minor: number;
      total_spent_minor: number;
      net_sum_minor: number;
    };
    pairwise: Debt[];
    suggestions: Debt[];
  };
  generated_at: string;
}

export interface Settlement {
  id: number;
  uuid: string;
  trip_id: number;
  from_member_id: number;
  to_member_id: number;
  from_member?: {
    id: number;
    display_name: string;
    avatar_url: string | null;
    user_id: number | null;
    role: string;
  } | null;
  to_member?: {
    id: number;
    display_name: string;
    avatar_url: string | null;
    user_id: number | null;
    role: string;
  } | null;
  amount_minor: number;
  currency: string;
  payment_method: string;
  payment_date: string;
  transaction_reference: string | null;
  notes: string | null;
  status: 'pending' | 'confirmed' | 'rejected' | 'cancelled' | 'reversed';
  confirmed_by: number | null;
  confirmed_at: string | null;
  rejected_by: number | null;
  rejected_at: string | null;
  rejection_reason: string | null;
  reversed_by: number | null;
  reversed_at: string | null;
  reversal_reason: string | null;
  created_by: number;
  created_at: string | null;
  updated_at: string | null;
}

export interface BudgetCategoryRow {
  budget_id: number;
  category_id: number;
  name: string | null;
  color: string | null;
  budget_minor: number;
  spent_minor: number;
  remaining_minor: number;
  percent: number;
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
  categories: BudgetCategoryRow[];
  daily: Array<{date: string; spent_minor: number}>;
  trip_budget_id: number | null;
  daily_budget_id: number | null;
}

export interface Budget {
  id: number;
  trip_id: number;
  scope: 'trip' | 'category' | 'personal' | 'daily';
  category_id: number | null;
  member_id: number | null;
  category?: {id: number; name: string; color: string} | null;
  member?: {id: number; display_name: string} | null;
  amount_minor: number;
  currency: string;
  alert_thresholds: number[];
  created_by: number;
  created_at: string | null;
  updated_at: string | null;
}

export interface DashboardResponse {
  trip: {
    id: number;
    name: string;
    destination: string;
    start_date: string;
    end_date: string;
    effective_status: string;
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
  suggestions: Debt[];
  recent_expenses: {data: Expense[]} | Expense[];
  activity: ActivityItem[];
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
  exchange_rate: string | number;
  base_amount_minor: number;
  category_id: number | null;
  category?: {id: number; name: string; color: string; icon: string} | null;
  merchant_name: string | null;
  transaction_date: string;
  payment_method: string;
  notes: string | null;
  receipt_id: number | null;
  converted_expense_id: number | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface FundPosition {
  member_id: number;
  display_name: string;
  avatar_url: string | null;
  contributed_minor: number;
  consumed_minor: number;
  position_minor: number;
}

export interface FundTransaction {
  id: number;
  trip_fund_id: number;
  type: string;
  amount_minor: number;
  member_id: number | null;
  member?: {id: number; display_name: string; avatar_url: string | null} | null;
  expense_id: number | null;
  allocations: Record<string, number> | null;
  note: string | null;
  created_by: number;
  created_at: string | null;
}

export interface FundResponse {
  currency: string;
  fund: {id: number; name: string; status: string; custodian_member_id: number | null; created_at: string | null};
  available_minor: number;
  contributed_minor: number;
  spent_minor: number;
  withdrawn_minor: number;
  refunded_minor: number;
  positions: FundPosition[];
  transactions: FundTransaction[] | {data: FundTransaction[]};
}

export interface Deposit {
  id: number;
  uuid: string;
  trip_id: number;
  title: string;
  amount_minor: number;
  currency: string;
  paid_by_member_id: number;
  paid_by?: {id: number; display_name: string} | null;
  deposit_date: string;
  status: string;
  returned_amount_minor: number;
  forfeited_amount_minor: number;
  held_amount_minor: number;
  forfeiture_expense_id: number | null;
  notes: string | null;
  refunds?: Refund[];
  created_by: number;
  created_at: string | null;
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
  received_by?: string | null;
  refund_date: string;
  reason: string | null;
  status: 'recorded' | 'voided';
  created_by: number;
  created_at: string | null;
}

export interface OcrParsed {
  merchant_name?: string | null;
  invoice_number?: string | null;
  receipt_date?: string | null;
  receipt_time?: string | null;
  currency?: string | null;
  subtotal_minor?: number | null;
  cgst_minor?: number | null;
  sgst_minor?: number | null;
  igst_minor?: number | null;
  service_charge_minor?: number | null;
  discount_minor?: number | null;
  tip_minor?: number | null;
  round_off_minor?: number | null;
  grand_total_minor?: number | null;
  amount_paid_minor?: number | null;
  payment_method?: string | null;
  line_items?: Array<{
    name: string;
    quantity: number | null;
    unit_price_minor: number | null;
    line_total_minor: number | null;
  }>;
  confidence?: Record<string, number>;
  category_id?: number | null;
}

export interface OcrScan {
  id: number;
  uuid: string;
  trip_id: number;
  receipt_id: number;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  provider: string;
  engine: number;
  language: string;
  confidence: number | null;
  parsed: OcrParsed | null;
  candidates: Array<{amount_minor: number; label?: string; score?: number}>;
  error_code: string | null;
  error_message: string | null;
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
  role: string;
  invited_email: string | null;
  member_id: number | null;
  member: {id: number; display_name: string} | null;
  created_by: number;
  creator: {id: number; name: string} | null;
  expires_at: string;
  max_uses: number;
  uses: number;
  uses_left: number;
  is_usable: boolean;
  revoked_at: string | null;
  created_at: string | null;
  token?: string;
  invite_url?: string;
}

export interface ActivityItem {
  id: number;
  action: string;
  actor: {id: number; name: string} | null;
  subject_type?: string | null;
  subject_id?: number | null;
  expense_id?: number | null;
  meta?: Record<string, unknown>;
  created_at: string | null;
}

export interface AppNotification {
  id: string;
  type: string | null;
  title: string | null;
  body: string | null;
  data: Record<string, unknown>;
  read_at: string | null;
  created_at: string | null;
}

export interface CategoryReportRow {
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

export interface DailyReportRow {
  date: string;
  spend_minor: number;
  gross_minor: number;
  refunded_minor: number;
  expense_count: number;
  cumulative_minor: number;
  budget_minor: number | null;
  over_budget: boolean;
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
  largest_expense: {id: number; title: string; base_amount_minor: number; transaction_date: string} | null;
  budget: BudgetSummary | null;
  balances: BalancesResponse['balances'];
  by_category: CategoryReportRow[];
  by_payment_method: Array<{method: string; amount_minor: number; count: number}>;
  by_month: Array<{month: string; net_minor: number; gross_minor: number; refunded_minor: number; count: number}>;
  generated_at: string;
}

export interface MemberDetailResponse {
  currency: string;
  member: {
    id: number;
    display_name: string;
    user_id: number | null;
    avatar_url: string | null;
    role: string;
    status: string;
    is_placeholder: boolean;
  };
  stats: BalanceMember | null;
  participation: Array<{
    expense_id: number;
    title: string;
    transaction_date: string;
    base_amount_minor: number;
    my_share_minor: number | null;
    paid_minor: number;
    role: string;
  }>;
  settlements: Array<{
    id: number;
    from_member_id: number;
    to_member_id: number;
    amount_minor: number;
    currency: string;
    status: string;
    payment_date: string;
  }>;
}

export interface Paginated<T> {
  data: T[];
  current_page?: number;
  last_page?: number;
  per_page?: number;
  total?: number;
  links?: unknown;
  meta?: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}

export interface ExpensePayload {
  title: string;
  description?: string | null;
  category_id?: number | null;
  merchant_name?: string | null;
  location_name?: string | null;
  amount_minor: number;
  currency?: string;
  exchange_rate?: number;
  exchange_rate_scaled?: number;
  transaction_date: string;
  transaction_time?: string | null;
  payment_method?: string;
  split_method: string;
  participants: Array<{
    member_id: number;
    amount_minor?: number;
    percentage?: number;
    shares?: number;
    adjustment_minor?: number;
  }>;
  payers: Array<{payer_type?: 'member' | 'fund'; member_id?: number | null; amount_minor: number}>;
  items?: Array<Record<string, unknown>>;
  additional_charges?: Array<Record<string, unknown>>;
  discount_minor?: number;
  round_off_minor?: number;
  notes?: string | null;
  tags?: string[];
  status?: 'draft' | 'recorded';
  invoice_number?: string | null;
  receipt_ids?: number[];
  allow_duplicate?: boolean;
  version?: number;
  client_uuid?: string;
}
