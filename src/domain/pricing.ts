import type {
  AppSettings,
  PurchaseItemCalculated,
  PurchaseItemDraft,
  RaffleInputMode,
  RoundingStep,
} from '../types/domain';

export const DEFAULT_APP_SETTINGS: AppSettings = {
  profitPercent: 40,
  pricingMode: 'markup',
  roundingStep: 5000,
};

export interface ProductPricingBreakdown {
  costPyg: number;
  rawPricePyg: number;
  suggestedPricePyg: number;
  unitProfitPyg: number;
  realMarkupPercent: number;
  realMarginPercent: number;
}

export interface PurchaseAllocationSummary {
  items: PurchaseItemCalculated[];
  merchandiseTotalBrl: number;
  freightBrl: number;
  totalBrl: number;
  totalCostPyg: number;
}

export function normalizeProductName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function roundGuarani(amount: number, step: RoundingStep): number {
  if (!Number.isFinite(amount) || amount <= 0) {
    return 0;
  }

  if (step === 1) {
    return Math.round(amount);
  }

  // Subtract tiny epsilon so floating-point artifacts like 110000.00000000001
  // do not jump up to the next rounding multiple.
  return Math.ceil((amount - 1e-6) / step) * step;
}

export function calculateRawPrice(
  costPyg: number,
  settings: Pick<AppSettings, 'profitPercent' | 'pricingMode'>
): number {
  if (!Number.isFinite(costPyg) || costPyg <= 0) {
    return 0;
  }

  const profitPercent = Number.isFinite(settings.profitPercent)
    ? Math.max(0, settings.profitPercent)
    : 0;

  if (settings.pricingMode === 'margin') {
    if (profitPercent >= 100) {
      throw new Error('Margem sobre venda deve ser menor que 100%.');
    }
    return costPyg / (1 - profitPercent / 100);
  }

  return costPyg * (1 + profitPercent / 100);
}

export function calculateSuggestedPrice(
  costPyg: number,
  settings: Pick<AppSettings, 'profitPercent' | 'pricingMode' | 'roundingStep'>
): number {
  const raw = calculateRawPrice(costPyg, settings);
  return roundGuarani(raw, settings.roundingStep);
}

export function calculateProductPricing(
  costPyg: number,
  settings: Pick<AppSettings, 'profitPercent' | 'pricingMode' | 'roundingStep'>
): ProductPricingBreakdown {
  const safeCost = Number.isFinite(costPyg) && costPyg > 0 ? Math.round(costPyg) : 0;
  const rawPricePyg = calculateRawPrice(safeCost, settings);
  const suggestedPricePyg = roundGuarani(rawPricePyg, settings.roundingStep);
  const unitProfitPyg = suggestedPricePyg - safeCost;

  const realMarkupPercent =
    safeCost > 0 ? Number((((suggestedPricePyg - safeCost) / safeCost) * 100).toFixed(1)) : 0;
  const realMarginPercent =
    suggestedPricePyg > 0
      ? Number((((suggestedPricePyg - safeCost) / suggestedPricePyg) * 100).toFixed(1))
      : 0;

  return {
    costPyg: safeCost,
    rawPricePyg,
    suggestedPricePyg,
    unitProfitPyg,
    realMarkupPercent,
    realMarginPercent,
  };
}

export function calculatePurchaseAllocation(
  items: PurchaseItemDraft[],
  freightBrl: number,
  exchangeRate: number,
  settings: Pick<AppSettings, 'profitPercent' | 'pricingMode' | 'roundingStep'>
): PurchaseAllocationSummary {
  const safeFreight = Number.isFinite(freightBrl) && freightBrl > 0 ? freightBrl : 0;
  const safeRate = Number.isFinite(exchangeRate) && exchangeRate > 0 ? exchangeRate : 0;

  const lineSubtotals = items.map((item) => {
    const qty = item.quantity > 0 ? item.quantity : 0;
    const price = item.unitPriceBrl >= 0 ? item.unitPriceBrl : 0;
    return Number((qty * price).toFixed(2));
  });

  const merchandiseTotalBrl = Number(
    lineSubtotals.reduce((sum, subtotal) => sum + subtotal, 0).toFixed(2)
  );
  const totalQty = items.reduce((sum, item) => sum + Math.max(0, item.quantity), 0);

  const calculatedItems: PurchaseItemCalculated[] = items.map((item, idx) => {
    const qty = item.quantity > 0 ? item.quantity : 1;
    const lineSubtotalBrl = lineSubtotals[idx];

    let shareRatio = 0;
    if (merchandiseTotalBrl > 0) {
      shareRatio = lineSubtotalBrl / merchandiseTotalBrl;
    } else if (totalQty > 0) {
      shareRatio = item.quantity / totalQty;
    }

    const sharePercent = Number((shareRatio * 100).toFixed(2));
    const allocatedFreightBrl = Number((safeFreight * shareRatio).toFixed(2));
    const realUnitCostBrl = (lineSubtotalBrl + allocatedFreightBrl) / qty;
    const realUnitCostPyg = Math.round(realUnitCostBrl * safeRate);
    const pricing = calculateProductPricing(realUnitCostPyg, settings);

    return {
      ...item,
      lineSubtotalBrl,
      sharePercent,
      allocatedFreightBrl,
      realUnitCostBrl: Number(realUnitCostBrl.toFixed(2)),
      realUnitCostPyg,
      suggestedPricePyg: pricing.suggestedPricePyg,
      unitProfitPyg: pricing.unitProfitPyg,
    };
  });

  const totalBrl = Number((merchandiseTotalBrl + safeFreight).toFixed(2));
  const totalCostPyg = Math.round(totalBrl * safeRate);

  return {
    items: calculatedItems,
    merchandiseTotalBrl,
    freightBrl: safeFreight,
    totalBrl,
    totalCostPyg,
  };
}

export function calculateWeightedAverageCost(
  currentStock: number,
  currentUnitCostPyg: number,
  addedQty: number,
  addedUnitCostPyg: number
): number {
  if (addedQty <= 0) {
    return Math.max(0, Math.round(currentUnitCostPyg));
  }
  if (currentStock <= 0) {
    return Math.max(0, Math.round(addedUnitCostPyg));
  }
  const totalStock = currentStock + addedQty;
  const totalCost = currentStock * currentUnitCostPyg + addedQty * addedUnitCostPyg;
  return Math.round(totalCost / totalStock);
}

export interface RaffleSummaryResult {
  totalCostPyg: number;
  referenceRetailPyg: number;
  totalRevenuePyg: number;
  realProfitPyg: number;
  deltaVsRetailPyg: number;
}

export function calculateRaffleSummary(params: {
  items: Array<{ quantity: number; unitCostPyg: number; unitReferencePricePyg: number }>;
  inputMode: RaffleInputMode;
  directRevenuePyg: number;
  numbersQty: number;
  numberPricePyg: number;
}): RaffleSummaryResult {
  const totalCostPyg = params.items.reduce(
    (sum, item) => sum + Math.max(0, item.quantity) * Math.max(0, item.unitCostPyg),
    0
  );
  const referenceRetailPyg = params.items.reduce(
    (sum, item) => sum + Math.max(0, item.quantity) * Math.max(0, item.unitReferencePricePyg),
    0
  );

  const totalRevenuePyg =
    params.inputMode === 'numbers'
      ? Math.max(0, Math.round(params.numbersQty)) * Math.max(0, Math.round(params.numberPricePyg))
      : Math.max(0, Math.round(params.directRevenuePyg));

  const realProfitPyg = totalRevenuePyg - totalCostPyg;
  const deltaVsRetailPyg = totalRevenuePyg - referenceRetailPyg;

  return {
    totalCostPyg,
    referenceRetailPyg,
    totalRevenuePyg,
    realProfitPyg,
    deltaVsRetailPyg,
  };
}

export function formatGs(value: number): string {
  const safe = Number.isFinite(value) ? Math.round(value) : 0;
  const formatted = Math.abs(safe).toLocaleString('pt-BR');
  return safe < 0 ? `-Gs. ${formatted}` : `Gs. ${formatted}`;
}

export function formatBrl(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function parseDecimalInput(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) {
    return 0;
  }

  // Handle pt-BR ("1.234,56") and standard ("1234.56") formats cleanly
  const hasComma = trimmed.includes(',');
  const normalized = hasComma
    ? trimmed.replace(/\./g, '').replace(',', '.')
    : trimmed;

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function parseIntegerInput(raw: string): number {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) {
    return 0;
  }
  const parsed = Number.parseInt(digits, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}
