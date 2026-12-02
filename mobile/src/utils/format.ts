export const PAYMENT_METHODS = [
  {value: 'cash', label: 'Cash'},
  {value: 'upi', label: 'UPI'},
  {value: 'debit_card', label: 'Debit card'},
  {value: 'credit_card', label: 'Credit card'},
  {value: 'bank_transfer', label: 'Bank transfer'},
  {value: 'other', label: 'Other'},
];

export function paymentMethodLabel(value?: string | null): string {
  return PAYMENT_METHODS.find(row => row.value === value)?.label ?? 'Other';
}

export const SPLIT_METHODS = [
  {value: 'equal', label: 'Equally', description: 'Split the same amount between everyone'},
  {value: 'exact', label: 'Exact amounts', description: 'Enter what each person owes'},
  {value: 'percentage', label: 'Percentages', description: 'Assign a percentage to each person'},
  {value: 'shares', label: 'Shares', description: 'Weight shares like 2:2:1'},
  {value: 'itemized', label: 'Itemised receipt', description: 'Assign each receipt line to members'},
  {value: 'adjustment', label: 'Adjustments', description: 'Add or reduce individual amounts'},
  {value: 'individual', label: 'Individual', description: 'Assign the whole expense to one person'},
] as const;

export function splitMethodLabel(value?: string | null): string {
  return SPLIT_METHODS.find(row => row.value === value)?.label ?? 'Equally';
}

export const ROLE_LABELS: Record<string, string> = {
  owner: 'Owner',
  admin: 'Admin',
  member: 'Member',
};

export function roleLabel(value?: string | null): string {
  return value ? ROLE_LABELS[value] ?? value : 'Member';
}

export const STATUS_LABELS: Record<string, string> = {
  upcoming: 'Upcoming',
  active: 'Active',
  completed: 'Completed',
  archived: 'Archived',
  draft: 'Draft',
  recorded: 'Recorded',
  voided: 'Voided',
  pending: 'Pending',
  confirmed: 'Confirmed',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
  reversed: 'Reversed',
  held: 'Held',
  partially_returned: 'Partly returned',
  returned: 'Returned',
  forfeited: 'Forfeited',
  partially_forfeited: 'Partly forfeited',
};

export function statusLabel(value?: string | null): string {
  return value ? STATUS_LABELS[value] ?? value.replace(/_/g, ' ') : '';
}

export function generateUuid(): string {
  const cryptoApi = (globalThis as unknown as {crypto?: {randomUUID?: () => string}}).crypto;
  if (typeof cryptoApi?.randomUUID === 'function') {
    return cryptoApi.randomUUID();
  }
  const template = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx';
  return template.replace(/[xy]/g, char => {
    const random = (Math.random() * 16) | 0;
    const value = char === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

export function initials(name?: string | null): string {
  if (!name) {
    return '?';
  }
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function avatarColor(seed: string | number): string {
  const colors = ['#0F766E', '#F97316', '#6366F1', '#EC4899', '#0EA5E9', '#8B5CF6', '#059669', '#D97706'];
  const index = typeof seed === 'number' ? seed % colors.length : seed.split('').reduce((sum, c) => sum + c.charCodeAt(0), 0) % colors.length;
  return colors[index];
}

export function upiUri(params: {
  pa: string;
  pn: string;
  amountMinor: number;
  currency: string;
  note: string;
}): string {
  const amount = (params.amountMinor / 100).toFixed(2);
  const query = new URLSearchParams({
    pa: params.pa,
    pn: params.pn,
    am: amount,
    cu: params.currency.toUpperCase(),
    tn: params.note,
  });
  return `upi://pay?${query.toString()}`;
}

export function whatsappShareUri(text: string): string {
  return `whatsapp://send?text=${encodeURIComponent(text)}`;
}

export function csvShareText(tripName: string, summary: {total: string; members: number; status: string}): string {
  return `${tripName} — GoaSplit summary\nTotal spending: ${summary.total}\nMembers: ${summary.members}\n${summary.status}`;
}
