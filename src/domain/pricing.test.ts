import { describe, expect, test } from 'vitest';
import {
  calculateProductPricing,
  calculatePurchaseAllocation,
  calculateRaffleSummary,
  calculateSuggestedPrice,
  calculateWeightedAverageCost,
  formatBrl,
  formatGs,
  normalizeProductName,
  parseDecimalInput,
  parseIntegerInput,
  roundGuarani,
} from './pricing';
import type { AppSettings } from '../types/domain';

const baseSettings: AppSettings = {
  profitPercent: 40,
  pricingMode: 'markup',
  roundingStep: 5000,
};

describe('normalizeProductName', () => {
  test('trims, collapses spaces and lowercases name', () => {
    expect(normalizeProductName('  Cuia   Porongo  Premium  ')).toBe('cuia porongo premium');
  });
});

describe('roundGuarani', () => {
  test('rounds up to nearest 5.000 without floating-point bump on exact multiples', () => {
    expect(roundGuarani(110000.00000000001, 5000)).toBe(110000);
    expect(roundGuarani(110001, 5000)).toBe(115000);
    expect(roundGuarani(0, 5000)).toBe(0);
    expect(roundGuarani(-100, 5000)).toBe(0);
  });

  test('supports 1.000 and exact rounding steps', () => {
    expect(roundGuarani(47200, 1000)).toBe(48000);
    expect(roundGuarani(47200.6, 1)).toBe(47201);
  });
});

describe('calculateSuggestedPrice & calculateProductPricing', () => {
  test('calculates markup over cost with rounding and floating-point precision guard', () => {
    // 100.000 * 1.1 = 110.00000000000001 in IEEE-754 float -> MUST stay 110.000
    expect(
      calculateSuggestedPrice(100000, {
        profitPercent: 10,
        pricingMode: 'markup',
        roundingStep: 5000,
      })
    ).toBe(110000);

    const breakdown = calculateProductPricing(47000, baseSettings);
    // 47000 * 1.4 = 65800 -> rounded to 5000 = 70000
    expect(breakdown.suggestedPricePyg).toBe(70000);
    expect(breakdown.unitProfitPyg).toBe(23000);
    expect(breakdown.realMarkupPercent).toBeGreaterThan(40);
  });

  test('calculates margin on selling price and rejects >= 100%', () => {
    // Cost 60.000 with 40% margin => 60000 / 0.6 = 100.000
    expect(
      calculateSuggestedPrice(60000, {
        profitPercent: 40,
        pricingMode: 'margin',
        roundingStep: 5000,
      })
    ).toBe(100000);

    expect(() =>
      calculateSuggestedPrice(60000, {
        profitPercent: 100,
        pricingMode: 'margin',
        roundingStep: 5000,
      })
    ).toThrow(/menor que 100%/i);
  });

  test('returns zero for non-positive cost', () => {
    expect(calculateSuggestedPrice(0, baseSettings)).toBe(0);
    expect(calculateSuggestedPrice(-5000, baseSettings)).toBe(0);
  });
});

describe('calculatePurchaseAllocation', () => {
  test('allocates freight proportionally by item share of merchandise value and converts to Gs.', () => {
    const result = calculatePurchaseAllocation(
      [
        { id: '1', productName: 'Cuia Porongo', quantity: 2, unitPriceBrl: 50 }, // 100 BRL (25%)
        { id: '2', productName: 'Térmica Inox', quantity: 1, unitPriceBrl: 300 }, // 300 BRL (75%)
      ],
      40, // R$ 40 freight
      1400, // 1 BRL = 1400 Gs.
      baseSettings
    );

    expect(result.merchandiseTotalBrl).toBe(400);
    expect(result.totalBrl).toBe(440);
    expect(result.totalCostPyg).toBe(616000);

    // Item 1: 25% of R$40 = R$10 freight => (100 + 10)/2 = R$55/un * 1400 = Gs. 77.000
    expect(result.items[0].sharePercent).toBe(25);
    expect(result.items[0].allocatedFreightBrl).toBe(10);
    expect(result.items[0].realUnitCostPyg).toBe(77000);
    // 77000 * 1.4 = 107800 -> ceil 5000 = 110000
    expect(result.items[0].suggestedPricePyg).toBe(110000);
    expect(result.items[0].unitProfitPyg).toBe(33000);

    // Item 2: 75% of R$40 = R$30 freight => (300 + 30)/1 = R$330/un * 1400 = Gs. 462.000
    expect(result.items[1].sharePercent).toBe(75);
    expect(result.items[1].allocatedFreightBrl).toBe(30);
    expect(result.items[1].realUnitCostPyg).toBe(462000);
  });

  test('falls back to quantity ratio when merchandise total is 0', () => {
    const result = calculatePurchaseAllocation(
      [
        { id: '1', productName: 'Brinde A', quantity: 1, unitPriceBrl: 0 },
        { id: '2', productName: 'Brinde B', quantity: 3, unitPriceBrl: 0 },
      ],
      20,
      1400,
      baseSettings
    );

    expect(result.items[0].sharePercent).toBe(25);
    expect(result.items[0].allocatedFreightBrl).toBe(5);
    expect(result.items[1].allocatedFreightBrl).toBe(15);
  });
});

describe('calculateWeightedAverageCost', () => {
  test('uses new cost when current stock is zero and blends when stock exists', () => {
    expect(calculateWeightedAverageCost(0, 50000, 5, 80000)).toBe(80000);
    // (4 * 50000 + 6 * 100000) / 10 = 80000
    expect(calculateWeightedAverageCost(4, 50000, 6, 100000)).toBe(80000);
  });
});

describe('calculateRaffleSummary', () => {
  test('calculates direct revenue and numbers x price revenue against summed cost and retail reference', () => {
    const items = [
      { quantity: 1, unitCostPyg: 70000, unitReferencePricePyg: 110000 },
      { quantity: 2, unitCostPyg: 15000, unitReferencePricePyg: 25000 },
    ];

    const byNumbers = calculateRaffleSummary({
      items,
      inputMode: 'numbers',
      directRevenuePyg: 0,
      numbersQty: 50,
      numberPricePyg: 5000,
    });

    expect(byNumbers.totalCostPyg).toBe(100000);
    expect(byNumbers.referenceRetailPyg).toBe(160000);
    expect(byNumbers.totalRevenuePyg).toBe(250000);
    expect(byNumbers.realProfitPyg).toBe(150000);
    expect(byNumbers.deltaVsRetailPyg).toBe(90000);

    const directLoss = calculateRaffleSummary({
      items,
      inputMode: 'direct',
      directRevenuePyg: 80000,
      numbersQty: 0,
      numberPricePyg: 0,
    });

    expect(directLoss.totalRevenuePyg).toBe(80000);
    expect(directLoss.realProfitPyg).toBe(-20000);
  });
});

describe('currency formatters & input parsers', () => {
  test('formats Gs. and BRL cleanly including negative values', () => {
    expect(formatGs(125000)).toBe('Gs. 125.000');
    expect(formatGs(-10000)).toBe('-Gs. 10.000');
    expect(formatBrl(1234.5)).toMatch(/R\$\s*1\.234,50/);
  });

  test('parses pt-BR and dot decimals and integer inputs', () => {
    expect(parseDecimalInput('1.234,56')).toBe(1234.56);
    expect(parseDecimalInput('1420.50')).toBe(1420.5);
    expect(parseDecimalInput('')).toBe(0);
    expect(parseIntegerInput('Gs. 150.000')).toBe(150000);
    expect(parseIntegerInput('')).toBe(0);
  });
});
