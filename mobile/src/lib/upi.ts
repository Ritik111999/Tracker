import { minorToDecimal } from './money';

const UPI_REGEX = /^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/;

export function isValidUpiId(value?: string | null): boolean {
  if (!value) {
    return false;
  }

  return UPI_REGEX.test(value.trim());
}

export interface UpiPaymentUriOptions {
  upiId: string;
  recipientName: string;
  amountMinor: number;
  currency?: string;
  note?: string;
}

/**
 * Build a standard NPCI UPI deep link URI (`upi://pay?...`) with properly
 * encoded query parameters.
 */
export function buildUpiPaymentUri({
  upiId,
  recipientName,
  amountMinor,
  currency = 'INR',
  note = 'GoaSplit settlement',
}: UpiPaymentUriOptions): string {
  const cleanId = upiId.trim();
  const cleanName = recipientName.trim() || 'GoaSplit Member';
  const amountDecimal =
    amountMinor > 0 ? minorToDecimal(amountMinor, currency) : '0.00';

  const query = [
    `pa=${encodeURIComponent(cleanId)}`,
    `pn=${encodeURIComponent(cleanName)}`,
    `am=${encodeURIComponent(amountDecimal)}`,
    `cu=${encodeURIComponent(currency.toUpperCase())}`,
    `tn=${encodeURIComponent(note.trim() || 'GoaSplit settlement')}`,
  ].join('&');

  return `upi://pay?${query}`;
}
