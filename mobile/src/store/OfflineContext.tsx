import React, {createContext, useCallback, useContext, useEffect, useMemo, useState} from 'react';
import NetInfo from '@react-native-community/netinfo';
import {onlineManager, useQueryClient} from '@tanstack/react-query';
import {syncPendingExpenses, readPendingExpenses} from '../offline/queue';
import {useTrip} from './TripContext';
import {useToast} from './ToastContext';

interface OfflineContextValue {
  online: boolean;
  syncing: boolean;
  pendingCount: number;
  refreshPending: () => Promise<void>;
  syncNow: () => Promise<void>;
}

const OfflineContext = createContext<OfflineContextValue | null>(null);

export function OfflineProvider({children}: {children: React.ReactNode}) {
  const {tripId} = useTrip();
  const queryClient = useQueryClient();
  const {showToast} = useToast();
  const [online, setOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);

  const refreshPending = useCallback(async () => {
    if (!tripId) {
      setPendingCount(0);
      return;
    }
    const rows = await readPendingExpenses(tripId);
    setPendingCount(rows.length);
  }, [tripId]);

  useEffect(() => {
    refreshPending();
  }, [refreshPending]);

  const syncNow = useCallback(async () => {
    if (!tripId || syncing) {
      return;
    }
    const rows = await readPendingExpenses(tripId);
    if (rows.length === 0) {
      return;
    }
    setSyncing(true);
    try {
      const result = await syncPendingExpenses(tripId);
      await refreshPending();
      if (result.synced > 0) {
        queryClient.invalidateQueries();
        showToast(`${result.synced} offline expense${result.synced > 1 ? 's' : ''} synced`);
      }
      if (result.failed > 0) {
        showToast(`${result.failed} expense${result.failed > 1 ? 's' : ''} still waiting to sync`, 'info');
      }
    } finally {
      setSyncing(false);
    }
  }, [tripId, syncing, refreshPending, queryClient, showToast]);

  useEffect(() => {
    onlineManager.setEventListener(setOnlineState => {
      return NetInfo.addEventListener(state => {
        const connected = state.isConnected !== false && state.isInternetReachable !== false;
        setOnlineState(connected);
        setOnline(connected);
        if (connected) {
          syncNow();
        }
      });
    });
    return () => {
      onlineManager.setEventListener(() => () => undefined);
    };
  }, [syncNow]);

  useEffect(() => {
    if (online) {
      syncNow();
    }
  }, [online, tripId, syncNow]);

  const value = useMemo(
    () => ({online, syncing, pendingCount, refreshPending, syncNow}),
    [online, syncing, pendingCount, refreshPending, syncNow],
  );

  return <OfflineContext.Provider value={value}>{children}</OfflineContext.Provider>;
}

export function useOffline(): OfflineContextValue {
  const context = useContext(OfflineContext);
  if (!context) {
    throw new Error('useOffline must be used inside OfflineProvider');
  }
  return context;
}
