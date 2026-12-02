import {api, absoluteUrl, getAuthToken, unwrapData} from './client';
import {
  ActivityItem,
  AppNotification,
  BalanceMember,
  BalancesResponse,
  Budget,
  BudgetSummary,
  Category,
  DashboardResponse,
  Deposit,
  Expense,
  ExpenseComment,
  ExpensePayload,
  FundResponse,
  FundTransaction,
  Invitation,
  MemberDetailResponse,
  OcrScan,
  Paginated,
  PersonalExpense,
  Receipt,
  Refund,
  ReportSummary,
  Settlement,
  Trip,
  TripMember,
  User,
} from './types';

interface AuthResponse {
  token: string;
  user: User;
}

export interface UploadFile {
  uri: string;
  name: string;
  type: string;
}

function formDataWithFile(file: UploadFile, extras: Record<string, string | number | undefined> = {}): FormData {
  const form = new FormData();
  form.append('file', {uri: file.uri, name: file.name, type: file.type} as unknown as Blob);
  for (const [key, value] of Object.entries(extras)) {
    if (value !== undefined && value !== null && value !== '') {
      form.append(key, String(value));
    }
  }
  return form;
}

export const AuthApi = {
  async register(payload: {
    name: string;
    email: string;
    password: string;
    password_confirmation: string;
    mobile?: string;
    preferred_currency?: string;
    timezone?: string;
    device_name?: string;
  }): Promise<AuthResponse> {
    const response = await api.post<AuthResponse>('/auth/register', payload);
    return response.data;
  },
  async login(email: string, password: string, remember = true): Promise<AuthResponse> {
    const response = await api.post<AuthResponse>('/auth/login', {
      email,
      password,
      device_name: remember ? 'GoaSplit Android' : 'GoaSplit Android (session)',
    });
    return response.data;
  },
  async me(): Promise<User> {
    const response = await api.get<{data: User}>('/auth/me');
    return unwrapData(response);
  },
  async updateProfile(payload: Record<string, unknown>): Promise<User> {
    const response = await api.patch<{data: User}>('/auth/profile', payload);
    return unwrapData(response);
  },
  async uploadAvatar(file: UploadFile, current: Record<string, unknown> = {}): Promise<User> {
    const form = new FormData();
    form.append('avatar', {uri: file.uri, name: file.name, type: file.type} as unknown as Blob);
    for (const [key, value] of Object.entries(current)) {
      if (value !== undefined && value !== null) {
        form.append(key, typeof value === 'object' ? JSON.stringify(value) : String(value));
      }
    }
    const response = await api.patch<{data: User}>('/auth/profile', form, {
      headers: {'Content-Type': 'multipart/form-data'},
    });
    return unwrapData(response);
  },
  async changePassword(payload: {
    current_password: string;
    password: string;
    password_confirmation: string;
  }): Promise<void> {
    await api.post('/auth/change-password', payload);
  },
  async forgotPassword(email: string): Promise<void> {
    await api.post('/auth/forgot-password', {email});
  },
  async resetPassword(payload: {
    token: string;
    email: string;
    password: string;
    password_confirmation: string;
  }): Promise<void> {
    await api.post('/auth/reset-password', payload);
  },
  async logout(): Promise<void> {
    await api.post('/auth/logout');
  },
  async deleteAccount(password: string): Promise<void> {
    await api.delete('/auth/account', {data: {password}});
  },
};

export const TripApi = {
  async list(params: {status?: string; q?: string; per_page?: number} = {}): Promise<Paginated<Trip>> {
    const response = await api.get<Paginated<Trip>>('/trips', {params});
    return response.data;
  },
  async show(id: number): Promise<Trip> {
    const response = await api.get<{data: Trip}>(`/trips/${id}`);
    return unwrapData(response);
  },
  async create(payload: Record<string, unknown>): Promise<Trip> {
    const response = await api.post<{data: Trip}>('/trips', payload);
    return unwrapData(response);
  },
  async update(id: number, payload: Record<string, unknown>): Promise<Trip> {
    const response = await api.patch<{data: Trip}>(`/trips/${id}`, payload);
    return unwrapData(response);
  },
  async close(id: number): Promise<Trip> {
    const response = await api.post<{data: Trip}>(`/trips/${id}/close`);
    return unwrapData(response);
  },
  async reopen(id: number): Promise<Trip> {
    const response = await api.post<{data: Trip}>(`/trips/${id}/reopen`);
    return unwrapData(response);
  },
  async archive(id: number): Promise<Trip> {
    const response = await api.post<{data: Trip}>(`/trips/${id}/archive`);
    return unwrapData(response);
  },
  async restore(id: number): Promise<Trip> {
    const response = await api.post<{data: Trip}>(`/trips/${id}/restore`);
    return unwrapData(response);
  },
  async destroy(id: number): Promise<void> {
    await api.delete(`/trips/${id}`);
  },
  async dashboard(id: number): Promise<DashboardResponse> {
    const response = await api.get<DashboardResponse>(`/trips/${id}/dashboard`);
    return response.data;
  },
  async members(id: number): Promise<TripMember[]> {
    const response = await api.get<{data: TripMember[]}>(`/trips/${id}/members`);
    return response.data.data;
  },
  async addPlaceholder(id: number, payload: {display_name: string; email?: string; role?: string}): Promise<TripMember> {
    const response = await api.post<{data: TripMember}>(`/trips/${id}/members`, payload);
    return unwrapData(response);
  },
  async updateMember(id: number, memberId: number, payload: Record<string, unknown>): Promise<TripMember> {
    const response = await api.patch<{data: TripMember}>(`/trips/${id}/members/${memberId}`, payload);
    return unwrapData(response);
  },
  async removeMember(id: number, memberId: number): Promise<void> {
    await api.delete(`/trips/${id}/members/${memberId}`);
  },
  async invitations(id: number): Promise<Invitation[]> {
    const response = await api.get<{invitations: Invitation[]}>(`/trips/${id}/invitations`);
    return response.data.invitations;
  },
  async createInvitation(id: number, payload: Record<string, unknown>): Promise<Invitation> {
    const response = await api.post<{invitation: Invitation}>(
      `/trips/${id}/invitations`,
      payload,
      {headers: {'Idempotency-Key': `invite-${id}-${Date.now()}`}},
    );
    return response.data.invitation;
  },
  async revokeInvitation(id: number, invitationId: number): Promise<void> {
    await api.delete(`/trips/${id}/invitations/${invitationId}`);
  },
  async previewInvitation(token: string): Promise<Record<string, unknown>> {
    const response = await api.get(`/invitations/${encodeURIComponent(token)}`);
    return response.data;
  },
  async acceptInvitation(value: {token?: string; code?: string}): Promise<{trip_id: number; member: TripMember}> {
    const response = await api.post('/invitations/accept', value);
    return response.data;
  },
};

export const CategoryApi = {
  async list(tripId: number, includeArchived = false): Promise<Category[]> {
    const response = await api.get<{categories: Category[]}>(`/trips/${tripId}/categories`, {
      params: includeArchived ? {include_archived: 1} : {},
    });
    return response.data.categories;
  },
  async create(tripId: number, payload: Record<string, unknown>): Promise<Category> {
    const response = await api.post<{data: Category}>(`/trips/${tripId}/categories`, payload);
    return unwrapData(response);
  },
  async update(tripId: number, categoryId: number, payload: Record<string, unknown>): Promise<Category> {
    const response = await api.patch<{data: Category}>(`/trips/${tripId}/categories/${categoryId}`, payload);
    return unwrapData(response);
  },
  async destroy(tripId: number, categoryId: number): Promise<void> {
    await api.delete(`/trips/${tripId}/categories/${categoryId}`);
  },
};

export const ExpenseApi = {
  async list(
    tripId: number,
    params: Record<string, string | number | undefined> = {},
  ): Promise<Paginated<Expense>> {
    const response = await api.get<Paginated<Expense>>(`/trips/${tripId}/expenses`, {params});
    return response.data;
  },
  async show(tripId: number, expenseId: number): Promise<Expense> {
    const response = await api.get<{data: Expense}>(`/trips/${tripId}/expenses/${expenseId}`);
    return unwrapData(response);
  },
  async create(tripId: number, payload: ExpensePayload): Promise<Expense> {
    const response = await api.post<{data: Expense}>(`/trips/${tripId}/expenses`, payload, {
      headers: {'Idempotency-Key': payload.client_uuid ?? `expense-${Date.now()}`},
    });
    return unwrapData(response);
  },
  async update(tripId: number, expenseId: number, payload: ExpensePayload): Promise<Expense> {
    const response = await api.patch<{data: Expense}>(`/trips/${tripId}/expenses/${expenseId}`, payload);
    return unwrapData(response);
  },
  async destroy(tripId: number, expenseId: number): Promise<void> {
    await api.delete(`/trips/${tripId}/expenses/${expenseId}`);
  },
  async restore(tripId: number, expenseId: number): Promise<Expense> {
    const response = await api.post<{data: Expense}>(`/trips/${tripId}/expenses/${expenseId}/restore`);
    return unwrapData(response);
  },
  async duplicate(tripId: number, expenseId: number, transactionDate?: string): Promise<Expense> {
    const response = await api.post<{data: Expense}>(`/trips/${tripId}/expenses/${expenseId}/duplicate`, {
      transaction_date: transactionDate,
    });
    return unwrapData(response);
  },
  async preview(tripId: number, payload: ExpensePayload): Promise<Record<string, unknown>> {
    const response = await api.post(`/trips/${tripId}/expenses/preview`, payload);
    return response.data;
  },
  async comments(tripId: number, expenseId: number): Promise<ExpenseComment[]> {
    const response = await api.get<{comments: ExpenseComment[]}>(
      `/trips/${tripId}/expenses/${expenseId}/comments`,
    );
    return response.data.comments;
  },
  async addComment(tripId: number, expenseId: number, body: string): Promise<ExpenseComment> {
    const response = await api.post<{comment: ExpenseComment}>(
      `/trips/${tripId}/expenses/${expenseId}/comments`,
      {body},
    );
    return response.data.comment;
  },
  async deleteComment(tripId: number, expenseId: number, commentId: number): Promise<void> {
    await api.delete(`/trips/${tripId}/expenses/${expenseId}/comments/${commentId}`);
  },
  async activity(tripId: number, expenseId: number): Promise<ActivityItem[]> {
    const response = await api.get<{activity: ActivityItem[]}>(
      `/trips/${tripId}/expenses/${expenseId}/activity`,
    );
    return response.data.activity;
  },
  async refunds(tripId: number, expenseId: number): Promise<Refund[]> {
    const response = await api.get<{refunds: Refund[]}>(
      `/trips/${tripId}/expenses/${expenseId}/refunds`,
    );
    return response.data.refunds;
  },
  async addRefund(tripId: number, expenseId: number, payload: Record<string, unknown>): Promise<Refund> {
    const response = await api.post<{data: Refund}>(
      `/trips/${tripId}/expenses/${expenseId}/refunds`,
      payload,
    );
    return unwrapData(response);
  },
  async voidRefund(tripId: number, refundId: number, reason: string): Promise<Refund> {
    const response = await api.post<{data: Refund}>(`/trips/${tripId}/refunds/${refundId}/void`, {reason});
    return unwrapData(response);
  },
};

export const ReceiptApi = {
  async list(tripId: number, params: Record<string, string | number> = {}): Promise<Receipt[]> {
    const response = await api.get<Paginated<Receipt>>(`/trips/${tripId}/receipts`, {params});
    return response.data.data;
  },
  async upload(tripId: number, file: UploadFile, expenseId?: number): Promise<Receipt> {
    const response = await api.post<{data: Receipt}>(
      `/trips/${tripId}/receipts`,
      formDataWithFile(file, {expense_id: expenseId}),
      {headers: {'Content-Type': 'multipart/form-data'}},
    );
    return unwrapData(response);
  },
  async destroy(tripId: number, receiptId: number): Promise<void> {
    await api.delete(`/trips/${tripId}/receipts/${receiptId}`);
  },
  fileUrl(receiptId: number): string {
    return absoluteUrl(`/api/v1/receipts/${receiptId}/file`);
  },
  imageSource(receiptId: number): {uri: string; headers: Record<string, string>} {
    const token = getAuthToken();
    return {
      uri: this.fileUrl(receiptId),
      headers: token ? {Authorization: `Bearer ${token}`} : {},
    };
  },
};

export const OcrApi = {
  async status(): Promise<{enabled: boolean; message: string; manual_entry_available: boolean}> {
    const response = await api.get('/ocr/status');
    return response.data;
  },
  async scan(tripId: number, file: UploadFile): Promise<OcrScan> {
    const response = await api.post<{data: OcrScan}>(
      `/trips/${tripId}/ocr-scans`,
      formDataWithFile(file),
      {headers: {'Content-Type': 'multipart/form-data'}},
    );
    return unwrapData(response);
  },
  async scans(tripId: number): Promise<OcrScan[]> {
    const response = await api.get<{scans: OcrScan[]}>(`/trips/${tripId}/ocr-scans`);
    return response.data.scans;
  },
  async show(tripId: number, scanId: number): Promise<OcrScan> {
    const response = await api.get<{data: OcrScan}>(`/trips/${tripId}/ocr-scans/${scanId}`);
    return unwrapData(response);
  },
  async retry(tripId: number, scanId: number): Promise<OcrScan> {
    const response = await api.post<{data: OcrScan}>(`/trips/${tripId}/ocr-scans/${scanId}/retry`);
    return unwrapData(response);
  },
};

export const BalanceApi = {
  async list(tripId: number): Promise<BalancesResponse> {
    const response = await api.get<BalancesResponse>(`/trips/${tripId}/balances`);
    return response.data;
  },
  async member(tripId: number, memberId: number): Promise<MemberDetailResponse> {
    const response = await api.get<MemberDetailResponse>(`/trips/${tripId}/balances/members/${memberId}`);
    return response.data;
  },
};

export const SettlementApi = {
  async list(tripId: number, params: Record<string, string | number | boolean> = {}): Promise<Settlement[]> {
    const response = await api.get<Paginated<Settlement>>(`/trips/${tripId}/settlements`, {params});
    return response.data.data;
  },
  async create(tripId: number, payload: Record<string, unknown>, screenshot?: UploadFile): Promise<Settlement> {
    const form = new FormData();
    for (const [key, value] of Object.entries(payload)) {
      if (value !== undefined && value !== null && value !== '') {
        form.append(key, String(value));
      }
    }
    if (screenshot) {
      form.append('screenshot', {
        uri: screenshot.uri,
        name: screenshot.name,
        type: screenshot.type,
      } as unknown as Blob);
    }
    const response = await api.post<{data: Settlement}>(
      `/trips/${tripId}/settlements`,
      form,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
          'Idempotency-Key': `settlement-${String(payload.client_uuid ?? Date.now())}`,
        },
      },
    );
    return unwrapData(response);
  },
  async confirm(tripId: number, settlementId: number): Promise<Settlement> {
    const response = await api.post<{data: Settlement}>(
      `/trips/${tripId}/settlements/${settlementId}/confirm`,
    );
    return unwrapData(response);
  },
  async reject(tripId: number, settlementId: number, reason: string): Promise<Settlement> {
    const response = await api.post<{data: Settlement}>(
      `/trips/${tripId}/settlements/${settlementId}/reject`,
      {reason},
    );
    return unwrapData(response);
  },
  async cancel(tripId: number, settlementId: number): Promise<Settlement> {
    const response = await api.post<{data: Settlement}>(
      `/trips/${tripId}/settlements/${settlementId}/cancel`,
    );
    return unwrapData(response);
  },
  async reverse(tripId: number, settlementId: number, reason: string): Promise<Settlement> {
    const response = await api.post<{data: Settlement}>(
      `/trips/${tripId}/settlements/${settlementId}/reverse`,
      {reason},
    );
    return unwrapData(response);
  },
};

export const BudgetApi = {
  async list(tripId: number): Promise<{budgets: Budget[]; summary: BudgetSummary}> {
    const response = await api.get<{budgets: Budget[]; summary: BudgetSummary}>(
      `/trips/${tripId}/budgets`,
    );
    return response.data;
  },
  async upsert(tripId: number, payload: Record<string, unknown>): Promise<Budget> {
    const response = await api.post<{data: Budget}>(`/trips/${tripId}/budgets`, payload);
    return unwrapData(response);
  },
  async destroy(tripId: number, budgetId: number): Promise<void> {
    await api.delete(`/trips/${tripId}/budgets/${budgetId}`);
  },
};

export const PersonalExpenseApi = {
  async list(tripId: number, params: Record<string, string | number> = {}): Promise<PersonalExpense[]> {
    const response = await api.get<Paginated<PersonalExpense>>(
      `/trips/${tripId}/personal-expenses`,
      {params},
    );
    return response.data.data;
  },
  async create(tripId: number, payload: Record<string, unknown>): Promise<PersonalExpense> {
    const response = await api.post<{data: PersonalExpense}>(
      `/trips/${tripId}/personal-expenses`,
      payload,
      {headers: {'Idempotency-Key': `personal-${String(payload.client_uuid ?? Date.now())}`}},
    );
    return unwrapData(response);
  },
  async update(tripId: number, id: number, payload: Record<string, unknown>): Promise<PersonalExpense> {
    const response = await api.patch<{data: PersonalExpense}>(
      `/trips/${tripId}/personal-expenses/${id}`,
      payload,
    );
    return unwrapData(response);
  },
  async destroy(tripId: number, id: number): Promise<void> {
    await api.delete(`/trips/${tripId}/personal-expenses/${id}`);
  },
  async convert(tripId: number, id: number, payload: Record<string, unknown>): Promise<Expense> {
    const response = await api.post<{data: Expense}>(
      `/trips/${tripId}/personal-expenses/${id}/share`,
      payload,
    );
    return unwrapData(response);
  },
};

export const FundApi = {
  async show(tripId: number): Promise<FundResponse> {
    const response = await api.get<FundResponse>(`/trips/${tripId}/fund`);
    return response.data;
  },
  async contribute(tripId: number, amountMinor: number, note?: string, memberId?: number): Promise<FundTransaction> {
    const response = await api.post<{data: FundTransaction}>(
      `/trips/${tripId}/fund/contributions`,
      {amount_minor: amountMinor, note, member_id: memberId},
    );
    return unwrapData(response);
  },
  async withdraw(tripId: number, amountMinor: number, note?: string, memberId?: number): Promise<FundTransaction> {
    const response = await api.post<{data: FundTransaction}>(
      `/trips/${tripId}/fund/withdrawals`,
      {amount_minor: amountMinor, note, member_id: memberId},
    );
    return unwrapData(response);
  },
  async refund(tripId: number, allocations: Array<{member_id: number; amount_minor: number}>, note?: string): Promise<FundTransaction> {
    const response = await api.post<{data: FundTransaction}>(
      `/trips/${tripId}/fund/refund`,
      {allocations, note},
    );
    return unwrapData(response);
  },
};

export const DepositApi = {
  async list(tripId: number, status?: string): Promise<Deposit[]> {
    const response = await api.get<Paginated<Deposit>>(`/trips/${tripId}/deposits`, {
      params: status ? {status} : {},
    });
    return response.data.data;
  },
  async create(tripId: number, payload: Record<string, unknown>): Promise<Deposit> {
    const response = await api.post<{data: Deposit}>(`/trips/${tripId}/deposits`, payload);
    return unwrapData(response);
  },
  async recordReturn(tripId: number, depositId: number, payload: Record<string, unknown>): Promise<Deposit> {
    const response = await api.post<{data: Deposit}>(
      `/trips/${tripId}/deposits/${depositId}/return`,
      payload,
    );
    return unwrapData(response);
  },
  async forfeit(tripId: number, depositId: number, payload: Record<string, unknown>): Promise<Deposit> {
    const response = await api.post<{data: Deposit}>(
      `/trips/${tripId}/deposits/${depositId}/forfeit`,
      payload,
    );
    return unwrapData(response);
  },
};

export const ReportApi = {
  async summary(tripId: number): Promise<ReportSummary> {
    const response = await api.get<ReportSummary>(`/trips/${tripId}/reports/summary`);
    return response.data;
  },
  async categories(tripId: number): Promise<{currency: string; categories: CategoryReportRow[]}> {
    const response = await api.get(`/trips/${tripId}/reports/categories`);
    return response.data;
  },
  async daily(tripId: number): Promise<{currency: string; days: DailyReportRow[]}> {
    const response = await api.get(`/trips/${tripId}/reports/daily`);
    return response.data;
  },
  async members(tripId: number): Promise<{currency: string; members: BalanceMember[]}> {
    const response = await api.get(`/trips/${tripId}/reports/members`);
    return response.data;
  },
  csvUrl(tripId: number): string {
    return absoluteUrl(`/api/v1/trips/${tripId}/reports/export.csv`);
  },
  pdfUrl(tripId: number): string {
    return absoluteUrl(`/api/v1/trips/${tripId}/reports/export.pdf`);
  },
};

type CategoryReportRow = {
  category_id: number | null;
  name: string;
  color: string;
  icon: string | null;
  gross_minor: number;
  refunded_minor: number;
  net_minor: number;
  count: number;
  percent: number;
};

type DailyReportRow = {
  date: string;
  spend_minor: number;
  gross_minor: number;
  refunded_minor: number;
  expense_count: number;
  cumulative_minor: number;
  budget_minor: number | null;
  over_budget: boolean;
};

export const NotificationApi = {
  async list(params: {unread?: boolean; per_page?: number} = {}): Promise<{
    notifications: AppNotification[];
    meta: {unread_count: number; total: number; current_page: number; last_page: number};
  }> {
    const response = await api.get('/notifications', {params});
    return response.data;
  },
  async unreadCount(): Promise<number> {
    const response = await api.get<{unread_count: number}>('/notifications/unread-count');
    return response.data.unread_count;
  },
  async markRead(id: string): Promise<void> {
    await api.post(`/notifications/${id}/read`);
  },
  async markAllRead(): Promise<void> {
    await api.post('/notifications/read-all');
  },
  async destroy(id: string): Promise<void> {
    await api.delete(`/notifications/${id}`);
  },
};

export const ActivityApi = {
  async list(tripId: number, perPage = 50): Promise<{activity: ActivityItem[]; meta: Record<string, number>}> {
    const response = await api.get(`/trips/${tripId}/activity`, {params: {per_page: perPage}});
    return response.data;
  },
};

export const SyncApi = {
  async pull(since?: string): Promise<Record<string, unknown>> {
    const response = await api.get('/sync/pull', {params: since ? {since} : {}});
    return response.data;
  },
};

export const ExpenseTemplateApi = {
  async list(tripId: number): Promise<Array<{id: number; name: string; payload: Record<string, unknown>}>> {
    const response = await api.get<{templates: Array<{id: number; name: string; payload: Record<string, unknown>}>}>(
      `/trips/${tripId}/templates`,
    );
    return response.data.templates ?? [];
  },
  async create(tripId: number, name: string, payload: Record<string, unknown>): Promise<void> {
    await api.post(`/trips/${tripId}/templates`, {name, payload});
  },
  async destroy(tripId: number, id: number): Promise<void> {
    await api.delete(`/trips/${tripId}/templates/${id}`);
  },
};

export const SavedSplitGroupApi = {
  async list(tripId: number): Promise<Array<{id: number; name: string; split_method: string; participant_ids: number[]}>> {
    const response = await api.get<{groups: Array<{id: number; name: string; split_method: string; participant_ids: number[]}>}>(
      `/trips/${tripId}/saved-split-groups`,
    );
    return response.data.groups ?? [];
  },
  async create(tripId: number, name: string, splitMethod: string, participantIds: number[]): Promise<void> {
    await api.post(`/trips/${tripId}/saved-split-groups`, {
      name,
      split_method: splitMethod,
      participant_ids: participantIds,
    });
  },
};
