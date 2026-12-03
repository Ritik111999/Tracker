import { useQuery } from '@tanstack/react-query';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { api } from '../api/endpoints';
import { queryKeys } from '../api/queryKeys';
import type { Trip } from '../api/types';
import { removeKey, readJson, writeJson } from '../storage/cache';
import { STORAGE_KEYS } from '../storage/keys';
import { useAuth } from './AuthProvider';

interface TripContextValue {
  trips: Trip[];
  activeTrip: Trip | null;
  activeTripId: number | null;
  isLoading: boolean;
  isRefreshing: boolean;
  selectTrip: (tripId: number) => Promise<void>;
  refresh: () => Promise<Trip[]>;
}

const TripContext = createContext<TripContextValue | null>(null);

export function TripProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [activeTripId, setActiveTripId] = useState<number | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const tripsQuery = useQuery({
    queryKey: queryKeys.trips.all,
    queryFn: () =>
      api.trips
        .list({ status: 'all', per_page: 50 })
        .then(page => page.data),
    enabled: userId !== null,
  });

  useEffect(() => {
    let mounted = true;
    setHydrated(false);
    setActiveTripId(null);

    if (userId === null) {
      setHydrated(true);
      return () => {
        mounted = false;
      };
    }

    readJson<number>(STORAGE_KEYS.activeTrip(userId))
      .then(stored => {
        if (mounted) {
          setActiveTripId(typeof stored === 'number' ? stored : null);
          setHydrated(true);
        }
      })
      .catch(() => {
        if (mounted) {
          setHydrated(true);
        }
      });

    return () => {
      mounted = false;
    };
  }, [userId]);

  useEffect(() => {
    if (!hydrated || userId === null || !tripsQuery.data) {
      return;
    }

    const available = tripsQuery.data;
    const currentExists =
      activeTripId !== null &&
      available.some(trip => trip.id === activeTripId);

    if (currentExists) {
      return;
    }

    const fallback =
      available.find(
        trip =>
          trip.effective_status !== 'archived' && !trip.is_read_only,
      ) ??
      available.find(trip => trip.effective_status !== 'archived') ??
      available[0] ??
      null;

    if (fallback) {
      setActiveTripId(fallback.id);
      writeJson(STORAGE_KEYS.activeTrip(userId), fallback.id).catch(
        () => undefined,
      );
    } else {
      setActiveTripId(null);
      removeKey(STORAGE_KEYS.activeTrip(userId)).catch(() => undefined);
    }
  }, [activeTripId, hydrated, tripsQuery.data, userId]);

  const selectTrip = useCallback(
    async (tripId: number) => {
      setActiveTripId(tripId);

      if (userId !== null) {
        await writeJson(STORAGE_KEYS.activeTrip(userId), tripId);
      }
    },
    [userId],
  );

  const refresh = useCallback(async () => {
    const result = await tripsQuery.refetch();

    return result.data ?? [];
  }, [tripsQuery]);

  const trips = useMemo(() => tripsQuery.data ?? [], [tripsQuery.data]);
  const activeTrip = useMemo(
    () => trips.find(trip => trip.id === activeTripId) ?? null,
    [activeTripId, trips],
  );

  const value = useMemo<TripContextValue>(
    () => ({
      trips,
      activeTrip,
      activeTripId,
      isLoading: userId !== null && (tripsQuery.isPending || !hydrated),
      isRefreshing: tripsQuery.isRefetching,
      selectTrip,
      refresh,
    }),
    [
      activeTrip,
      activeTripId,
      hydrated,
      refresh,
      selectTrip,
      trips,
      tripsQuery.isPending,
      tripsQuery.isRefetching,
      userId,
    ],
  );

  return <TripContext.Provider value={value}>{children}</TripContext.Provider>;
}

export function useTrips(): TripContextValue {
  const context = useContext(TripContext);

  if (!context) {
    throw new Error('useTrips must be used within a TripProvider');
  }

  return context;
}
