import NetInfo from '@react-native-community/netinfo';
import { useQueryClient } from '@tanstack/react-query';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';
import * as RNFS from 'react-native-fs';

import { api } from '../api/endpoints';
import { isApiError } from '../api/client';
import type { SettlementInput } from '../api/endpoints';
import type { ExpensePayload, LocalFile } from '../api/types';
import { errorMessage } from '../lib/format';
import { newIdempotencyKey, newUuid } from '../lib/uuid';
import { readJson, writeJson } from '../storage/cache';
import { STORAGE_KEYS } from '../storage/keys';
import { useAuth } from './AuthProvider';
import { useToast } from './ToastProvider';

interface QueueBase {
  id: string;
  tripId: number;
  createdAt: string;
  attempts: number;
  lastError: string | null;
  idempotencyKey: string;
}

export interface QueuedExpense extends QueueBase {
  kind: 'expense';
  payload: ExpensePayload;
  files: LocalFile[];
}

export interface QueuedSettlement extends QueueBase {
  kind: 'settlement';
  payload: SettlementInput;
  screenshot?: LocalFile | null;
}

export interface QueuedReceipt extends QueueBase {
  kind: 'receipt';
  file: LocalFile;
  expenseId?: number;
}

export type QueuedItem = QueuedExpense | QueuedSettlement | QueuedReceipt;

interface OfflineQueueContextValue {
  isOnline: boolean;
  hydrated: boolean;
  flushing: boolean;
  pendingCount: number;
  pendingItems: QueuedItem[];
  enqueueExpense: (
    tripId: number,
    payload: ExpensePayload,
    files?: LocalFile[],
  ) => Promise<string>;
  enqueueSettlement: (
    tripId: number,
    payload: SettlementInput,
    screenshot?: LocalFile | null,
  ) => Promise<string>;
  enqueueReceipt: (
    tripId: number,
    file: LocalFile,
    expenseId?: number,
  ) => Promise<string>;
  flush: () => Promise<void>;
  discard: (itemId: string) => Promise<void>;
}

const OfflineQueueContext = createContext<OfflineQueueContextValue | null>(
  null,
);

function queuedFileUris(item: QueuedItem): string[] {
  if (item.kind === 'expense') {
    return item.files.map(file => file.uri);
  }
  if (item.kind === 'settlement') {
    return item.screenshot ? [item.screenshot.uri] : [];
  }
  return [item.file.uri];
}

async function removeQueuedFiles(item: QueuedItem): Promise<void> {
  await Promise.allSettled(
    queuedFileUris(item).map(async uri => {
      if (await RNFS.exists(uri)) {
        await RNFS.unlink(uri);
      }
    }),
  );
}

async function persistQueuedFile(
  userId: number,
  file: LocalFile,
): Promise<LocalFile> {
  if (/^https?:/.test(file.uri)) {
    return file;
  }

  const directory = `${RNFS.DocumentDirectoryPath}/goasplit/queue/${userId}`;
  await RNFS.mkdir(directory);

  const safeName = file.name.replace(/[^\w.-]+/g, '_') || 'attachment';
  const target = `${directory}/${newUuid()}-${safeName}`;
  await RNFS.copyFile(file.uri, target);

  return { ...file, uri: target };
}

async function processQueuedItem(item: QueuedItem): Promise<void> {
  if (item.kind === 'expense') {
    const receiptIds: number[] = [];
    for (const file of item.files) {
      const receipt = await api.receipts.upload(item.tripId, file);
      receiptIds.push(receipt.id);
    }
    await api.expenses.create(
      item.tripId,
      {
        ...item.payload,
        receipt_ids: [...(item.payload.receipt_ids ?? []), ...receiptIds],
      },
      { idempotencyKey: item.idempotencyKey },
    );
    return;
  }

  if (item.kind === 'settlement') {
    await api.settlements.create(
      item.tripId,
      item.payload,
      item.screenshot ?? undefined,
      item.idempotencyKey,
    );
    return;
  }

  await api.receipts.upload(item.tripId, item.file, item.expenseId);
}

export function OfflineQueueProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const userId = user?.id ?? null;

  const [queue, setQueue] = useState<QueuedItem[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [flushing, setFlushing] = useState(false);

  const queueRef = useRef<QueuedItem[]>([]);
  const onlineRef = useRef(true);
  const flushingRef = useRef(false);

  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  useEffect(() => {
    const update = (state: {
      isConnected: boolean | null;
      isInternetReachable: boolean | null;
    }) => {
      const next =
        state.isConnected === true && state.isInternetReachable !== false;
      onlineRef.current = next;
      setIsOnline(next);
    };

    const unsubscribe = NetInfo.addEventListener(update);
    NetInfo.fetch()
      .then(update)
      .catch(() => undefined);

    return unsubscribe;
  }, []);

  useEffect(() => {
    let cancelled = false;

    setHydrated(false);
    setQueue([]);

    if (userId === null) {
      setHydrated(true);
      return;
    }

    readJson<QueuedItem[]>(STORAGE_KEYS.offlineQueue(userId))
      .then(items => {
        if (!cancelled) {
          setQueue(Array.isArray(items) ? items : []);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setHydrated(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    if (!hydrated || userId === null) {
      return;
    }
    writeJson(STORAGE_KEYS.offlineQueue(userId), queue).catch(() => undefined);
  }, [queue, hydrated, userId]);

  const flush = useCallback(async () => {
    if (!userId || flushingRef.current || !onlineRef.current) {
      return;
    }

    const items = queueRef.current;
    if (items.length === 0) {
      return;
    }

    flushingRef.current = true;
    setFlushing(true);

    let synced = 0;

    try {
      for (const item of items) {
        if (!onlineRef.current) {
          break;
        }

        try {
          await processQueuedItem(item);
          synced += 1;
          setQueue(current => current.filter(entry => entry.id !== item.id));
          await removeQueuedFiles(item);
        } catch (error) {
          setQueue(current =>
            current.map(entry =>
              entry.id === item.id
                ? {
                    ...entry,
                    attempts: entry.attempts + 1,
                    lastError: errorMessage(error),
                  }
                : entry,
            ),
          );
          if (isApiError(error) && error.status === 401) {
            break;
          }
          break;
        }
      }
    } finally {
      flushingRef.current = false;
      setFlushing(false);

      if (synced > 0) {
        await queryClient.invalidateQueries();
        toast.show(
          `${synced} pending ${synced === 1 ? 'item' : 'items'} synced`,
          'success',
        );
      }
    }
  }, [queryClient, toast, userId]);

  useEffect(() => {
    if (!hydrated || !isOnline || queue.length === 0) {
      return;
    }

    const timeout = setTimeout(() => {
      flush().catch(() => undefined);
    }, 400);

    return () => clearTimeout(timeout);
  }, [queue.length, hydrated, isOnline, flush]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active' && onlineRef.current) {
        flush().catch(() => undefined);
      }
    });

    return () => subscription.remove();
  }, [flush]);

  const enqueueExpense = useCallback(
    async (
      tripId: number,
      payload: ExpensePayload,
      files: LocalFile[] = [],
    ): Promise<string> => {
      if (userId === null) {
        throw new Error('Sign in to save expenses offline.');
      }

      const storedFiles = await Promise.all(
        files.map(file => persistQueuedFile(userId, file)),
      );

      const id = newUuid();
      const item: QueuedExpense = {
        id,
        kind: 'expense',
        tripId,
        payload: {
          ...payload,
          client_uuid: payload.client_uuid ?? id,
        },
        files: storedFiles,
        idempotencyKey: newIdempotencyKey(),
        createdAt: new Date().toISOString(),
        attempts: 0,
        lastError: null,
      };

      setQueue(current => [...current, item]);
      return item.id;
    },
    [userId],
  );

  const enqueueSettlement = useCallback(
    async (
      tripId: number,
      payload: SettlementInput,
      screenshot?: LocalFile | null,
    ): Promise<string> => {
      if (userId === null) {
        throw new Error('Sign in to save payments offline.');
      }

      const storedScreenshot = screenshot
        ? await persistQueuedFile(userId, screenshot)
        : null;

      const item: QueuedSettlement = {
        id: newUuid(),
        kind: 'settlement',
        tripId,
        payload,
        screenshot: storedScreenshot,
        idempotencyKey: newIdempotencyKey(),
        createdAt: new Date().toISOString(),
        attempts: 0,
        lastError: null,
      };

      setQueue(current => [...current, item]);
      return item.id;
    },
    [userId],
  );

  const enqueueReceipt = useCallback(
    async (
      tripId: number,
      file: LocalFile,
      expenseId?: number,
    ): Promise<string> => {
      if (userId === null) {
        throw new Error('Sign in to save receipts offline.');
      }

      const storedFile = await persistQueuedFile(userId, file);

      const item: QueuedReceipt = {
        id: newUuid(),
        kind: 'receipt',
        tripId,
        file: storedFile,
        expenseId,
        idempotencyKey: newIdempotencyKey(),
        createdAt: new Date().toISOString(),
        attempts: 0,
        lastError: null,
      };

      setQueue(current => [...current, item]);
      return item.id;
    },
    [userId],
  );

  const discard = useCallback(async (itemId: string) => {
    const item = queueRef.current.find(entry => entry.id === itemId);
    if (!item) {
      return;
    }
    setQueue(current => current.filter(entry => entry.id !== itemId));
    await removeQueuedFiles(item);
  }, []);

  const value = useMemo<OfflineQueueContextValue>(
    () => ({
      isOnline,
      hydrated,
      flushing,
      pendingCount: queue.length,
      pendingItems: queue,
      enqueueExpense,
      enqueueSettlement,
      enqueueReceipt,
      flush,
      discard,
    }),
    [
      isOnline,
      hydrated,
      flushing,
      queue,
      enqueueExpense,
      enqueueSettlement,
      enqueueReceipt,
      flush,
      discard,
    ],
  );

  return (
    <OfflineQueueContext.Provider value={value}>
      {children}
    </OfflineQueueContext.Provider>
  );
}

export function useOfflineQueue(): OfflineQueueContextValue {
  const context = useContext(OfflineQueueContext);
  if (!context) {
    throw new Error('useOfflineQueue must be used within OfflineQueueProvider');
  }
  return context;
}
