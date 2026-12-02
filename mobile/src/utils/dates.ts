import {format, parseISO} from 'date-fns';

export function todayISO(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

export function nowTime(): string {
  return format(new Date(), 'HH:mm');
}

export function formatDate(value?: string | null, pattern = 'd MMM yyyy'): string {
  if (!value) {
    return '—';
  }
  try {
    return format(parseISO(value.length > 10 ? value : `${value}T00:00:00`), pattern);
  } catch {
    return value;
  }
}

export function formatDateTime(value?: string | null): string {
  return formatDate(value, 'd MMM yyyy, h:mm a');
}

export function formatDateRange(start?: string | null, end?: string | null): string {
  if (!start || !end) {
    return 'Dates not set';
  }
  const startDate = parseISO(start);
  const endDate = parseISO(end);
  const sameMonth = startDate.getMonth() === endDate.getMonth() && startDate.getFullYear() === endDate.getFullYear();
  if (sameMonth) {
    return `${format(startDate, 'd')} – ${format(endDate, 'd MMM yyyy')}`;
  }
  return `${format(startDate, 'd MMM')} – ${format(endDate, 'd MMM yyyy')}`;
}

export function daysBetween(start: string, end: string): number {
  const from = parseISO(start).getTime();
  const to = parseISO(end).getTime();
  return Math.max(1, Math.round((to - from) / 86400000) + 1);
}

export function daysUntil(date: string): number {
  const target = parseISO(date);
  target.setHours(23, 59, 59, 999);
  return Math.ceil((target.getTime() - Date.now()) / 86400000);
}

export function relativeTime(value?: string | null): string {
  if (!value) {
    return '';
  }
  const diff = Date.now() - new Date(value).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) {
    return 'just now';
  }
  if (minutes < 60) {
    return `${minutes}m ago`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours}h ago`;
  }
  const days = Math.floor(hours / 24);
  if (days < 7) {
    return `${days}d ago`;
  }
  return formatDate(value);
}

export function toISODate(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

export function fromISODate(value: string): Date {
  const parsed = parseISO(value);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

export function tripDay(start: string, end: string): {day: number; total: number; status: string} {
  const startDate = parseISO(start);
  const endDate = parseISO(end);
  const total = Math.max(1, Math.round((endDate.getTime() - startDate.getTime()) / 86400000) + 1);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  startDate.setHours(0, 0, 0, 0);
  if (today < startDate) {
    return {day: 0, total, status: 'upcoming'};
  }
  if (today > endDate) {
    return {day: total, total, status: 'completed'};
  }
  const day = Math.round((today.getTime() - startDate.getTime()) / 86400000) + 1;
  return {day, total, status: 'active'};
}

export function countdownLabel(start: string, end: string): string {
  const info = tripDay(start, end);
  if (info.status === 'upcoming') {
    const days = daysUntil(start);
    return days === 0 ? 'Starts today' : `${days} day${days === 1 ? '' : 's'} to go`;
  }
  if (info.status === 'completed') {
    return 'Trip completed';
  }
  const remaining = info.total - info.day;
  return remaining === 0 ? 'Last day' : `Day ${info.day} of ${info.total} · ${remaining} left`;
}

export function timeAgo(value?: string | null): string {
  return relativeTime(value);
}
