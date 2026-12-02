import AsyncStorage from '@react-native-async-storage/async-storage';
import {ExpenseApi} from '../api';
import {Expense, ExpensePayload} from '../api/types';
import {generateUuid} from '../utils/format';

const PREFIX = 'goasplit.pending.';

export interface PendingExpense {
  id: string;
  tripId: number;
  payload: ExpensePayload;
  createdAt: string;
  lastError?: string;
}

function queueKey(tripId: number): string {
  return `${PREFIX}${tripId}`;
}

export async function readPendingExpenses(tripId: number): Promise<PendingExpense[]> {
  const raw = await AsyncStorage.getItem(queueKey(tripId));
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PendingExpense[]) : [];
  } catch {
    return [];
  }
}

async function writePendingExpenses(tripId: number, rows: PendingExpense[]): Promise<void> {
  await AsyncStorage.setItem(queueKey(tripId), JSON.stringify(rows));
}

export async function enqueueExpense(
  tripId: number,
  payload: ExpensePayload,
): Promise<PendingExpense> {
  const rows = await readPendingExpenses(tripId);
  const id = payload.client_uuid ?? generateUuid();
  const entry: PendingExpense = {
    id,
    tripId,
    payload: {...payload, client_uuid: id},
    createdAt: new Date().toISOString(),
  };
  await writePendingExpenses(tripId, [entry, ...rows]);
  return entry;
}

export async function removePendingExpense(tripId: number, id: string): Promise<void> {
  const rows = await readPendingExpenses(tripId);
  await writePendingExpenses(
    tripId,
    rows.filter(row => row.id !== id),
  );
}

export async function updatePendingError(
  tripId: number,
  id: string,
  message: string,
): Promise<void> {
  const rows = await readPendingExpenses(tripId);
  await writePendingExpenses(
    tripId,
    rows.map(row => (row.id === id ? {...row, lastError: message} : row)),
  );
}

export async function countPendingExpenses(tripIds: number[]): Promise<number> {
  let total = 0;
  for (const tripId of tripIds) {
    total += (await readPendingExpenses(tripId)).length;
  }
  return total;
}

export interface SyncResult {
  synced: number;
  failed: number;
  expenses: Expense[];
}

export async function syncPendingExpenses(tripId: number): Promise<SyncResult> {
  const rows = await readPendingExpenses(tripId);
  if (rows.length === 0) {
    return {synced: 0, failed: 0, expenses: []};
  }
  let synced = 0;
  let failed = 0;
  const expenses: Expense[] = [];

  for (const row of rows) {
    try {
      const expense = await ExpenseApi.create(tripId, row.payload);
      await removePendingExpense(tripId, row.id);
      synced += 1;
      expenses.push(expense);
    } catch (error) {
      failed += 1;
      const message = error instanceof Error ? error.message : 'Sync failed';
      await updatePendingError(tripId, row.id, message);
    }
  }

  return {synced, failed, expenses};
}
