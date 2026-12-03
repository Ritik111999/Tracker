import { computeClientSplit } from '../src/lib/splitCalculator';
import { buildUpiPaymentUri, isValidUpiId } from '../src/lib/upi';

describe('splitCalculator', () => {
  test('splits ₹100 (10000 paise) equally among 3 members deterministically', () => {
    const result = computeClientSplit('equal', 10000, [
      { member_id: 1 },
      { member_id: 2 },
      { member_id: 3 },
    ]);

    expect(result.valid).toBe(true);
    expect(result.allocations).toEqual({
      1: 3334,
      2: 3333,
      3: 3333,
    });
    expect(result.allocatedTotal).toBe(10000);
  });

  test('validates exact splits match total', () => {
    const bad = computeClientSplit('exact', 200000, [
      { member_id: 1, amount_minor: 80000 },
      { member_id: 2, amount_minor: 60000 },
    ]);
    expect(bad.valid).toBe(false);
    expect(bad.remainingMinor).toBe(60000);

    const good = computeClientSplit('exact', 200000, [
      { member_id: 1, amount_minor: 80000 },
      { member_id: 2, amount_minor: 60000 },
      { member_id: 3, amount_minor: 40000 },
      { member_id: 4, amount_minor: 20000 },
    ]);
    expect(good.valid).toBe(true);
    expect(good.remainingMinor).toBe(0);
  });

  test('computes percentage splits and rejects non-100% totals', () => {
    const invalid = computeClientSplit('percentage', 100000, [
      { member_id: 1, percentage: 60 },
      { member_id: 2, percentage: 30 },
    ]);
    expect(invalid.valid).toBe(false);

    const valid = computeClientSplit('percentage', 100000, [
      { member_id: 1, percentage: 40 },
      { member_id: 2, percentage: 30 },
      { member_id: 3, percentage: 20 },
      { member_id: 4, percentage: 10 },
    ]);
    expect(valid.valid).toBe(true);
    expect(valid.allocations).toEqual({
      1: 40000,
      2: 30000,
      3: 20000,
      4: 10000,
    });
  });

  test('computes shares split', () => {
    const result = computeClientSplit('shares', 150000, [
      { member_id: 1, shares: 2 },
      { member_id: 2, shares: 2 },
      { member_id: 3, shares: 1 },
    ]);
    expect(result.valid).toBe(true);
    expect(result.allocations).toEqual({
      1: 60000,
      2: 60000,
      3: 30000,
    });
  });

  test('computes adjustment split', () => {
    const result = computeClientSplit('adjustment', 100000, [
      { member_id: 1, adjustment_minor: 20000 },
      { member_id: 2, adjustment_minor: 0 },
    ]);
    expect(result.valid).toBe(true);
    expect(result.allocations).toEqual({
      1: 60000,
      2: 40000,
    });
  });

  test('computes individual split', () => {
    const result = computeClientSplit('individual', 50000, [{ member_id: 7 }]);
    expect(result.valid).toBe(true);
    expect(result.allocations).toEqual({ 7: 50000 });
  });

  test('computes itemized split with proportional tax', () => {
    const result = computeClientSplit(
      'itemized',
      110000,
      [{ member_id: 1 }, { member_id: 2 }],
      {
        items: [
          {
            name: 'Pizza',
            quantity: 1,
            unit_price_minor: 60000,
            members: [{ member_id: 1 }, { member_id: 2 }],
            split_method: 'equal',
          },
          {
            name: 'Cocktail',
            quantity: 1,
            unit_price_minor: 40000,
            members: [{ member_id: 1 }],
            split_method: 'individual',
          },
        ],
        additionalCharges: [
          { type: 'cgst', amount_minor: 10000, distribution: 'proportional' },
        ],
      },
    );
    expect(result.valid).toBe(true);
    // Member 1 consumed 30000 + 40000 = 70000; Member 2 consumed 30000
    // 10000 tax split 70/30 -> 7000 and 3000
    expect(result.allocations).toEqual({
      1: 77000,
      2: 33000,
    });
  });
});

describe('upi helpers', () => {
  test('validates UPI IDs', () => {
    expect(isValidUpiId('ritik@okhdfcbank')).toBe(true);
    expect(isValidUpiId('invalid')).toBe(false);
    expect(isValidUpiId('')).toBe(false);
  });

  test('builds encoded UPI payment URI', () => {
    const uri = buildUpiPaymentUri({
      upiId: 'recipient@upi',
      recipientName: 'Aarav Sharma',
      amountMinor: 50000,
      currency: 'INR',
      note: 'GoaSplit settlement',
    });
    expect(uri).toBe(
      'upi://pay?pa=recipient%40upi&pn=Aarav%20Sharma&am=500.00&cu=INR&tn=GoaSplit%20settlement',
    );
  });
});
