const MINOR_UNITS: Record<string, number> = {
  BIF: 0,
  CLP: 0,
  DJF: 0,
  GNF: 0,
  ISK: 0,
  JPY: 0,
  KMF: 0,
  KRW: 0,
  PYG: 0,
  RWF: 0,
  UGX: 0,
  UYI: 0,
  VND: 0,
  VUV: 0,
  XAF: 0,
  XOF: 0,
  XPF: 0,
  BHD: 3,
  IQD: 3,
  JOD: 3,
  KWD: 3,
  LYD: 3,
  OMR: 3,
  TND: 3,
  CLF: 4,
};

const SYMBOLS: Record<string, string> = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
  JPY: '¥',
  AED: 'AED ',
  SGD: 'S$',
  AUD: 'A$',
  CAD: 'C$',
};

export const SUPPORTED_CURRENCIES = [
  'INR',
  'USD',
  'EUR',
  'GBP',
  'AED',
  'SGD',
  'THB',
  'JPY',
  'AUD',
  'CAD',
  'LKR',
  'IDR',
  'MYR',
  'NZD',
  'CHF',
  'ZAR',
  'HKD',
  'PHP',
  'VND',
  'KRW',
] as const;

export const MAX_EXPENSE_MINOR = 100_000_000_000_000;
export const RATE_SCALE = 1_000_000_000;

export function normalizeCurrency(currency: string): string {
  return currency.trim().toUpperCase();
}

export function isSupportedCurrency(currency: string): boolean {
  return (SUPPORTED_CURRENCIES as readonly string[]).includes(
    normalizeCurrency(currency),
  );
}

export function minorUnits(currency = 'INR'): number {
  return MINOR_UNITS[normalizeCurrency(currency)] ?? 2;
}

export function currencySymbol(currency = 'INR'): string {
  const code = normalizeCurrency(currency);

  return SYMBOLS[code] ?? `${code} `;
}

export function parseAmountToMinor(
  input: string,
  currency = 'INR',
): number | null {
  const clean = input.replace(/[,\s]/g, '');

  if (!/^-?\d+(\.\d+)?$/.test(clean)) {
    return null;
  }

  const negative = clean.startsWith('-');
  const unsigned = negative ? clean.slice(1) : clean;
  const [whole, fraction = ''] = unsigned.split('.');
  const scale = minorUnits(currency);
  const paddedFraction = `${fraction}${'0'.repeat(scale + 1)}`.slice(
    0,
    scale + 1,
  );
  const fractionDigits = paddedFraction.slice(0, scale);
  let minor = BigInt(`${whole}${fractionDigits}`);

  if (Number(paddedFraction[scale]) >= 5) {
    minor += BigInt(1);
  }

  const value = Number(minor);

  if (!Number.isFinite(value)) {
    return null;
  }

  return negative ? -value : value;
}

export function minorToDecimal(minor: number, currency = 'INR'): string {
  const safeMinor = Math.round(Number(minor) || 0);
  const scale = minorUnits(currency);
  const negative = safeMinor < 0;
  const digits = String(Math.abs(safeMinor));

  if (scale === 0) {
    return `${negative ? '-' : ''}${digits}`;
  }

  const padded = digits.padStart(scale + 1, '0');
  const whole = padded.slice(0, -scale);
  const fraction = padded.slice(-scale);

  return `${negative ? '-' : ''}${whole}.${fraction}`;
}

export function formatMinor(minor: number, currency = 'INR'): string {
  const safeMinor = Math.round(Number(minor) || 0);
  const code = normalizeCurrency(currency);
  const scale = minorUnits(code);
  const negative = safeMinor < 0;
  const digits = String(Math.abs(safeMinor));

  let integer = digits;
  let fraction = '';

  if (scale > 0) {
    const padded = digits.padStart(scale + 1, '0');
    integer = padded.slice(0, -scale);
    fraction = padded.slice(-scale);
  }

  let grouped: string;

  if (code === 'INR') {
    const lastThree = integer.slice(-3);
    const rest = integer.slice(0, -3);
    const groupedRest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');

    grouped = `${groupedRest ? `${groupedRest},` : ''}${lastThree}`;
  } else {
    grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  const symbol = currencySymbol(code);

  return `${negative ? '-' : ''}${symbol}${grouped}${
    fraction ? `.${fraction}` : ''
  }`;
}

export function formatMinorCompact(minor: number, currency = 'INR'): string {
  const symbol = currencySymbol(currency);
  const scale = minorUnits(currency);
  const absolute = Math.abs(minor);
  const base = 10 ** scale;

  if (absolute >= base * 10_000_000) {
    return `${symbol}${(minor / (base * 10_000_000)).toFixed(1)}Cr`;
  }

  if (absolute >= base * 100_000) {
    return `${symbol}${(minor / (base * 100_000)).toFixed(1)}L`;
  }

  if (absolute >= base * 1_000) {
    return `${symbol}${(minor / (base * 1_000)).toFixed(1)}k`;
  }

  return formatMinor(minor, currency);
}

export function rateToScaled(rate: string | number): number | null {
  const clean = String(rate).trim();

  if (!/^\d+(\.\d+)?$/.test(clean)) {
    return null;
  }

  const [whole, fraction = ''] = clean.split('.');
  const paddedFraction = `${fraction}${'0'.repeat(10)}`.slice(0, 10);
  const fractionDigits = paddedFraction.slice(0, 9);
  let scaled = BigInt(`${whole}${fractionDigits}`);

  if (Number(paddedFraction[9]) >= 5) {
    scaled += BigInt(1);
  }

  return Number(scaled);
}

export function rateFromScaled(scaled: number): string {
  const negative = scaled < 0;
  const digits = String(Math.abs(scaled)).padStart(10, '0');
  const whole = digits.slice(0, -9);
  const fraction = digits.slice(-9).replace(/0+$/, '');
  const value = fraction ? `${whole}.${fraction}` : whole;

  return `${negative ? '-' : ''}${value}`;
}

export function convertToBase(
  minor: number,
  fromCurrency: string,
  baseCurrency: string,
  rateScaled: number,
): number {
  if (minor < 0 || rateScaled <= 0) {
    return 0;
  }

  if (normalizeCurrency(fromCurrency) === normalizeCurrency(baseCurrency)) {
    return minor;
  }

  const fromScale = minorUnits(fromCurrency);
  const baseScale = minorUnits(baseCurrency);
  const numerator =
    BigInt(minor) *
    BigInt(rateScaled) *
    BigInt(10) ** BigInt(baseScale);
  const denominator =
    BigInt(RATE_SCALE) * BigInt(10) ** BigInt(fromScale);
  const converted = (numerator + denominator / BigInt(2)) / denominator;

  return Number(converted);
}
