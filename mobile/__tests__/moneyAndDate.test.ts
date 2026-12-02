import { addDaysIso, formatDateRange } from '../src/lib/date';
import {
  convertToBase,
  formatMinor,
  parseAmountToMinor,
  rateFromScaled,
  rateToScaled,
} from '../src/lib/money';

describe('money helpers', () => {
  test('formats INR amounts with en-IN grouping', () => {
    expect(formatMinor(50000, 'INR')).toBe('₹500.00');
    expect(formatMinor(125050, 'INR')).toBe('₹1,250.50');
    expect(formatMinor(12500000, 'INR')).toBe('₹1,25,000.00');
  });

  test('parses decimal input into integer minor units accurately', () => {
    expect(parseAmountToMinor('1,250.50', 'INR')).toBe(125050);
    expect(parseAmountToMinor('100', 'JPY')).toBe(100);
    expect(parseAmountToMinor('invalid', 'INR')).toBeNull();
  });

  test('converts foreign currency to base using scaled exchange rate', () => {
    const rateScaled = rateToScaled('84.50');
    expect(rateScaled).not.toBeNull();
    expect(rateFromScaled(rateScaled!)).toBe('84.5');
    // $10.00 USD -> ₹845.00 INR
    expect(convertToBase(1000, 'USD', 'INR', rateScaled!)).toBe(84500);
  });
});

describe('date helpers', () => {
  test('adds days and formats date ranges', () => {
    expect(addDaysIso('2026-12-02', 3)).toBe('2026-12-05');
    expect(formatDateRange('2026-12-02', '2026-12-05')).toContain('Dec');
  });
});
