export const STORAGE_KEYS = {
  themeMode: 'goasplit.themeMode',
  cachedUser: 'goasplit.cachedUser',
  queryCache: 'goasplit.queryCache',
  activeTrip: (userId: number) => `goasplit.activeTrip.${userId}`,
  offlineQueue: (userId: number) => `goasplit.offlineQueue.${userId}`,
  expenseDraft: (userId: number, tripId: number) =>
    `goasplit.expenseDraft.${userId}.${tripId}`,
  onboardingSeen: (userId: number) => `goasplit.onboardingSeen.${userId}`,
} as const;

export const KEYCHAIN_SERVICE = 'com.goasplit.mobile.auth';
