export const DEFAULT_CURRENCY = 'INR';

const CURRENCY_LOCALE: Record<string, string> = {
  INR: 'en-IN',
  USD: 'en-US',
  EUR: 'de-DE',
  GBP: 'en-GB',
  AED: 'en-AE',
  SGD: 'en-SG',
  THB: 'th-TH',
  JPY: 'ja-JP',
  AUD: 'en-AU',
  CAD: 'en-CA',
  LKR: 'en-LK',
  IDR: 'id-ID',
  MYR: 'en-MY',
  NZD: 'en-NZ',
  CHF: 'de-CH',
  ZAR: 'en-ZA',
  HKD: 'en-HK',
  PHP: 'en-PH',
  VND: 'vi-VN',
  KRW: 'ko-KR',
};

const ZERO_DECIMAL = new Set([
  'BIF', 'CLP', 'DJF', 'GNF', 'ISK', 'JPY', 'KMF', 'KRW', 'PYG', 'RWF',
  'UGX', 'UYI', 'VND', 'VUV', 'XAF', 'XOF', 'XPF',
]);

const THREE_DECIMAL = new Set(['BHD', 'IQD', 'JOD', 'KWD', 'LYD', 'OMR', 'TND']);

export function minorUnitDigits(currency: string): number {
  const code = currency.toUpperCase();
  if (ZERO_DECIMAL.has(code)) {
    return 0;
  }
  if (THREE_DECIMAL.has(code)) {
    return 3;
  }
  return 2;
}

export function toMinor(value: string | number, currency = DEFAULT_CURRENCY): number {
  const digits = minorUnitDigits(currency);
  const factor = 10 ** digits;
  const raw = typeof value === 'number'
    ? value
    : Number(String(value).replace(/[₹$€£,\s]/g, ''));
  if (!Number.isFinite(raw) || raw < 0) {
    return 0;
  }
  return Math.round(raw * factor);
}

export function fromMinor(minor: number, currency = DEFAULT_CURRENCY): string {
  const digits = minorUnitDigits(currency);
  return (minor / 10 ** digits).toFixed(digits);
}

export function formatMoney(
  minor: number | null | undefined,
  currency = DEFAULT_CURRENCY,
  options: {compact?: boolean; signed?: boolean; hideSymbol?: boolean} = {},
): string {
  const safe = Number.isFinite(Number(minor)) ? Number(minor) : 0;
  const digits = minorUnitDigits(currency);
  const locale = CURRENCY_LOCALE[currency.toUpperCase()] ?? 'en-IN';
  const fraction = options.compact && Math.abs(safe) >= 100000 ? 0 : digits;

  try {
    const formatted = new Intl.NumberFormat(locale, {
      style: options.hideSymbol ? 'decimal' : 'currency',
      currency: currency.toUpperCase(),
      minimumFractionDigits: fraction,
      maximumFractionDigits: fraction,
      notation: options.compact ? 'compact' : 'standard',
    }).format(safe / 10 ** digits);
    if (options.signed && safe > 0) {
      return `+${formatted}`;
    }
    return formatted.replace(/\u00a0/g, ' ');
  } catch (error) {
    const value = (safe / 10 ** digits).toFixed(digits);
    const grouped = groupIndian(value);
    const symbol = currency.toUpperCase() === 'INR' ? '₹' : `${currency.toUpperCase()} `;
    const prefix = options.signed && safe > 0 ? '+' : '';
    return `${prefix}${options.hideSymbol ? '' : symbol}${grouped}`;
  }
}

export function convertToBase(
  minor: number,
  fromCurrency: string,
  baseCurrency: string,
  rate: number,
): number {
  if (fromCurrency === baseCurrency) {
    return minor;
  }
  if (!Number.isFinite(rate) || rate <= 0) {
    return 0;
  }
  const fromScale = minorUnitDigits(fromCurrency);
  const baseScale = minorUnitDigits(baseCurrency);
  return Math.round(
    (minor * rate * Math.pow(10, baseScale)) /
      (1_000_000_000 * Math.pow(10, fromScale)),
  );
}

export function formatAmountInput(minor: number, currency = DEFAULT_CURRENCY): string {
  if (!minor) {
    return '';
  }
  return fromMinor(minor, currency);
}

export function groupIndian(value: string): string {
  const [whole, fraction] = value.split('.');
  const negative = whole.startsWith('-');
  const digits = negative ? whole.slice(1) : whole;
  const lastThree = digits.slice(-3);
  const rest = digits.slice(0, -3);
  const grouped = rest
    ? `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${lastThree}`
    : lastThree;
  return `${negative ? '-' : ''}${grouped}${fraction ? `.${fraction}` : ''}`;
}

export function formatSignedBalance(
  minor: number,
  currency = DEFAULT_CURRENCY,
): {label: string; tone: 'positive' | 'negative' | 'neutral'} {
  if (minor > 0) {
    return {label: `${formatMoney(minor, currency)} to receive`, tone: 'positive'};
  }
  if (minor < 0) {
    return {label: `${formatMoney(Math.abs(minor), currency)} to pay`, tone: 'negative'};
  }
  return {label: 'Settled up', tone: 'neutral'};
}

export function percentOf(value: number, total: number): number {
  if (!total || total <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(9999, (value / total) * 100));
}

export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.min(100, value));
}
