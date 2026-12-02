import type {
  AdditionalCharge,
  ItemPayload,
  ParticipantPayload,
  SplitMethod,
} from '../api/types';

export interface SplitComputationResult {
  valid: boolean;
  error: string | null;
  allocations: Record<number, number>;
  allocatedTotal: number;
  remainingMinor: number;
}

/**
 * Deterministic proportional integer allocator matching the Laravel SplitService:
 * largest remainder first, tie-broken by memberId ascending.
 */
export function allocateProportionally(
  totalMinor: number,
  weights: Record<number, number>,
): Record<number, number> {
  const keys = Object.keys(weights)
    .map(Number)
    .filter(id => Number.isFinite(id))
    .sort((a, b) => a - b);

  if (keys.length === 0) {
    return {};
  }

  const sanitized: Record<number, number> = {};
  let sumWeights = 0;

  for (const id of keys) {
    const weight = Math.max(0, Math.round(weights[id] ?? 0));
    sanitized[id] = weight;
    sumWeights += weight;
  }

  if (sumWeights <= 0) {
    for (const id of keys) {
      sanitized[id] = 1;
    }
    sumWeights = keys.length;
  }

  const totalBig = BigInt(Math.max(0, Math.round(totalMinor)));
  const sumBig = BigInt(sumWeights);
  const allocations: Record<number, number> = {};
  const remainders: Array<{ id: number; rem: bigint }> = [];
  let allocated = 0;

  for (const id of keys) {
    const product = totalBig * BigInt(sanitized[id]);
    const base = Number(product / sumBig);
    const rem = product % sumBig;
    allocations[id] = base;
    remainders.push({ id, rem });
    allocated += base;
  }

  let leftover = Math.max(0, Math.round(totalMinor)) - allocated;
  if (leftover > 0) {
    remainders.sort((a, b) => {
      if (b.rem > a.rem) {
        return 1;
      }
      if (b.rem < a.rem) {
        return -1;
      }
      return a.id - b.id;
    });

    for (const entry of remainders) {
      if (leftover === 0) {
        break;
      }
      allocations[entry.id] += 1;
      leftover -= 1;
    }
  }

  return allocations;
}

export function percentageToUnits(value: number | string | undefined): number {
  const numeric = Number(value ?? 0);
  if (!Number.isFinite(numeric) || numeric < 0) {
    return 0;
  }
  return Math.round(numeric * 10_000);
}

export function computeClientSplit(
  method: SplitMethod,
  totalMinor: number,
  participants: ParticipantPayload[],
  options?: {
    items?: ItemPayload[];
    additionalCharges?: AdditionalCharge[];
    discountMinor?: number;
    roundOffMinor?: number;
  },
): SplitComputationResult {
  if (!Number.isFinite(totalMinor) || totalMinor <= 0) {
    return {
      valid: false,
      error: 'Enter an amount greater than zero.',
      allocations: {},
      allocatedTotal: 0,
      remainingMinor: 0,
    };
  }

  if (participants.length === 0) {
    return {
      valid: false,
      error: 'Select at least one participant.',
      allocations: {},
      allocatedTotal: 0,
      remainingMinor: totalMinor,
    };
  }

  if (method === 'equal') {
    const weights: Record<number, number> = {};
    for (const p of participants) {
      weights[p.member_id] = 1;
    }
    const allocations = allocateProportionally(totalMinor, weights);
    return {
      valid: true,
      error: null,
      allocations,
      allocatedTotal: totalMinor,
      remainingMinor: 0,
    };
  }

  if (method === 'individual') {
    if (participants.length !== 1) {
      return {
        valid: false,
        error: 'Individual expense applies to exactly one member.',
        allocations: {},
        allocatedTotal: 0,
        remainingMinor: totalMinor,
      };
    }
    const allocations = { [participants[0].member_id]: totalMinor };
    return {
      valid: true,
      error: null,
      allocations,
      allocatedTotal: totalMinor,
      remainingMinor: 0,
    };
  }

  if (method === 'exact') {
    const allocations: Record<number, number> = {};
    let sum = 0;
    for (const p of participants) {
      const amount = Math.round(p.amount_minor ?? 0);
      if (amount < 0) {
        return {
          valid: false,
          error: 'Exact amounts cannot be negative.',
          allocations,
          allocatedTotal: sum,
          remainingMinor: totalMinor - sum,
        };
      }
      allocations[p.member_id] = amount;
      sum += amount;
    }
    const remaining = totalMinor - sum;
    return {
      valid: remaining === 0,
      error:
        remaining === 0
          ? null
          : remaining > 0
            ? 'Allocated total is less than the expense amount.'
            : 'Allocated total exceeds the expense amount.',
      allocations,
      allocatedTotal: sum,
      remainingMinor: remaining,
    };
  }

  if (method === 'percentage') {
    const weights: Record<number, number> = {};
    let unitsSum = 0;
    for (const p of participants) {
      const units = percentageToUnits(p.percentage);
      weights[p.member_id] = units;
      unitsSum += units;
    }
    if (unitsSum !== 1_000_000) {
      const pct = unitsSum / 10_000;
      const allocations = unitsSum > 0 ? allocateProportionally(totalMinor, weights) : {};
      return {
        valid: false,
        error: `Percentages currently total ${pct.toFixed(2)}% (must be 100%).`,
        allocations,
        allocatedTotal: unitsSum > 0 ? totalMinor : 0,
        remainingMinor: 0,
      };
    }
    const allocations = allocateProportionally(totalMinor, weights);
    return {
      valid: true,
      error: null,
      allocations,
      allocatedTotal: totalMinor,
      remainingMinor: 0,
    };
  }

  if (method === 'shares') {
    const weights: Record<number, number> = {};
    let shareSum = 0;
    for (const p of participants) {
      const shares = Math.max(0, Math.round(p.shares ?? 0));
      weights[p.member_id] = shares;
      shareSum += shares;
    }
    if (shareSum <= 0) {
      return {
        valid: false,
        error: 'Assign at least 1 share.',
        allocations: {},
        allocatedTotal: 0,
        remainingMinor: totalMinor,
      };
    }
    const allocations = allocateProportionally(totalMinor, weights);
    return {
      valid: true,
      error: null,
      allocations,
      allocatedTotal: totalMinor,
      remainingMinor: 0,
    };
  }

  if (method === 'adjustment') {
    const adjustments: Record<number, number> = {};
    let adjSum = 0;
    for (const p of participants) {
      const adj = Math.round(p.adjustment_minor ?? 0);
      adjustments[p.member_id] = adj;
      adjSum += adj;
    }
    const remaining = totalMinor - adjSum;
    if (remaining < 0) {
      return {
        valid: false,
        error: 'Adjustments exceed the total expense amount.',
        allocations: adjustments,
        allocatedTotal: adjSum,
        remainingMinor: remaining,
      };
    }
    const equalWeights: Record<number, number> = {};
    for (const p of participants) {
      equalWeights[p.member_id] = 1;
    }
    const equalParts = allocateProportionally(remaining, equalWeights);
    const allocations: Record<number, number> = {};
    for (const p of participants) {
      const val = (adjustments[p.member_id] ?? 0) + (equalParts[p.member_id] ?? 0);
      if (val < 0) {
        return {
          valid: false,
          error: 'An adjustment makes a participant share negative.',
          allocations: {},
          allocatedTotal: 0,
          remainingMinor: 0,
        };
      }
      allocations[p.member_id] = val;
    }
    return {
      valid: true,
      error: null,
      allocations,
      allocatedTotal: totalMinor,
      remainingMinor: 0,
    };
  }

  // itemized
  const items = options?.items ?? [];
  if (items.length === 0) {
    return {
      valid: false,
      error: 'Add at least one receipt item.',
      allocations: {},
      allocatedTotal: 0,
      remainingMinor: totalMinor,
    };
  }

  const consumption: Record<number, number> = {};
  for (const p of participants) {
    consumption[p.member_id] = 0;
  }

  let itemsTotal = 0;
  for (const item of items) {
    if (!item.name.trim()) {
      return {
        valid: false,
        error: 'Every item needs a name.',
        allocations: consumption,
        allocatedTotal: itemsTotal,
        remainingMinor: totalMinor - itemsTotal,
      };
    }
    const qty = Number(item.quantity ?? 1);
    if (!Number.isFinite(qty) || qty <= 0) {
      return {
        valid: false,
        error: `Item "${item.name}" quantity must be > 0.`,
        allocations: consumption,
        allocatedTotal: itemsTotal,
        remainingMinor: totalMinor - itemsTotal,
      };
    }
    const lineGross = Math.round(qty * item.unit_price_minor);
    const lineDiscount = Math.max(0, Math.round(item.discount_minor ?? 0));
    const lineTotal =
      item.line_total_minor !== undefined
        ? item.line_total_minor
        : Math.max(0, lineGross - lineDiscount);

    if (item.members.length === 0) {
      return {
        valid: false,
        error: `Assign "${item.name}" to at least one member.`,
        allocations: consumption,
        allocatedTotal: itemsTotal,
        remainingMinor: totalMinor - itemsTotal,
      };
    }

    const itemMethod = item.split_method ?? 'equal';
    let itemAlloc: Record<number, number> = {};
    if (itemMethod === 'exact') {
      let exactSum = 0;
      for (const m of item.members) {
        const amt = Math.round(m.amount_minor ?? 0);
        itemAlloc[m.member_id] = amt;
        exactSum += amt;
      }
      if (exactSum !== lineTotal) {
        return {
          valid: false,
          error: `Exact shares for "${item.name}" must match its line total.`,
          allocations: consumption,
          allocatedTotal: itemsTotal,
          remainingMinor: totalMinor - itemsTotal,
        };
      }
    } else if (itemMethod === 'individual') {
      itemAlloc = { [item.members[0].member_id]: lineTotal };
    } else if (itemMethod === 'percentage') {
      const weights: Record<number, number> = {};
      for (const m of item.members) {
        weights[m.member_id] = percentageToUnits(m.percentage);
      }
      itemAlloc = allocateProportionally(lineTotal, weights);
    } else if (itemMethod === 'shares') {
      const weights: Record<number, number> = {};
      for (const m of item.members) {
        weights[m.member_id] = Math.max(0, Math.round(m.shares ?? 1));
      }
      itemAlloc = allocateProportionally(lineTotal, weights);
    } else {
      const weights: Record<number, number> = {};
      for (const m of item.members) {
        weights[m.member_id] = 1;
      }
      itemAlloc = allocateProportionally(lineTotal, weights);
    }

    for (const [memberIdStr, amt] of Object.entries(itemAlloc)) {
      const id = Number(memberIdStr);
      consumption[id] = (consumption[id] ?? 0) + amt;
    }
    itemsTotal += lineTotal;
  }

  const discountMinor = Math.max(0, Math.round(options?.discountMinor ?? 0));
  const roundOffMinor = Math.round(options?.roundOffMinor ?? 0);
  const extras = options?.additionalCharges ?? [];

  let extraTotal = 0;
  for (const extra of extras) {
    const amount = Math.max(0, Math.round(extra.amount_minor));
    extraTotal += amount;
    if (amount === 0) {
      continue;
    }
    const dist = extra.distribution ?? 'proportional';
    if (dist === 'custom' && extra.allocations) {
      let customSum = 0;
      for (const [idStr, amt] of Object.entries(extra.allocations)) {
        const id = Number(idStr);
        consumption[id] = (consumption[id] ?? 0) + amt;
        customSum += amt;
      }
      if (customSum !== amount) {
        return {
          valid: false,
          error: `Custom allocation for ${extra.type} does not match its amount.`,
          allocations: consumption,
          allocatedTotal: itemsTotal,
          remainingMinor: totalMinor - itemsTotal,
        };
      }
    } else if (dist === 'equal') {
      const weights: Record<number, number> = {};
      for (const p of participants) {
        weights[p.member_id] = 1;
      }
      const alloc = allocateProportionally(amount, weights);
      for (const [idStr, amt] of Object.entries(alloc)) {
        consumption[Number(idStr)] = (consumption[Number(idStr)] ?? 0) + amt;
      }
    } else {
      const alloc = allocateProportionally(amount, consumption);
      for (const [idStr, amt] of Object.entries(alloc)) {
        consumption[Number(idStr)] = (consumption[Number(idStr)] ?? 0) + amt;
      }
    }
  }

  const computedTotal = itemsTotal + extraTotal - discountMinor + roundOffMinor;
  if (discountMinor > 0) {
    const discAlloc = allocateProportionally(discountMinor, consumption);
    for (const [idStr, amt] of Object.entries(discAlloc)) {
      const id = Number(idStr);
      consumption[id] = Math.max(0, (consumption[id] ?? 0) - amt);
    }
  }

  if (roundOffMinor !== 0) {
    const currentSum = Object.values(consumption).reduce((a, b) => a + b, 0);
    const targetSum = Math.max(0, currentSum + roundOffMinor);
    const diff = targetSum - currentSum;
    const keys = Object.keys(consumption)
      .map(Number)
      .sort((a, b) => a - b);
    if (keys.length > 0) {
      consumption[keys[0]] = Math.max(0, consumption[keys[0]] + diff);
    }
  }

  const finalSum = Object.values(consumption).reduce((a, b) => a + b, 0);
  const remaining = totalMinor - computedTotal;

  return {
    valid: remaining === 0 && finalSum === totalMinor,
    error:
      remaining === 0
        ? null
        : `Items + charges (${computedTotal}) must equal expense total (${totalMinor}).`,
    allocations: consumption,
    allocatedTotal: computedTotal,
    remainingMinor: remaining,
  };
}
