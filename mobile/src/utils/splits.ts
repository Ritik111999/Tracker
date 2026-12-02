export type SplitMethod =
  | 'equal'
  | 'exact'
  | 'percentage'
  | 'shares'
  | 'itemized'
  | 'adjustment'
  | 'individual';

export interface SplitParticipant {
  member_id: number;
  amount_minor?: number;
  percentage?: number;
  shares?: number;
  adjustment_minor?: number;
}

export interface SplitResult {
  member_id: number;
  amount_minor: number;
}

/**
 * Largest-remainder allocation in integer minor units, mirroring the backend.
 * Deterministic ordering: larger remainder first, then lower member id.
 */
export function allocateProportionally(
  total: number,
  weights: Record<number, number>,
): Record<number, number> {
  const ids = Object.keys(weights)
    .map(Number)
    .sort((a, b) => a - b);
  if (ids.length === 0) {
    return {};
  }
  const safeWeights: Record<number, number> = {};
  let sum = 0;
  for (const id of ids) {
    const weight = Math.max(0, Math.trunc(weights[id] ?? 0));
    safeWeights[id] = weight;
    sum += weight;
  }
  if (sum <= 0) {
    for (const id of ids) {
      safeWeights[id] = 1;
    }
    sum = ids.length;
  }
  const allocations: Record<number, number> = {};
  const remainders: Record<number, number> = {};
  let allocated = 0;
  for (const id of ids) {
    const product = total * safeWeights[id];
    const base = Math.floor(product / sum);
    allocations[id] = base;
    remainders[id] = product - base * sum;
    allocated += base;
  }
  let leftover = total - allocated;
  const ordered = ids.sort(
    (a, b) => remainders[b] - remainders[a] || a - b,
  );
  for (const id of ordered) {
    if (leftover <= 0) {
      break;
    }
    allocations[id] += 1;
    leftover -= 1;
  }
  return allocations;
}

function assertPositiveTotal(total: number) {
  if (!Number.isInteger(total) || total <= 0) {
    throw new Error('Enter an amount greater than zero.');
  }
}

export function computeSplits(
  method: SplitMethod,
  totalMinor: number,
  participants: SplitParticipant[],
): SplitResult[] {
  assertPositiveTotal(totalMinor);
  const unique = new Set<number>();
  for (const row of participants) {
    if (unique.has(row.member_id)) {
      throw new Error('A member cannot participate twice.');
    }
    unique.add(row.member_id);
  }
  if (participants.length === 0) {
    throw new Error('Select at least one participant.');
  }

  switch (method) {
    case 'equal': {
      const weights: Record<number, number> = {};
      participants.forEach(row => {
        weights[row.member_id] = 1;
      });
      const amounts = allocateProportionally(totalMinor, weights);
      return participants.map(row => ({
        member_id: row.member_id,
        amount_minor: amounts[row.member_id],
      }));
    }
    case 'exact': {
      let sum = 0;
      const result = participants.map(row => {
        const amount = Math.trunc(row.amount_minor ?? 0);
        if (amount < 0) {
          throw new Error('Amounts cannot be negative.');
        }
        sum += amount;
        return {member_id: row.member_id, amount_minor: amount};
      });
      if (sum !== totalMinor) {
        throw new Error(
          `Exact amounts total ${sum} but the expense is ${totalMinor} minor units.`,
        );
      }
      return result;
    }
    case 'percentage': {
      let units = 0;
      const weights: Record<number, number> = {};
      for (const row of participants) {
        const percentage = Number(row.percentage ?? 0);
        if (!Number.isFinite(percentage) || percentage < 0 || percentage > 100) {
          throw new Error('Percentages must be between 0 and 100.');
        }
        const scaled = Math.round(percentage * 10000);
        weights[row.member_id] = scaled;
        units += scaled;
      }
      if (units !== 1000000) {
        throw new Error('Percentages must total exactly 100%.');
      }
      const amounts = allocateProportionally(totalMinor, weights);
      return participants.map(row => ({
        member_id: row.member_id,
        amount_minor: amounts[row.member_id],
      }));
    }
    case 'shares': {
      const weights: Record<number, number> = {};
      let sum = 0;
      for (const row of participants) {
        const shares = Math.trunc(row.shares ?? 0);
        if (shares < 0) {
          throw new Error('Shares cannot be negative.');
        }
        weights[row.member_id] = shares;
        sum += shares;
      }
      if (sum <= 0) {
        throw new Error('Enter at least one share.');
      }
      const amounts = allocateProportionally(totalMinor, weights);
      return participants.map(row => ({
        member_id: row.member_id,
        amount_minor: amounts[row.member_id],
      }));
    }
    case 'adjustment': {
      const adjustments: Record<number, number> = {};
      let adjustmentSum = 0;
      for (const row of participants) {
        const adjustment = Math.trunc(row.adjustment_minor ?? 0);
        adjustments[row.member_id] = adjustment;
        adjustmentSum += adjustment;
      }
      const remaining = totalMinor - adjustmentSum;
      if (remaining < 0) {
        throw new Error('Adjustments exceed the expense total.');
      }
      const weights: Record<number, number> = {};
      participants.forEach(row => {
        weights[row.member_id] = 1;
      });
      const equal = allocateProportionally(remaining, weights);
      return participants.map(row => {
        const amount = adjustments[row.member_id] + equal[row.member_id];
        if (amount < 0) {
          throw new Error('An adjustment makes a share negative.');
        }
        return {member_id: row.member_id, amount_minor: amount};
      });
    }
    case 'individual': {
      if (participants.length !== 1) {
        throw new Error('Individual split requires exactly one participant.');
      }
      return [{member_id: participants[0].member_id, amount_minor: totalMinor}];
    }
    case 'itemized':
      throw new Error('Use the itemised calculator for item splits.');
    default:
      throw new Error('Unsupported split method.');
  }
}

export interface DraftItem {
  id: string;
  name: string;
  quantity: string;
  unit_price_minor: number;
  discount_minor: number;
  member_ids: number[];
  split_method: 'equal' | 'exact' | 'percentage' | 'shares' | 'individual';
  amounts?: Record<number, number>;
  percentages?: Record<number, number>;
  shares?: Record<number, number>;
}

export interface DraftCharge {
  id: string;
  type: 'cgst' | 'sgst' | 'igst' | 'service_charge' | 'delivery_charge' | 'tip' | 'other';
  label: string;
  amount_minor: number;
  distribution: 'equal' | 'proportional' | 'custom';
  allocations?: Record<number, number>;
}

export interface ItemizedDraft {
  items: DraftItem[];
  charges: DraftCharge[];
  discount_minor: number;
  round_off_minor: number;
}

export function computeItemizedSplits(
  draft: ItemizedDraft,
  participants: SplitParticipant[],
): {
  splits: SplitResult[];
  itemsTotal: number;
  chargesTotal: number;
  expectedTotal: number;
  itemPayload: Array<Record<string, unknown>>;
  chargePayload: Array<Record<string, unknown>>;
} {
  const participantIds = participants.map(row => row.member_id);
  if (participantIds.length === 0) {
    throw new Error('Select at least one participant.');
  }
  const consumption: Record<number, number> = {};
  participantIds.forEach(id => {
    consumption[id] = 0;
  });

  const itemPayload: Array<Record<string, unknown>> = [];
  let itemsTotal = 0;

  for (const item of draft.items) {
    const quantity = Number(item.quantity || '1');
    if (!Number.isFinite(quantity) || quantity <= 0) {
      throw new Error(`Item "${item.name || 'Untitled'}" needs a positive quantity.`);
    }
    if (item.member_ids.length === 0) {
      throw new Error(`Assign at least one member to "${item.name || 'Untitled'}".`);
    }
    const gross = Math.round(quantity * item.unit_price_minor);
    const lineTotal = gross - item.discount_minor;
    if (lineTotal < 0) {
      throw new Error('An item discount exceeds its line total.');
    }
    itemsTotal += lineTotal;

    let allocation: Record<number, number>;
    if (item.split_method === 'individual') {
      if (item.member_ids.length !== 1) {
        throw new Error('An individual item must belong to exactly one member.');
      }
      allocation = {[item.member_ids[0]]: lineTotal};
    } else if (item.split_method === 'exact') {
      let sum = 0;
      allocation = {};
      for (const id of item.member_ids) {
        const amount = Math.trunc(item.amounts?.[id] ?? 0);
        allocation[id] = amount;
        sum += amount;
      }
      if (sum !== lineTotal) {
        throw new Error(`Exact item amounts for "${item.name}" must equal the line total.`);
      }
    } else if (item.split_method === 'percentage') {
      const weights: Record<number, number> = {};
      let units = 0;
      for (const id of item.member_ids) {
        const pct = Number(item.percentages?.[id] ?? 0);
        weights[id] = Math.round(pct * 10000);
        units += weights[id];
      }
      if (units !== 1000000) {
        throw new Error(`Item percentages for "${item.name}" must total 100%.`);
      }
      allocation = allocateProportionally(lineTotal, weights);
    } else if (item.split_method === 'shares') {
      const weights: Record<number, number> = {};
      let sum = 0;
      for (const id of item.member_ids) {
        const value = Math.trunc(item.shares?.[id] ?? 0);
        weights[id] = value;
        sum += value;
      }
      if (sum <= 0) {
        throw new Error(`Enter shares for "${item.name}".`);
      }
      allocation = allocateProportionally(lineTotal, weights);
    } else {
      const weights: Record<number, number> = {};
      item.member_ids.forEach(id => {
        weights[id] = 1;
      });
      allocation = allocateProportionally(lineTotal, weights);
    }

    for (const id of item.member_ids) {
      consumption[id] += allocation[id] ?? 0;
    }
    itemPayload.push({
      name: item.name.trim() || 'Item',
      quantity,
      unit_price_minor: item.unit_price_minor,
      discount_minor: item.discount_minor,
      line_total_minor: lineTotal,
      split_method: item.split_method,
      members: item.member_ids.map(id => ({member_id: id})),
    });
  }

  let chargesTotal = 0;
  const chargePayload: Array<Record<string, unknown>> = [];
  for (const charge of draft.charges) {
    if (charge.amount_minor <= 0) {
      continue;
    }
    chargesTotal += charge.amount_minor;
    const payload: Record<string, unknown> = {
      type: charge.type,
      label: charge.label,
      amount_minor: charge.amount_minor,
      distribution: charge.distribution,
    };
    if (charge.distribution === 'custom') {
      payload.allocations = Object.entries(charge.allocations ?? {}).map(([id, amount]) => ({
        member_id: Number(id),
        amount_minor: amount,
      }));
    }
    chargePayload.push(payload);
  }

  const expectedTotal = itemsTotal + chargesTotal - draft.discount_minor + draft.round_off_minor;
  const totals = {...consumption};

  for (const charge of chargePayload) {
    const amount = Number(charge.amount_minor);
    const distribution = charge.distribution as string;
    let allocation: Record<number, number>;
    if (distribution === 'proportional') {
      allocation = allocateProportionally(amount, consumption);
    } else if (distribution === 'custom') {
      allocation = {};
      for (const row of (charge.allocations as Array<{member_id: number; amount_minor: number}>) ?? []) {
        allocation[row.member_id] = row.amount_minor;
      }
      const sum = Object.values(allocation).reduce((a, b) => a + b, 0);
      if (sum !== amount) {
        throw new Error('Custom charge allocations must equal the charge amount.');
      }
    } else {
      const weights: Record<number, number> = {};
      participantIds.forEach(id => {
        weights[id] = 1;
      });
      allocation = allocateProportionally(amount, weights);
    }
    for (const id of participantIds) {
      totals[id] += allocation[id] ?? 0;
    }
  }

  if (draft.discount_minor > 0) {
    const weights: Record<number, number> = {};
    itemsTotal > 0 ? participantIds.forEach(id => (weights[id] = consumption[id])) : participantIds.forEach(id => (weights[id] = 1));
    const allocation = allocateProportionally(draft.discount_minor, weights);
    for (const id of participantIds) {
      totals[id] -= allocation[id] ?? 0;
    }
  }

  if (draft.round_off_minor !== 0) {
    const weights: Record<number, number> = {};
    participantIds.forEach(id => {
      weights[id] = 1;
    });
    const allocation = allocateProportionally(Math.abs(draft.round_off_minor), weights);
    for (const id of participantIds) {
      totals[id] += draft.round_off_minor > 0 ? allocation[id] ?? 0 : -(allocation[id] ?? 0);
    }
  }

  for (const id of participantIds) {
    if (totals[id] < 0) {
      throw new Error('Charges or discounts make a member share negative.');
    }
  }

  return {
    splits: participantIds.map(id => ({member_id: id, amount_minor: totals[id]})),
    itemsTotal,
    chargesTotal,
    expectedTotal,
    itemPayload,
    chargePayload,
  };
}

export function splitMethodLabel(method: SplitMethod): string {
  const labels: Record<SplitMethod, string> = {
    equal: 'Equally',
    exact: 'Exact amounts',
    percentage: 'Percentages',
    shares: 'Shares',
    itemized: 'Itemised receipt',
    adjustment: 'Adjustments',
    individual: 'Individual',
  };
  return labels[method];
}
