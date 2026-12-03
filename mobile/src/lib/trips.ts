import type { QueryClient } from '@tanstack/react-query';

import { api } from '../api/endpoints';
import { queryKeys } from '../api/queryKeys';

/**
 * Splits any unsplit equal expenses across active members if no debts exist yet,
 * then closes the trip so the View Share screen reflects everyone's share.
 */
export async function closeTripWithSplit(tripId: number) {
  const balanceRes = await api.balances.get(tripId);
  const activeCount = balanceRes.balances.members.filter(
    member => member.status === 'active',
  ).length;

  if (
    (balanceRes.balances.totals.unsplit_equal_expenses_count ?? 0) > 0 &&
    balanceRes.balances.suggestions.length === 0 &&
    activeCount >= 2
  ) {
    await api.balances.splitEqually(tripId, false);
  }

  return api.trips.close(tripId);
}

/**
 * Invalidates trip lifecycle, balance, dashboard, and report caches for a trip.
 */
export function invalidateTripSummaryQueries(
  queryClient: QueryClient,
  tripId: number,
) {
  queryClient.invalidateQueries({ queryKey: queryKeys.trips.all });
  queryClient.invalidateQueries({ queryKey: queryKeys.trips.detail(tripId) });
  queryClient.invalidateQueries({ queryKey: queryKeys.dashboard(tripId) });
  queryClient.invalidateQueries({ queryKey: queryKeys.balances(tripId) });
  queryClient.invalidateQueries({ queryKey: queryKeys.reports.all(tripId) });
}

