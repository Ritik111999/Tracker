import { apiUrl } from '../config';
import {
  del,
  get,
  getResource,
  patchResource,
  post,
  postResource,
  resolveAssetUrl,
  upload,
  unwrap,
  type MutationOptions,
} from './client';
import type {
  Activity,
  AppNotification,
  BalancesResponse,
  Budget,
  BudgetScope,
  BudgetsResponse,
  Category,
  CreatedInvitation,
  Dashboard,
  Deposit,
  ExchangeRateResponse,
  Expense,
  ExpenseComment,
  ExpensePayload,
  ExpenseStatus,
  ExpenseTemplate,
  FundSummary,
  FundTransaction,
  Invitation,
  InvitationPreview,
  LocalFile,
  MemberDetailResponse,
  MemberStatus,
  NotificationPreferences,
  OcrScan,
  OcrStatus,
  Paginated,
  PaymentMethod,
  PersonalExpense,
  Receipt,
  RecurringExpense,
  Refund,
  ReportCategory,
  ReportDaily,
  ReportMember,
  ReportMonth,
  ReportSummary,
  Role,
  SavedSplitGroup,
  Settlement,
  SplitEquallyResponse,
  SplitMethod,
  SplitPreview,
  SyncPullResponse,
  ThemeMode,
  Trip,
  TripGeofence,
  TripJourney,
  TripLocationAlert,
  TripLocationsSnapshot,
  TripMember,
  TripStatus,
  User,
} from './types';

export interface AuthSession {
  token: string;
  user: User;
}

export interface LoginInput {
  email: string;
  password: string;
  device_name?: string;
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  password_confirmation: string;
  mobile?: string;
  preferred_currency?: string;
  timezone?: string;
  device_name?: string;
}

export interface ForgotPasswordInput {
  email: string;
}

export interface ResetPasswordInput {
  token: string;
  email: string;
  password: string;
  password_confirmation: string;
}

export interface ProfileInput {
  name?: string;
  mobile?: string | null;
  upi_id?: string | null;
  preferred_currency?: string;
  timezone?: string;
  theme?: ThemeMode;
  notification_preferences?: Partial<NotificationPreferences>;
}

export interface ChangePasswordInput {
  current_password: string;
  password: string;
  password_confirmation: string;
}

export interface TripInput {
  name: string;
  destination: string;
  description?: string | null;
  start_date: string;
  end_date: string;
  currency?: string;
  timezone?: string;
  planned_budget_minor?: number | null;
  per_person_budget_minor?: number | null;
  settings?: Record<string, unknown> | null;
}

export type TripUpdateInput = Partial<TripInput>;

export interface TripListParams {
  status?: TripStatus | 'all';
  q?: string;
  per_page?: number;
  page?: number;
}

export interface MemberInput {
  display_name: string;
  email?: string | null;
  mobile?: string | null;
  role?: Exclude<Role, 'owner'>;
}

export interface MemberUpdateInput {
  display_name?: string;
  mobile?: string | null;
  role?: Exclude<Role, 'owner'>;
  status?: MemberStatus;
}

export interface InvitationInput {
  role?: Exclude<Role, 'owner'>;
  invited_email?: string | null;
  member_id?: number | null;
  expires_in_days?: number;
  max_uses?: number;
}

export interface AcceptedInvitation {
  message: string;
  trip_id: number;
  member: {
    id: number;
    trip_id: number;
    display_name: string;
    role: Role;
  };
}

export interface CategoryInput {
  name: string;
  icon?: string;
  color?: string;
  parent_id?: number | null;
  sort_order?: number;
}

export interface CategoryUpdateInput {
  name?: string;
  icon?: string;
  color?: string;
  sort_order?: number;
  is_archived?: boolean;
}

export interface ExpenseListParams {
  status?: ExpenseStatus | 'all';
  category_id?: number;
  member_id?: number;
  from?: string;
  to?: string;
  q?: string;
  per_page?: number;
  page?: number;
}

export interface ExpenseActivityEntry {
  id: number;
  action: string;
  actor: { id: number; name: string } | null;
  meta: Record<string, unknown>;
  created_at: string;
}

export interface RefundInput {
  amount_minor: number;
  type?: 'merchant' | 'cancellation';
  received_by_member_id?: number | null;
  refund_date: string;
  reason?: string | null;
}

export interface SettlementInput {
  from_member_id: number;
  to_member_id: number;
  amount_minor: number;
  currency?: string;
  payment_method?: PaymentMethod;
  payment_date: string;
  transaction_reference?: string | null;
  notes?: string | null;
  client_uuid?: string;
}

export interface BudgetInput {
  scope: BudgetScope;
  category_id?: number | null;
  member_id?: number | null;
  amount_minor: number;
  alert_thresholds?: number[];
}

export interface PersonalExpenseInput {
  title: string;
  amount_minor?: number;
  amount?: number;
  currency?: string;
  exchange_rate?: number | string;
  exchange_rate_scaled?: number;
  category_id?: number | null;
  merchant_name?: string | null;
  transaction_date: string;
  payment_method?: PaymentMethod;
  notes?: string | null;
  receipt_id?: number | null;
  client_uuid?: string;
}

export type PersonalExpenseUpdateInput = Partial<PersonalExpenseInput>;

export interface ConvertPersonalExpenseInput {
  split_method?: Extract<
    SplitMethod,
    'equal' | 'exact' | 'percentage' | 'shares'
  >;
  participants?: Array<{
    member_id: number;
    amount_minor?: number;
    percentage?: number;
    shares?: number;
  }>;
}

export interface FundContributionInput {
  member_id?: number;
  amount_minor: number;
  note?: string | null;
}

export interface FundWithdrawalInput {
  amount_minor: number;
  member_id?: number | null;
  note?: string | null;
}

export interface FundRefundInput {
  allocations: Array<{ member_id: number; amount_minor: number }>;
  note?: string | null;
}

export interface DepositInput {
  title: string;
  amount_minor: number;
  currency?: string;
  paid_by_member_id: number;
  deposit_date: string;
  notes?: string | null;
}

export interface DepositReturnInput {
  amount_minor: number;
  refund_date?: string;
  reason?: string | null;
}

export interface DepositForfeitInput {
  amount_minor: number;
  category_id?: number | null;
  participants?: Array<{ member_id: number }>;
  transaction_date?: string;
  notes?: string | null;
}

export interface ReportCategoriesResponse {
  currency: string;
  categories: ReportCategory[];
}

export interface ReportDailyResponse {
  currency: string;
  days: ReportDaily[];
}

export interface ReportMonthlyResponse {
  currency: string;
  months: ReportMonth[];
}

export interface ReportMembersResponse {
  currency: string;
  members: ReportMember[];
}

export interface ReceiptListParams {
  expense_id?: number;
  unattached?: boolean;
  page?: number;
}

export interface OcrScanInput {
  file?: LocalFile;
  receipt_id?: number;
}

export interface ActivityListParams {
  action?: string;
  expense_id?: number;
  actor_id?: number;
  per_page?: number;
  page?: number;
}

export interface TemplateInput {
  name: string;
  payload: ExpensePayload;
}

export interface TemplateUpdateInput {
  name?: string;
  payload?: ExpensePayload;
}

export type RecurringFrequency = 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface RecurringExpenseInput {
  title: string;
  payload: ExpensePayload;
  frequency?: RecurringFrequency;
  interval?: number;
  next_run_at: string;
  ends_on?: string | null;
  is_active?: boolean;
}

export type RecurringExpenseUpdateInput = Partial<RecurringExpenseInput>;

export interface SavedSplitGroupInput {
  name: string;
  split_method?: Extract<
    SplitMethod,
    'equal' | 'exact' | 'percentage' | 'shares' | 'adjustment'
  >;
  participant_ids: number[];
}

export interface NotificationsResponse {
  notifications: AppNotification[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    unread_count: number;
  };
}

export interface DeviceRegistrationInput {
  token: string;
  platform: 'ios' | 'android' | 'web';
  device_name?: string | null;
}

function uploadFields(
  input: object,
): Record<string, string | number | boolean | undefined> {
  return Object.fromEntries(
    Object.entries(input).filter(
      ([, value]) => value !== undefined && value !== null,
    ),
  ) as Record<string, string | number | boolean | undefined>;
}

function settlementPath(tripId: number, suffix = ''): string {
  return `/trips/${tripId}/settlements${suffix}`;
}

export const api = {
  auth: {
    login: (input: LoginInput) => post<AuthSession>('/auth/login', input),
    register: (input: RegisterInput) =>
      post<AuthSession>('/auth/register', input),
    forgotPassword: (input: ForgotPasswordInput) =>
      post<{ message: string }>('/auth/forgot-password', input),
    resetPassword: (input: ResetPasswordInput) =>
      post<{ message: string }>('/auth/reset-password', input),
    me: () => getResource<User>('/auth/me'),
    updateProfile: (input: ProfileInput) =>
      patchResource<User>('/auth/profile', input),
    uploadAvatar: async (file: LocalFile) =>
      unwrap(
        await upload<{ data: User }>('/auth/profile', file, {
          method: 'patch',
          field: 'avatar',
        }),
      ),
    changePassword: (input: ChangePasswordInput) =>
      post<{ message: string }>('/auth/change-password', input),
    logout: () => post<{ message: string }>('/auth/logout'),
    logoutAll: () => post<{ message: string }>('/auth/logout-all'),
  },

  trips: {
    list: (params?: TripListParams) =>
      get<Paginated<Trip>>('/trips', { params }),
    create: (input: TripInput) => postResource<Trip>('/trips', input),
    get: (tripId: number) => getResource<Trip>(`/trips/${tripId}`),
    update: (tripId: number, input: TripUpdateInput) =>
      patchResource<Trip>(`/trips/${tripId}`, input),
    remove: (tripId: number) =>
      del<{ message: string }>(`/trips/${tripId}`),
    close: (tripId: number) =>
      postResource<Trip>(`/trips/${tripId}/close`),
    reopen: (tripId: number) =>
      postResource<Trip>(`/trips/${tripId}/reopen`),
    archive: (tripId: number) =>
      postResource<Trip>(`/trips/${tripId}/archive`),
    dashboard: (tripId: number) =>
      get<Dashboard>(`/trips/${tripId}/dashboard`),
  },

  members: {
    list: (tripId: number) =>
      get<{ data: TripMember[] }>(`/trips/${tripId}/members`).then(
        body => body.data,
      ),
    create: (tripId: number, input: MemberInput) =>
      postResource<TripMember>(`/trips/${tripId}/members`, input),
    update: (tripId: number, memberId: number, input: MemberUpdateInput) =>
      patchResource<TripMember>(
        `/trips/${tripId}/members/${memberId}`,
        input,
      ),
    remove: (tripId: number, memberId: number) =>
      del<{ message: string }>(`/trips/${tripId}/members/${memberId}`),
  },

  invitations: {
    list: (tripId: number) =>
      get<{ invitations: Invitation[] }>(
        `/trips/${tripId}/invitations`,
      ).then(body => body.invitations),
    create: (tripId: number, input: InvitationInput) =>
      post<{ invitation: CreatedInvitation; message: string }>(
        `/trips/${tripId}/invitations`,
        input,
      ).then(body => body.invitation),
    revoke: (tripId: number, invitationId: number) =>
      del<{ invitation: Invitation; message: string }>(
        `/trips/${tripId}/invitations/${invitationId}`,
      ).then(body => body.invitation),
    preview: (token: string) =>
      get<InvitationPreview>(`/invitations/${encodeURIComponent(token)}`),
    accept: (input: { token?: string; code?: string }) =>
      post<AcceptedInvitation>('/invitations/accept', input),
  },

  categories: {
    list: (tripId: number, includeArchived = false) =>
      get<{ categories: Category[] }>(`/trips/${tripId}/categories`, {
        params: includeArchived ? { include_archived: true } : undefined,
      }).then(body => body.categories),
    create: (tripId: number, input: CategoryInput) =>
      postResource<Category>(`/trips/${tripId}/categories`, input),
    update: (tripId: number, categoryId: number, input: CategoryUpdateInput) =>
      patchResource<Category>(
        `/trips/${tripId}/categories/${categoryId}`,
        input,
      ),
    remove: (tripId: number, categoryId: number) =>
      del<{ message: string }>(
        `/trips/${tripId}/categories/${categoryId}`,
      ),
  },

  expenses: {
    list: (tripId: number, params?: ExpenseListParams) =>
      get<Paginated<Expense>>(`/trips/${tripId}/expenses`, { params }),
    create: (
      tripId: number,
      input: ExpensePayload,
      options?: MutationOptions,
    ) => postResource<Expense>(`/trips/${tripId}/expenses`, input, options),
    preview: (tripId: number, input: ExpensePayload) =>
      post<SplitPreview>(`/trips/${tripId}/expenses/preview`, input),
    get: (tripId: number, expenseId: number) =>
      getResource<Expense>(`/trips/${tripId}/expenses/${expenseId}`),
    update: (
      tripId: number,
      expenseId: number,
      input: Partial<ExpensePayload>,
      options?: MutationOptions,
    ) =>
      patchResource<Expense>(
        `/trips/${tripId}/expenses/${expenseId}`,
        input,
        options,
      ),
    remove: (tripId: number, expenseId: number) =>
      del<{ message: string }>(
        `/trips/${tripId}/expenses/${expenseId}`,
      ),
    restore: (tripId: number, expenseId: number) =>
      postResource<Expense>(
        `/trips/${tripId}/expenses/${expenseId}/restore`,
      ),
    duplicate: (tripId: number, expenseId: number, date?: string) =>
      postResource<Expense>(`/trips/${tripId}/expenses/${expenseId}/duplicate`, {
        transaction_date: date,
      }),
    activity: (tripId: number, expenseId: number) =>
      get<{ activity: ExpenseActivityEntry[] }>(
        `/trips/${tripId}/expenses/${expenseId}/activity`,
      ).then(body => body.activity),
  },

  comments: {
    list: (tripId: number, expenseId: number) =>
      get<{ comments: ExpenseComment[] }>(
        `/trips/${tripId}/expenses/${expenseId}/comments`,
      ).then(body => body.comments),
    create: (tripId: number, expenseId: number, body: string) =>
      post<{ comment: ExpenseComment }>(
        `/trips/${tripId}/expenses/${expenseId}/comments`,
        { body },
      ).then(response => response.comment),
    remove: (tripId: number, expenseId: number, commentId: number) =>
      del<{ message: string }>(
        `/trips/${tripId}/expenses/${expenseId}/comments/${commentId}`,
      ),
  },

  refunds: {
    list: (tripId: number, expenseId: number) =>
      get<{ refunds: Refund[] }>(
        `/trips/${tripId}/expenses/${expenseId}/refunds`,
      ).then(body => body.refunds),
    create: async (
      tripId: number,
      expenseId: number,
      input: RefundInput,
      receipt?: LocalFile,
      idempotencyKey?: string,
    ) => {
      const path = `/trips/${tripId}/expenses/${expenseId}/refunds`;

      if (receipt) {
        return unwrap(
          await upload<{ data: Refund }>(path, receipt, {
            field: 'receipt',
            fields: uploadFields(input),
            idempotencyKey,
          }),
        );
      }

      return postResource<Refund>(path, input, { idempotencyKey });
    },
    void: (tripId: number, refundId: number, reason: string) =>
      postResource<Refund>(`/trips/${tripId}/refunds/${refundId}/void`, {
        reason,
      }),
    receiptUrl: (tripId: number, refundId: number) =>
      apiUrl(`/api/v1/trips/${tripId}/refunds/${refundId}/receipt`),
  },

  balances: {
    get: (tripId: number) =>
      get<BalancesResponse>(`/trips/${tripId}/balances`),
    splitEqually: (tripId: number, includeAll = false) =>
      post<SplitEquallyResponse>(`/trips/${tripId}/balances/split-equally`, {
        include_all: includeAll,
      }),
    member: (tripId: number, memberId: number) =>
      get<MemberDetailResponse>(
        `/trips/${tripId}/balances/members/${memberId}`,
      ),
  },

  settlements: {
    list: (
      tripId: number,
      params?: { status?: string; mine?: boolean; per_page?: number; page?: number },
    ) =>
      get<Paginated<Settlement>>(settlementPath(tripId), { params }),
    create: async (
      tripId: number,
      input: SettlementInput,
      screenshot?: LocalFile,
      idempotencyKey?: string,
    ) => {
      if (screenshot) {
        return unwrap(
          await upload<{ data: Settlement }>(
            settlementPath(tripId),
            screenshot,
            {
              field: 'screenshot',
              fields: uploadFields(input),
              idempotencyKey,
            },
          ),
        );
      }

      return postResource<Settlement>(settlementPath(tripId), input, {
        idempotencyKey,
      });
    },
    get: (tripId: number, settlementId: number) =>
      getResource<Settlement>(settlementPath(tripId, `/${settlementId}`)),
    confirm: (tripId: number, settlementId: number) =>
      postResource<Settlement>(
        settlementPath(tripId, `/${settlementId}/confirm`),
      ),
    reject: (tripId: number, settlementId: number, reason: string) =>
      postResource<Settlement>(
        settlementPath(tripId, `/${settlementId}/reject`),
        { reason },
      ),
    cancel: (tripId: number, settlementId: number) =>
      postResource<Settlement>(
        settlementPath(tripId, `/${settlementId}/cancel`),
      ),
    reverse: (tripId: number, settlementId: number, reason: string) =>
      postResource<Settlement>(
        settlementPath(tripId, `/${settlementId}/reverse`),
        { reason },
      ),
    screenshotUrl: (tripId: number, settlementId: number) =>
      apiUrl(
        `/api/v1/trips/${tripId}/settlements/${settlementId}/screenshot`,
      ),
  },

  budgets: {
    list: (tripId: number) =>
      get<BudgetsResponse>(`/trips/${tripId}/budgets`),
    upsert: (tripId: number, input: BudgetInput) =>
      postResource<Budget>(`/trips/${tripId}/budgets`, input),
    remove: (tripId: number, budgetId: number) =>
      del<{ message: string }>(`/trips/${tripId}/budgets/${budgetId}`),
  },

  personalExpenses: {
    list: (
      tripId: number,
      params?: {
        from?: string;
        to?: string;
        category_id?: number;
        per_page?: number;
        page?: number;
      },
    ) =>
      get<Paginated<PersonalExpense>>(
        `/trips/${tripId}/personal-expenses`,
        { params },
      ),
    create: (tripId: number, input: PersonalExpenseInput) =>
      postResource<PersonalExpense>(
        `/trips/${tripId}/personal-expenses`,
        input,
      ),
    get: (tripId: number, expenseId: number) =>
      getResource<PersonalExpense>(
        `/trips/${tripId}/personal-expenses/${expenseId}`,
      ),
    update: (
      tripId: number,
      expenseId: number,
      input: PersonalExpenseUpdateInput,
    ) =>
      patchResource<PersonalExpense>(
        `/trips/${tripId}/personal-expenses/${expenseId}`,
        input,
      ),
    remove: (tripId: number, expenseId: number) =>
      del<{ message: string }>(
        `/trips/${tripId}/personal-expenses/${expenseId}`,
      ),
    share: (
      tripId: number,
      expenseId: number,
      input: ConvertPersonalExpenseInput,
    ) =>
      postResource<Expense>(
        `/trips/${tripId}/personal-expenses/${expenseId}/share`,
        input,
      ),
  },

  fund: {
    show: (tripId: number) =>
      get<FundSummary>(`/trips/${tripId}/fund`),
    transactions: (
      tripId: number,
      params?: { type?: string; per_page?: number; page?: number },
    ) =>
      get<{ transactions: FundTransaction[] }>(
        `/trips/${tripId}/fund/transactions`,
        { params },
      ).then(body => body.transactions),
    contribute: (tripId: number, input: FundContributionInput) =>
      postResource<FundTransaction>(
        `/trips/${tripId}/fund/contributions`,
        input,
      ),
    withdraw: (tripId: number, input: FundWithdrawalInput) =>
      postResource<FundTransaction>(
        `/trips/${tripId}/fund/withdrawals`,
        input,
      ),
    refund: (tripId: number, input: FundRefundInput) =>
      postResource<FundTransaction>(
        `/trips/${tripId}/fund/refund`,
        input,
      ),
  },

  deposits: {
    list: (
      tripId: number,
      params?: { status?: string; per_page?: number; page?: number },
    ) =>
      get<Paginated<Deposit>>(`/trips/${tripId}/deposits`, { params }),
    create: (tripId: number, input: DepositInput) =>
      postResource<Deposit>(`/trips/${tripId}/deposits`, input),
    get: (tripId: number, depositId: number) =>
      getResource<Deposit>(`/trips/${tripId}/deposits/${depositId}`),
    recordReturn: (
      tripId: number,
      depositId: number,
      input: DepositReturnInput,
    ) =>
      postResource<Deposit>(
        `/trips/${tripId}/deposits/${depositId}/return`,
        input,
      ),
    forfeit: (
      tripId: number,
      depositId: number,
      input: DepositForfeitInput,
    ) =>
      postResource<Deposit>(
        `/trips/${tripId}/deposits/${depositId}/forfeit`,
        input,
      ),
  },

  reports: {
    summary: (tripId: number) =>
      get<ReportSummary>(`/trips/${tripId}/reports/summary`),
    categories: (tripId: number) =>
      get<ReportCategoriesResponse>(`/trips/${tripId}/reports/categories`),
    daily: (tripId: number) =>
      get<ReportDailyResponse>(`/trips/${tripId}/reports/daily`),
    monthly: (tripId: number) =>
      get<ReportMonthlyResponse>(`/trips/${tripId}/reports/monthly`),
    members: (tripId: number) =>
      get<ReportMembersResponse>(`/trips/${tripId}/reports/members`),
    exportCsvUrl: (tripId: number) =>
      apiUrl(`/api/v1/trips/${tripId}/reports/export.csv`),
    exportPdfUrl: (tripId: number) =>
      apiUrl(`/api/v1/trips/${tripId}/reports/export.pdf`),
  },

  receipts: {
    list: (tripId: number, params?: ReceiptListParams) =>
      get<Paginated<Receipt>>(`/trips/${tripId}/receipts`, { params }),
    upload: async (tripId: number, file: LocalFile, expenseId?: number) =>
      unwrap(
        await upload<{ data: Receipt }>(
          `/trips/${tripId}/receipts`,
          file,
          {
            fields: expenseId ? { expense_id: expenseId } : undefined,
          },
        ),
      ),
    remove: (tripId: number, receiptId: number) =>
      del<{ message: string }>(`/trips/${tripId}/receipts/${receiptId}`),
    fileUrl: (receipt: Receipt) => resolveAssetUrl(receipt.url),
  },

  ocr: {
    status: () => get<OcrStatus>('/ocr/status'),
    list: (tripId: number) =>
      get<{ scans: OcrScan[] }>(`/trips/${tripId}/ocr-scans`).then(
        body => body.scans,
      ),
    scan: async (
      tripId: number,
      input: OcrScanInput,
      idempotencyKey?: string,
    ) => {
      const path = `/trips/${tripId}/ocr-scans`;

      if (input.file) {
        return unwrap(
          await upload<{ data: OcrScan }>(path, input.file, {
            idempotencyKey,
          }),
        );
      }

      return postResource<OcrScan>(
        path,
        { receipt_id: input.receipt_id },
        { idempotencyKey },
      );
    },
    get: (tripId: number, scanId: number) =>
      getResource<OcrScan>(`/trips/${tripId}/ocr-scans/${scanId}`, {
        params: { include_text: true },
      }),
    retry: (tripId: number, scanId: number) =>
      postResource<OcrScan>(`/trips/${tripId}/ocr-scans/${scanId}/retry`),
  },

  activity: {
    list: (tripId: number, params?: ActivityListParams) =>
      get<Paginated<Activity>>(`/trips/${tripId}/activity`, { params }),
  },

  templates: {
    list: (tripId: number) =>
      get<{ data: ExpenseTemplate[] }>(`/trips/${tripId}/templates`).then(
        body => body.data,
      ),
    create: (tripId: number, input: TemplateInput) =>
      postResource<ExpenseTemplate>(`/trips/${tripId}/templates`, input),
    update: (tripId: number, templateId: number, input: TemplateUpdateInput) =>
      patchResource<ExpenseTemplate>(
        `/trips/${tripId}/templates/${templateId}`,
        input,
      ),
    remove: (tripId: number, templateId: number) =>
      del<{ message: string }>(`/trips/${tripId}/templates/${templateId}`),
  },

  recurringExpenses: {
    list: (tripId: number) =>
      get<{ data: RecurringExpense[] }>(
        `/trips/${tripId}/recurring-expenses`,
      ).then(body => body.data),
    create: (tripId: number, input: RecurringExpenseInput) =>
      postResource<RecurringExpense>(
        `/trips/${tripId}/recurring-expenses`,
        input,
      ),
    update: (
      tripId: number,
      recurringId: number,
      input: RecurringExpenseUpdateInput,
    ) =>
      patchResource<RecurringExpense>(
        `/trips/${tripId}/recurring-expenses/${recurringId}`,
        input,
      ),
    remove: (tripId: number, recurringId: number) =>
      del<{ message: string }>(
        `/trips/${tripId}/recurring-expenses/${recurringId}`,
      ),
    run: (tripId: number, recurringId: number, transactionDate?: string) =>
      postResource<Expense>(
        `/trips/${tripId}/recurring-expenses/${recurringId}/run`,
        transactionDate ? { transaction_date: transactionDate } : undefined,
      ),
  },

  savedSplitGroups: {
    list: (tripId: number) =>
      get<{ data: SavedSplitGroup[] }>(
        `/trips/${tripId}/saved-split-groups`,
      ).then(body => body.data),
    create: (tripId: number, input: SavedSplitGroupInput) =>
      postResource<SavedSplitGroup>(
        `/trips/${tripId}/saved-split-groups`,
        input,
      ),
    update: (
      tripId: number,
      groupId: number,
      input: Partial<SavedSplitGroupInput>,
    ) =>
      patchResource<SavedSplitGroup>(
        `/trips/${tripId}/saved-split-groups/${groupId}`,
        input,
      ),
    remove: (tripId: number, groupId: number) =>
      del<{ message: string }>(
        `/trips/${tripId}/saved-split-groups/${groupId}`,
      ),
  },

  notifications: {
    list: (
      params?: { unread?: boolean; per_page?: number; page?: number },
    ) => get<NotificationsResponse>('/notifications', { params }),
    unreadCount: () =>
      get<{ unread_count: number }>('/notifications/unread-count'),
    markRead: (notificationId: string) =>
      post<{ notification: AppNotification }>(
        `/notifications/${notificationId}/read`,
      ).then(body => body.notification),
    markAllRead: () =>
      post<{ message: string }>('/notifications/read-all'),
    remove: (notificationId: string) =>
      del<{ message: string }>(`/notifications/${notificationId}`),
    registerDevice: (input: DeviceRegistrationInput) =>
      post<{ device: { id: number; platform: string; device_name: string | null } }>(
        '/auth/devices',
        input,
      ).then(body => body.device),
    unregisterDevice: (deviceId: number) =>
      del<{ message: string }>(`/auth/devices/${deviceId}`),
  },

  exchangeRates: {
    get: (params?: { base?: string; quote?: string }) =>
      get<ExchangeRateResponse>('/exchange-rates', { params }),
  },

  sync: {
    pull: (since?: string) =>
      get<SyncPullResponse>('/sync/pull', {
        params: since ? { since } : undefined,
      }),
  },

  tracking: {
    listJourneys: (tripId: number) =>
      get<{ data: TripJourney[] }>(`/trips/${tripId}/journeys`).then(
        body => body.data,
      ),
    saveJourney: (
      tripId: number,
      input: {
        uuid?: string;
        title: string;
        notes?: string | null;
        mode: 'driving' | 'bike' | 'walking';
        distance_meters?: number;
        duration_seconds?: number;
        started_at?: string;
        ended_at?: string;
        points: Array<{ lng: number; lat: number; recorded_at?: string | null }>;
      },
    ) => postResource<TripJourney>(`/trips/${tripId}/journeys`, input),
    deleteJourney: (tripId: number, journeyId: number) =>
      del<{ message: string }>(`/trips/${tripId}/journeys/${journeyId}`),

    locations: (tripId: number) =>
      get<TripLocationsSnapshot>(`/trips/${tripId}/locations`),
    updateMyLocation: (
      tripId: number,
      input: {
        is_sharing?: boolean;
        latitude?: number | null;
        longitude?: number | null;
        accuracy_meters?: number | null;
        heading?: number | null;
        speed_mps?: number | null;
        recorded_at?: string | null;
      },
    ) =>
      post<{
        location: {
          member_id: number;
          is_sharing: boolean;
          latitude: number | null;
          longitude: number | null;
          recorded_at: string | null;
        };
        geofence_transitions: Array<{
          geofence_id: number;
          geofence_name: string;
          event: 'entered' | 'exited';
          distance_meters: number;
        }>;
      }>(`/trips/${tripId}/locations/me`, input),

    listGeofences: (tripId: number) =>
      get<{ data: TripGeofence[] }>(`/trips/${tripId}/geofences`).then(
        body => body.data,
      ),
    createGeofence: (
      tripId: number,
      input: {
        name: string;
        latitude: number;
        longitude: number;
        radius_meters: number;
        notify_on_enter?: boolean;
        notify_on_exit?: boolean;
      },
    ) => postResource<TripGeofence>(`/trips/${tripId}/geofences`, input),
    updateGeofence: (
      tripId: number,
      geofenceId: number,
      input: Partial<{
        name: string;
        latitude: number;
        longitude: number;
        radius_meters: number;
        notify_on_enter: boolean;
        notify_on_exit: boolean;
        is_active: boolean;
      }>,
    ) =>
      patchResource<TripGeofence>(
        `/trips/${tripId}/geofences/${geofenceId}`,
        input,
      ),
    deleteGeofence: (tripId: number, geofenceId: number) =>
      del<{ message: string }>(`/trips/${tripId}/geofences/${geofenceId}`),

    incomingAlerts: () =>
      get<{ data: TripLocationAlert[] }>('/location-alerts/incoming').then(
        body => body.data,
      ),
    triggerAlert: (tripId: number, memberId: number, message?: string) =>
      postResource<TripLocationAlert>(
        `/trips/${tripId}/members/${memberId}/alert`,
        message ? { message } : {},
      ),
    acknowledgeAlert: (
      tripId: number,
      alertId: number,
      coords?: { latitude: number; longitude: number },
    ) =>
      postResource<TripLocationAlert>(
        `/trips/${tripId}/location-alerts/${alertId}/acknowledge`,
        coords ?? {},
      ),
    cancelAlert: (tripId: number, alertId: number) =>
      postResource<TripLocationAlert>(
        `/trips/${tripId}/location-alerts/${alertId}/cancel`,
      ),
  },
} as const;

export type Api = typeof api;
export type { MutationOptions };
