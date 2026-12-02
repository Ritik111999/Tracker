import {useInfiniteQuery, useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {
  ActivityApi,
  BalanceApi,
  BudgetApi,
  CategoryApi,
  DepositApi,
  ExpenseApi,
  FundApi,
  NotificationApi,
  OcrApi,
  PersonalExpenseApi,
  ReceiptApi,
  ReportApi,
  SettlementApi,
  TripApi,
} from '../api';
import {useTrip} from '../store/TripContext';
import {useAuth} from '../store/AuthContext';

export const qk = {
  trips: (params?: unknown) => ['trips', params ?? {}] as const,
  trip: (id: number) => ['trip', id] as const,
  dashboard: (id: number) => ['dashboard', id] as const,
  members: (id: number) => ['members', id] as const,
  categories: (id: number, archived = false) => ['categories', id, archived] as const,
  expenses: (id: number, params?: unknown) => ['expenses', id, params ?? {}] as const,
  expense: (tripId: number, expenseId: number) => ['expense', tripId, expenseId] as const,
  balances: (id: number) => ['balances', id] as const,
  memberBalance: (tripId: number, memberId: number) => ['memberBalance', tripId, memberId] as const,
  settlements: (tripId: number, params?: unknown) => ['settlements', tripId, params ?? {}] as const,
  budgets: (id: number) => ['budgets', id] as const,
  personal: (id: number, params?: unknown) => ['personal', id, params ?? {}] as const,
  fund: (id: number) => ['fund', id] as const,
  deposits: (id: number, params?: unknown) => ['deposits', id, params ?? {}] as const,
  receipts: (id: number, params?: unknown) => ['receipts', id, params ?? {}] as const,
  ocrScans: (id: number) => ['ocrScans', id] as const,
  notifications: (params?: unknown) => ['notifications', params ?? {}] as const,
  activity: (id: number, params?: unknown) => ['activity', id, params ?? {}] as const,
  reports: (id: number) => ['reports', id] as const,
};

export function useMembers() {
  const {tripId} = useTrip();
  return useQuery({
    queryKey: qk.members(tripId ?? 0),
    queryFn: () => TripApi.members(tripId as number),
    enabled: !!tripId,
  });
}

export function useCategories(includeArchived = false) {
  const {tripId} = useTrip();
  return useQuery({
    queryKey: qk.categories(tripId ?? 0, includeArchived),
    queryFn: () => CategoryApi.list(tripId as number, includeArchived),
    enabled: !!tripId,
  });
}

export function useCurrentMember() {
  const {user} = useAuth();
  const {trip} = useTrip();
  const {data: members} = useMembers();
  return (
    members?.find(member => member.user_id === user?.id) ??
    members?.find(member => member.id === trip?.my_member_id) ??
    null
  );
}

export function useDashboard() {
  const {tripId} = useTrip();
  return useQuery({
    queryKey: qk.dashboard(tripId ?? 0),
    queryFn: () => TripApi.dashboard(tripId as number),
    enabled: !!tripId,
  });
}

export function useExpenses(params: Record<string, string | number | undefined> = {}) {
  const {tripId} = useTrip();
  return useQuery({
    queryKey: qk.expenses(tripId ?? 0, params),
    queryFn: () => ExpenseApi.list(tripId as number, params),
    enabled: !!tripId,
  });
}

export function useInfiniteExpenses(params: Record<string, string | number | undefined> = {}) {
  const {tripId} = useTrip();
  return useInfiniteQuery({
    queryKey: ['expensesInfinite', tripId ?? 0, params],
    queryFn: ({pageParam}) =>
      ExpenseApi.list(tripId as number, {...params, page: pageParam as number, per_page: 30}),
    initialPageParam: 1,
    getNextPageParam: last => {
      const meta = last.meta;
      if (!meta) {
        return undefined;
      }
      return meta.current_page < meta.last_page ? meta.current_page + 1 : undefined;
    },
    enabled: !!tripId,
  });
}

export function useExpense(expenseId?: number) {
  const {tripId} = useTrip();
  return useQuery({
    queryKey: qk.expense(tripId ?? 0, expenseId ?? 0),
    queryFn: () => ExpenseApi.show(tripId as number, expenseId as number),
    enabled: !!tripId && !!expenseId,
  });
}

export function useBalances() {
  const {tripId} = useTrip();
  return useQuery({
    queryKey: qk.balances(tripId ?? 0),
    queryFn: () => BalanceApi.list(tripId as number),
    enabled: !!tripId,
  });
}

export function useMemberBalance(memberId?: number) {
  const {tripId} = useTrip();
  return useQuery({
    queryKey: qk.memberBalance(tripId ?? 0, memberId ?? 0),
    queryFn: () => BalanceApi.member(tripId as number, memberId as number),
    enabled: !!tripId && !!memberId,
  });
}

export function useSettlements(params: Record<string, string | number | boolean> = {}) {
  const {tripId} = useTrip();
  return useQuery({
    queryKey: qk.settlements(tripId ?? 0, params),
    queryFn: () => SettlementApi.list(tripId as number, params),
    enabled: !!tripId,
  });
}

export function useBudgets() {
  const {tripId} = useTrip();
  return useQuery({
    queryKey: qk.budgets(tripId ?? 0),
    queryFn: () => BudgetApi.list(tripId as number),
    enabled: !!tripId,
  });
}

export function usePersonalExpenses(params: Record<string, string | number> = {}) {
  const {tripId} = useTrip();
  return useQuery({
    queryKey: qk.personal(tripId ?? 0, params),
    queryFn: () => PersonalExpenseApi.list(tripId as number, params),
    enabled: !!tripId,
  });
}

export function useFund() {
  const {tripId} = useTrip();
  return useQuery({
    queryKey: qk.fund(tripId ?? 0),
    queryFn: () => FundApi.show(tripId as number),
    enabled: !!tripId,
  });
}

export function useDeposits(params: Record<string, string> = {}) {
  const {tripId} = useTrip();
  return useQuery({
    queryKey: qk.deposits(tripId ?? 0, params),
    queryFn: () => DepositApi.list(tripId as number, params.status),
    enabled: !!tripId,
  });
}

export function useReceipts(params: Record<string, string | number> = {}) {
  const {tripId} = useTrip();
  return useQuery({
    queryKey: qk.receipts(tripId ?? 0, params),
    queryFn: () => ReceiptApi.list(tripId as number, params),
    enabled: !!tripId,
  });
}

export function useOcrScans() {
  const {tripId} = useTrip();
  return useQuery({
    queryKey: qk.ocrScans(tripId ?? 0),
    queryFn: () => OcrApi.scans(tripId as number),
    enabled: !!tripId,
  });
}

export function useNotifications(params: {unread?: boolean} = {}) {
  const {user} = useAuth();
  return useQuery({
    queryKey: qk.notifications(params),
    queryFn: () => NotificationApi.list(params),
    enabled: !!user,
    refetchInterval: 60000,
  });
}

export function useUnreadCount() {
  const {user} = useAuth();
  return useQuery({
    queryKey: ['unreadCount', user?.id],
    queryFn: () => NotificationApi.unreadCount(),
    enabled: !!user,
    refetchInterval: 60000,
  });
}

export function useActivity(params: Record<string, string | number> = {}) {
  const {tripId} = useTrip();
  return useQuery({
    queryKey: qk.activity(tripId ?? 0, params),
    queryFn: () => ActivityApi.list(tripId as number, Number(params.per_page ?? 50)),
    enabled: !!tripId,
  });
}

export function useReportSummary() {
  const {tripId} = useTrip();
  return useQuery({
    queryKey: qk.reports(tripId ?? 0),
    queryFn: () => ReportApi.summary(tripId as number),
    enabled: !!tripId,
  });
}

export function useReportCategories() {
  const {tripId} = useTrip();
  return useQuery({
    queryKey: ['reportCategories', tripId],
    queryFn: () => ReportApi.categories(tripId as number),
    enabled: !!tripId,
  });
}

export function useReportDaily() {
  const {tripId} = useTrip();
  return useQuery({
    queryKey: ['reportDaily', tripId],
    queryFn: () => ReportApi.daily(tripId as number),
    enabled: !!tripId,
  });
}

export function useReportMembers() {
  const {tripId} = useTrip();
  return useQuery({
    queryKey: ['reportMembers', tripId],
    queryFn: () => ReportApi.members(tripId as number),
    enabled: !!tripId,
  });
}

export function useExpenseMutations() {
  const {tripId} = useTrip();
  const queryClient = useQueryClient();
  const invalidate = (expenseId?: number) => {
    queryClient.invalidateQueries({queryKey: ['expenses']});
    queryClient.invalidateQueries({queryKey: ['dashboard']});
    queryClient.invalidateQueries({queryKey: ['balances']});
    queryClient.invalidateQueries({queryKey: ['budgets']});
    queryClient.invalidateQueries({queryKey: ['reports']});
    queryClient.invalidateQueries({queryKey: ['fund']});
    queryClient.invalidateQueries({queryKey: ['activity']});
    queryClient.invalidateQueries({queryKey: ['syncStatus']});
    if (expenseId) {
      queryClient.invalidateQueries({queryKey: ['expense', tripId, expenseId]});
    }
  };

  const remove = useMutation({
    mutationFn: (expenseId: number) => ExpenseApi.destroy(tripId as number, expenseId),
    onSuccess: (_data, expenseId) => invalidate(expenseId),
  });
  const restore = useMutation({
    mutationFn: (expenseId: number) => ExpenseApi.restore(tripId as number, expenseId),
    onSuccess: () => invalidate(),
  });
  const duplicate = useMutation({
    mutationFn: (expenseId: number) => ExpenseApi.duplicate(tripId as number, expenseId),
    onSuccess: () => invalidate(),
  });

  return {remove, restore, duplicate, invalidate};
}

export function useInvalidateTrip() {
  const queryClient = useQueryClient();
  const {tripId} = useTrip();
  return () => {
    queryClient.invalidateQueries({queryKey: ['trip', tripId]});
    queryClient.invalidateQueries({queryKey: ['trips']});
    queryClient.invalidateQueries({queryKey: ['members', tripId]});
    queryClient.invalidateQueries({queryKey: ['dashboard', tripId]});
  };
}

export function useRefreshAll() {
  const queryClient = useQueryClient();
  return async () => {
    await queryClient.invalidateQueries();
  };
}
