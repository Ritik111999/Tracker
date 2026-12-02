import React, {createContext, useCallback, useContext, useEffect, useMemo, useState} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {TripApi} from '../api';
import {Trip} from '../api/types';
import {useAuth} from './AuthContext';

const CURRENT_TRIP_KEY = 'goasplit.currentTripId';

interface TripContextValue {
  trip: Trip | null;
  tripId: number | null;
  loadingTrip: boolean;
  isAdmin: boolean;
  isOwner: boolean;
  selectTrip: (trip: Trip) => Promise<void>;
  replaceTrip: (trip: Trip) => Promise<void>;
  refreshTrip: () => Promise<void>;
  clearTrip: () => Promise<void>;
}

const TripContext = createContext<TripContextValue | null>(null);

export function TripProvider({children}: {children: React.ReactNode}) {
  const {user} = useAuth();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [loadingTrip, setLoadingTrip] = useState(false);

  useEffect(() => {
    if (!user) {
      setTrip(null);
      return;
    }
    (async () => {
      setLoadingTrip(true);
      try {
        const saved = await AsyncStorage.getItem(CURRENT_TRIP_KEY);
        if (saved) {
          const found = await TripApi.show(Number(saved));
          setTrip(found);
        }
      } catch {
        await AsyncStorage.removeItem(CURRENT_TRIP_KEY);
      } finally {
        setLoadingTrip(false);
      }
    })();
  }, [user]);

  const selectTrip = useCallback(async (next: Trip) => {
    setTrip(next);
    await AsyncStorage.setItem(CURRENT_TRIP_KEY, String(next.id));
  }, []);

  const replaceTrip = useCallback(async (next: Trip) => {
    setTrip(current => (current?.id === next.id ? next : current));
    if (next.id) {
      await AsyncStorage.setItem(CURRENT_TRIP_KEY, String(next.id));
    }
  }, []);

  const refreshTrip = useCallback(async () => {
    if (!trip) {
      return;
    }
    const fresh = await TripApi.show(trip.id);
    setTrip(fresh);
  }, [trip]);

  const clearTrip = useCallback(async () => {
    setTrip(null);
    await AsyncStorage.removeItem(CURRENT_TRIP_KEY);
  }, []);

  const value = useMemo(
    () => ({
      trip,
      tripId: trip?.id ?? null,
      loadingTrip,
      isAdmin: trip?.my_role === 'owner' || trip?.my_role === 'admin',
      isOwner: trip?.my_role === 'owner',
      selectTrip,
      replaceTrip,
      refreshTrip,
      clearTrip,
    }),
    [trip, loadingTrip, selectTrip, replaceTrip, refreshTrip, clearTrip],
  );

  return <TripContext.Provider value={value}>{children}</TripContext.Provider>;
}

export function useTrip(): TripContextValue {
  const context = useContext(TripContext);
  if (!context) {
    throw new Error('useTrip must be used inside TripProvider');
  }
  return context;
}
