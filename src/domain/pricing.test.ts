import { describe, expect, test } from 'vitest';
import {
  calculateCashBalances,
  calculateImpliedRate,
  calculateProductPricing,
  calculatePurchaseAllocation,
  calculateRaffleSummary,
  calculateSuggestedPrice,
  calculateWeightedAverageCost,
  formatBrl,
  formatGs,
  formatRate,
  getCurrentMonthStartIso,
  getLocalTodayIso,
  getProductEffectiveProfitPercent,
  getProductPricingCost,
  isDateInRange,
  matchesProductSearch,
  normalizeProductName,
  parseDecimalInput,
  parseExchangeRateInput,
  parseIntegerInput,
  roundGuarani,
} from './pricing';
import type { AppSettings, CashMovement } from '../types/domain';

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

describe('date & rate helpers', () => {
  test('formats local dates and checks date ranges', () => {
    const sample = new Date(2026, 11, 15, 22, 30); // 2026-12-15 local
    expect(getLocalTodayIso(sample)).toBe('2026-12-15');
    expect(getCurrentMonthStartIso(sample)).toBe('2026-12-01');
    expect(isDateInRange('2026-12-15', '2026-12-01', '2026-12-15')).toBe(true);
    expect(isDateInRange('2026-11-30', '2026-12-01', '2026-12-15')).toBe(false);
    expect(isDateInRange('2026-12-16', '2026-12-01', '2026-12-15')).toBe(false);
  });

  test('calculates implied exchange rate Gs. / R$', () => {
    expect(calculateImpliedRate(10000, 7)).toBe(1428.5714);
    expect(calculateImpliedRate(710000, 500)).toBe(1420);
    expect(calculateImpliedRate(0, 100)).toBeNull();
    expect(calculateImpliedRate(10000, 0)).toBeNull();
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
    expect(
      calculateSuggestedPrice(100000, {
        profitPercent: 10,
        pricingMode: 'markup',
        roundingStep: 5000,
      })
    ).toBe(110000);

    const breakdown = calculateProductPricing(47000, baseSettings);
    expect(breakdown.suggestedPricePyg).toBe(70000);
    expect(breakdown.unitProfitPyg).toBe(23000);
    expect(breakdown.realMarkupPercent).toBeGreaterThan(40);
  });

  test('calculates margin on selling price and rejects >= 100%', () => {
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
        { id: '1', productName: 'Cuia Porongo', quantity: 2, unitPriceBrl: 50 },
        { id: '2', productName: 'Térmica Inox', quantity: 1, unitPriceBrl: 300 },
      ],
      40,
      1400,
      baseSettings
    );

    expect(result.merchandiseTotalBrl).toBe(400);
    expect(result.totalBrl).toBe(440);
    expect(result.totalCostPyg).toBe(616000);
    expect(result.items[0].sharePercent).toBe(25);
    expect(result.items[0].allocatedFreightBrl).toBe(10);
    expect(result.items[0].realUnitCostPyg).toBe(77000);
    expect(result.items[0].suggestedPricePyg).toBe(110000);
    expect(result.items[0].unitProfitPyg).toBe(33000);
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
    expect(calculateWeightedAverageCost(4, 50000, 6, 100000)).toBe(80000);
  });
});

describe('calculateRaffleSummary (dual-currency Tapadita)', () => {
  test('splits 25 numbers in Gs. + 25 numbers in R$ and derives implied rate', () => {
    const items = [
      { quantity: 1, unitCostPyg: 70000, unitReferencePricePyg: 110000 },
      { quantity: 2, unitCostPyg: 15000, unitReferencePricePyg: 25000 },
    ];

    const tapadita = calculateRaffleSummary({
      items,
      inputMode: 'numbers',
      numbersPygQty: 25,
      numberPricePyg: 10000,
      numbersBrlQty: 25,
      numberPriceBrl: 7,
      fallbackExchangeRate: 1400,
    });

    expect(tapadita.totalCostPyg).toBe(100000);
    expect(tapadita.referenceRetailPyg).toBe(160000);
    expect(tapadita.receivedPyg).toBe(250000);
    expect(tapadita.receivedBrl).toBe(175);
    expect(tapadita.isImpliedRate).toBe(true);
    expect(tapadita.effectiveExchangeRate).toBe(1428.5714);
    expect(tapadita.brlConvertedToPyg).toBe(250000);
    expect(tapadita.totalRevenuePyg).toBe(500000);
    expect(tapadita.realProfitPyg).toBe(400000);
  });

  test('supports direct dual-currency mode using fallback rate', () => {
    const direct = calculateRaffleSummary({
      items: [{ quantity: 1, unitCostPyg: 100000, unitReferencePricePyg: 150000 }],
      inputMode: 'direct',
      directPyg: 80000,
      directBrl: 50,
      fallbackExchangeRate: 1400,
    });

    expect(direct.receivedPyg).toBe(80000);
    expect(direct.receivedBrl).toBe(50);
    expect(direct.brlConvertedToPyg).toBe(70000);
    expect(direct.totalRevenuePyg).toBe(150000);
    expect(direct.realProfitPyg).toBe(50000);
  });
});

describe('calculateCashBalances', () => {
  test('sums BRL and PYG cash deltas accurately', () => {
    const movements: CashMovement[] = [
      {
        id: '1',
        movementDate: '2026-12-01',
        movementType: 'manual_in',
        deltaBrl: 1000,
        deltaPyg: 500000,
        description: 'Inicial',
        createdAt: '',
      },
      {
        id: '2',
        movementDate: '2026-12-01',
        movementType: 'exchange',
        deltaBrl: 200,
        deltaPyg: -284000,
        exchangeRate: 1420,
        description: 'Conversão Gs -> R$',
        createdAt: '',
      },
    ];

    const balances = calculateCashBalances(movements);
    expect(balances.balanceBrl).toBe(1200);
    expect(balances.balancePyg).toBe(216000);
  });
});

describe('currency formatters & input parsers', () => {
  test('formats Gs., BRL and rates cleanly including negative values', () => {
    expect(formatGs(125000)).toBe('Gs. 125.000');
    expect(formatGs(-10000)).toBe('-Gs. 10.000');
    expect(formatBrl(1234.5)).toMatch(/R\$\s*1\.234,50/);
    expect(formatRate(1428.5714)).toBe('1.428,57');
  });

  test('parses pt-BR and dot decimals and integer inputs', () => {
    expect(parseDecimalInput('1.234,56')).toBe(1234.56);
    expect(parseDecimalInput('1420.50')).toBe(1420.5);
    expect(parseDecimalInput('')).toBe(0);
    expect(parseIntegerInput('Gs. 150.000')).toBe(150000);
    expect(parseIntegerInput('')).toBe(0);
  });

  test('parseExchangeRateInput handles thousand separators like 1.000 and 1.400 without dropping to 1', () => {
    expect(parseExchangeRateInput('1.000')).toBe(1000);
    expect(parseExchangeRateInput('1.400')).toBe(1400);
    expect(parseExchangeRateInput('1.400,50')).toBe(1400.5);
    expect(parseExchangeRateInput('1400.5')).toBe(1400.5);
    expect(parseExchangeRateInput('')).toBe(0);
  });

  test('selects replacement lastUnitCostPyg or weighted average realUnitCostPyg based on costBasis', () => {
    const product = { realUnitCostPyg: 110000, lastUnitCostPyg: 120000 };
    expect(getProductPricingCost(product, 'replacement')).toBe(120000);
    expect(getProductPricingCost(product, 'average')).toBe(110000);
    expect(getProductPricingCost({ realUnitCostPyg: 90000, lastUnitCostPyg: 0 }, 'replacement')).toBe(
      90000
    );
  });

  test('matchesProductSearch finds substrings across words regardless of accents or order', () => {
    const name = 'Garrafa Térmica Valentina 1L Preto';
    expect(matchesProductSearch(name, 'valentina')).toBe(true);
    expect(matchesProductSearch(name, '1L')).toBe(true);
    expect(matchesProductSearch(name, '1l')).toBe(true);
    expect(matchesProductSearch(name, 'preto')).toBe(true);
    expect(matchesProductSearch(name, 'termica')).toBe(true);
    expect(matchesProductSearch(name, 'preto valentina')).toBe(true);
    expect(matchesProductSearch(name, 'garrafa 1l')).toBe(true);
    expect(matchesProductSearch(name, '   ')).toBe(true);
    expect(matchesProductSearch(name, 'branco')).toBe(false);
    expect(matchesProductSearch(name, 'valentina azul')).toBe(false);
  });

  test('getProductEffectiveProfitPercent prefers per-product percent and falls back to global setting', () => {
    expect(getProductEffectiveProfitPercent({ defaultProfitPercent: 75 }, 40)).toBe(75);
    expect(getProductEffectiveProfitPercent({ defaultProfitPercent: 0 }, 40)).toBe(0);
    expect(getProductEffectiveProfitPercent({ defaultProfitPercent: null }, 40)).toBe(40);
    expect(getProductEffectiveProfitPercent({ defaultProfitPercent: undefined }, 45)).toBe(45);
  });
});
