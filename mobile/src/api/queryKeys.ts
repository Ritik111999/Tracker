export const queryKeys = {
  me: ['auth', 'me'] as const,
  trips: {
    all: ['trips', 'all'] as const,
    list: (params?: object) => ['trips', 'list', params ?? {}] as const,
    detail: (tripId: number) => ['trips', tripId] as const,
  },
  dashboard: (tripId: number) => ['dashboard', tripId] as const,
  members: (tripId: number) => ['members', tripId] as const,
  invitations: (tripId: number) => ['invitations', tripId] as const,
  categories: (tripId: number) => ['categories', tripId] as const,
  expenses: (tripId: number, params?: object) =>
    ['expenses', tripId, params ?? {}] as const,
  expense: (tripId: number, expenseId: number) =>
    ['expense', tripId, expenseId] as const,
  expenseComments: (tripId: number, expenseId: number) =>
    ['expense', tripId, expenseId, 'comments'] as const,
  expenseActivity: (tripId: number, expenseId: number) =>
    ['expense', tripId, expenseId, 'activity'] as const,
  refunds: (tripId: number, expenseId: number) =>
    ['expense', tripId, expenseId, 'refunds'] as const,
  balances: (tripId: number) => ['balances', tripId] as const,
  memberBalance: (tripId: number, memberId: number) =>
    ['balances', tripId, 'member', memberId] as const,
  settlements: (tripId: number, params?: object) =>
    ['settlements', tripId, params ?? {}] as const,
  settlement: (tripId: number, settlementId: number) =>
    ['settlements', tripId, settlementId] as const,
  budgets: (tripId: number) => ['budgets', tripId] as const,
  personalExpenses: (tripId: number, params?: object) =>
    ['personalExpenses', tripId, params ?? {}] as const,
  personalExpense: (tripId: number, expenseId: number) =>
    ['personalExpenses', tripId, expenseId] as const,
  fund: (tripId: number) => ['fund', tripId] as const,
  fundTransactions: (tripId: number, params?: object) =>
    ['fund', tripId, 'transactions', params ?? {}] as const,
  deposits: (tripId: number, params?: object) =>
    ['deposits', tripId, params ?? {}] as const,
  deposit: (tripId: number, depositId: number) =>
    ['deposits', tripId, depositId] as const,
  reports: {
    all: (tripId: number) => ['reports', tripId] as const,
    summary: (tripId: number) => ['reports', tripId, 'summary'] as const,
    categories: (tripId: number) =>
      ['reports', tripId, 'categories'] as const,
    daily: (tripId: number) => ['reports', tripId, 'daily'] as const,
    monthly: (tripId: number) => ['reports', tripId, 'monthly'] as const,
    members: (tripId: number) => ['reports', tripId, 'members'] as const,
  },
  receipts: (tripId: number, params?: object) =>
    ['receipts', tripId, params ?? {}] as const,
  ocrStatus: ['ocr', 'status'] as const,
  ocrScans: (tripId: number) => ['ocr', tripId, 'scans'] as const,
  activity: (tripId: number, params?: object) =>
    ['activity', tripId, params ?? {}] as const,
  templates: (tripId: number) => ['templates', tripId] as const,
  recurringExpenses: (tripId: number) =>
    ['recurringExpenses', tripId] as const,
  savedSplitGroups: (tripId: number) =>
    ['savedSplitGroups', tripId] as const,
  notifications: (params?: object) =>
    ['notifications', params ?? {}] as const,
  unreadNotifications: ['notifications', 'unreadCount'] as const,
  exchangeRates: (params?: object) =>
    ['exchangeRates', params ?? {}] as const,
  journeys: (tripId: number) => ['tracking', tripId, 'journeys'] as const,
  tripLocations: (tripId: number) => ['tracking', tripId, 'locations'] as const,
  geofences: (tripId: number) => ['tracking', tripId, 'geofences'] as const,
  incomingLocationAlerts: ['tracking', 'incomingAlerts'] as const,
} as const;
