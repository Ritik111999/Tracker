import {
  addDays,
  differenceInCalendarDays,
  format,
  formatDistanceToNowStrict,
  isValid,
  parse,
  parseISO,
  startOfDay,
} from 'date-fns';

export const ISO_DATE = 'yyyy-MM-dd';

export function toIsoDate(value: Date): string {
  return format(value, ISO_DATE);
}

export function todayIso(): string {
  return toIsoDate(new Date());
}

export function parseIsoDate(value?: string | null): Date | null {
  if (!value) {
    return null;
  }

  const parsed = value.length === 10 ? parse(value, ISO_DATE, new Date()) : parseISO(value);

  return isValid(parsed) ? parsed : null;
}

export function formatDisplayDate(
  value?: string | Date | null,
  pattern = 'd MMM yyyy',
): string {
  if (!value) {
    return '';
  }

  const date = typeof value === 'string' ? parseIsoDate(value) : value;

  return date && isValid(date) ? format(date, pattern) : '';
}

export function formatShortDate(value?: string | Date | null): string {
  return formatDisplayDate(value, 'd MMM');
}

export function formatDateTime(value?: string | null): string {
  return formatDisplayDate(value, 'd MMM yyyy, h:mm a');
}

export function formatTime(value?: string | null): string {
  if (!value) {
    return '';
  }

  if (/^\d{2}:\d{2}(:\d{2})?$/.test(value)) {
    const [hours, minutes] = value.split(':').map(Number);
    const date = new Date();
    date.setHours(hours, minutes, 0, 0);

    return format(date, 'h:mm a');
  }

  return formatDisplayDate(value, 'h:mm a');
}

export function formatDateRange(start: string, end: string): string {
  const startDate = parseIsoDate(start);
  const endDate = parseIsoDate(end);

  if (!startDate || !endDate) {
    return '';
  }

  if (
    startDate.getFullYear() === endDate.getFullYear() &&
    startDate.getMonth() === endDate.getMonth()
  ) {
    return `${format(startDate, 'd')}–${format(endDate, 'd MMM yyyy')}`;
  }

  if (startDate.getFullYear() === endDate.getFullYear()) {
    return `${format(startDate, 'd MMM')} – ${format(endDate, 'd MMM yyyy')}`;
  }

  return `${format(startDate, 'd MMM yyyy')} – ${format(endDate, 'd MMM yyyy')}`;
}

export function daysInclusive(start: string, end: string): number {
  const startDate = parseIsoDate(start);
  const endDate = parseIsoDate(end);

  if (!startDate || !endDate) {
    return 0;
  }

  return Math.max(1, differenceInCalendarDays(endDate, startDate) + 1);
}

export function tripDayNumber(
  start: string,
  end: string,
  today = new Date(),
): number {
  const startDate = parseIsoDate(start);
  const endDate = parseIsoDate(end);

  if (!startDate || !endDate) {
    return 0;
  }

  const first = startOfDay(startDate);
  const last = startOfDay(endDate);
  const current = startOfDay(today);

  if (current < first || current > last) {
    return 0;
  }

  return differenceInCalendarDays(current, first) + 1;
}

export function relativeTime(value?: string | null): string {
  if (!value) {
    return '';
  }

  const date = parseIsoDate(value);

  return date ? formatDistanceToNowStrict(date, { addSuffix: true }) : '';
}

export function addDaysIso(value: string, days: number): string {
  const date = parseIsoDate(value);

  return date ? toIsoDate(addDays(date, days)) : value;
}

export function formatMonthLabel(month: string): string {
  const date = parseIsoDate(`${month}-01`);

  return date ? format(date, 'MMM yyyy') : month;
}

export function formatDayLabel(value: string): string {
  return formatDisplayDate(value, 'EEE, d MMM');
}

export function isFutureDate(value: string): boolean {
  const date = parseIsoDate(value);

  return date ? date > startOfDay(new Date()) : false;
}
