import type {
  AppSettings,
  CashMovement,
  PricingCostBasis,
  Product,
  PurchaseItemCalculated,
  PurchaseItemDraft,
  PurchaseOrder,
  RaffleInputMode,
  RoundingStep,
} from '../types/domain';

export const DEFAULT_APP_SETTINGS: AppSettings = {
  profitPercent: 40,
  pricingMode: 'markup',
  roundingStep: 5000,
  costBasis: 'replacement',
};

export function getProductPricingCost(
  product: Pick<Product, 'realUnitCostPyg' | 'lastUnitCostPyg'>,
  costBasis: PricingCostBasis = 'replacement'
): number {
  if (costBasis === 'replacement' && product.lastUnitCostPyg > 0) {
    return product.lastUnitCostPyg;
  }
  return product.realUnitCostPyg;
}

export function getProductEffectiveProfitPercent(
  product: Pick<Product, 'defaultProfitPercent'>,
  fallbackPercent: number
): number {
  if (
    typeof product.defaultProfitPercent === 'number' &&
    Number.isFinite(product.defaultProfitPercent) &&
    product.defaultProfitPercent >= 0
  ) {
    return product.defaultProfitPercent;
  }
  return fallbackPercent;
}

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

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function getLocalTodayIso(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = pad2(date.getMonth() + 1);
  const day = pad2(date.getDate());
  return `${year}-${month}-${day}`;
}

export function getCurrentMonthStartIso(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = pad2(date.getMonth() + 1);
  return `${year}-${month}-01`;
}

export function getDaysAgoIso(days: number, date: Date = new Date()): string {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  copy.setDate(copy.getDate() - Math.max(0, days));
  return getLocalTodayIso(copy);
}

export function isDateInRange(isoDate: string, startDate: string, endDate: string): boolean {
  if (!isoDate) return false;
  if (startDate && isoDate < startDate) return false;
  if (endDate && isoDate > endDate) return false;
  return true;
}

export function calculateImpliedRate(pygAmount: number, brlAmount: number): number | null {
  if (!Number.isFinite(pygAmount) || !Number.isFinite(brlAmount)) {
    return null;
  }
  if (pygAmount <= 0 || brlAmount <= 0) {
    return null;
  }
  return Number((pygAmount / brlAmount).toFixed(4));
}

export function normalizeProductName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

function foldForSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function matchesProductSearch(productName: string, query: string): boolean {
  const foldedQuery = foldForSearch(query);
  if (!foldedQuery) return true;
  const haystack = foldForSearch(productName);
  const tokens = foldedQuery.split(' ').filter(Boolean);
  return tokens.every((token) => haystack.includes(token));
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

/**
 * Computes each product's weighted-average unit cost in BRL (optionally including allocated freight)
 * from purchase history, using remaining stock quantity (or latest cost if stock is 0).
 */
export function buildProductAverageCostBrlMap(
  products: Array<Pick<Product, 'id' | 'stockQty'>>,
  purchaseOrders: PurchaseOrder[],
  options?: { includeFreight?: boolean }
): Map<string, number> {
  const includeFreight = options?.includeFreight ?? true;
  const sortedOrders = [...purchaseOrders].sort((a, b) => {
    const byDate = b.purchaseDate.localeCompare(a.purchaseDate);
    return byDate !== 0 ? byDate : b.createdAt.localeCompare(a.createdAt);
  });

  const entriesByProduct = new Map<string, Array<{ qty: number; unitCostBrl: number }>>();
  for (const order of sortedOrders) {
    for (const item of order.items) {
      if (item.quantity <= 0) continue;
      const unitCostBrl = includeFreight
        ? (item.unitPriceBrl * item.quantity + item.allocatedFreightBrl) / item.quantity
        : item.unitPriceBrl;
      const list = entriesByProduct.get(item.productId) ?? [];
      list.push({ qty: item.quantity, unitCostBrl });
      entriesByProduct.set(item.productId, list);
    }
  }

  const result = new Map<string, number>();
  for (const product of products) {
    const entries = entriesByProduct.get(product.id);
    if (!entries || entries.length === 0) continue;

    if (product.stockQty <= 0) {
      result.set(product.id, Number(entries[0].unitCostBrl.toFixed(2)));
      continue;
    }

    let remaining = product.stockQty;
    let weightedSum = 0;
    let weightedQty = 0;
    for (const entry of entries) {
      if (remaining <= 0) break;
      const take = Math.min(entry.qty, remaining);
      weightedSum += take * entry.unitCostBrl;
      weightedQty += take;
      remaining -= take;
    }

    const avg = weightedQty > 0 ? weightedSum / weightedQty : entries[0].unitCostBrl;
    result.set(product.id, Number(avg.toFixed(2)));
  }

  return result;
}

export interface RaffleSummaryResult {
  totalCostPyg: number;
  referenceRetailPyg: number;
  receivedPyg: number;
  receivedBrl: number;
  brlConvertedToPyg: number;
  totalRevenuePyg: number;
  realProfitPyg: number;
  deltaVsRetailPyg: number;
  effectiveExchangeRate: number;
  isImpliedRate: boolean;
}

export function calculateRaffleSummary(params: {
  items: Array<{ quantity: number; unitCostPyg: number; unitReferencePricePyg: number }>;
  inputMode: RaffleInputMode;
  directPyg?: number;
  directBrl?: number;
  numbersPygQty?: number;
  numberPricePyg?: number;
  numbersBrlQty?: number;
  numberPriceBrl?: number;
  fallbackExchangeRate?: number;
}): RaffleSummaryResult {
  const totalCostPyg = params.items.reduce(
    (sum, item) => sum + Math.max(0, item.quantity) * Math.max(0, item.unitCostPyg),
    0
  );
  const referenceRetailPyg = params.items.reduce(
    (sum, item) => sum + Math.max(0, item.quantity) * Math.max(0, item.unitReferencePricePyg),
    0
  );

  const fallbackRate =
    params.fallbackExchangeRate && Number.isFinite(params.fallbackExchangeRate)
      ? Math.max(0, params.fallbackExchangeRate)
      : 0;

  let receivedPyg = 0;
  let receivedBrl = 0;
  let impliedRate: number | null = null;

  if (params.inputMode === 'numbers') {
    const qtyPyg = Math.max(0, Math.round(params.numbersPygQty ?? 0));
    const pricePyg = Math.max(0, Math.round(params.numberPricePyg ?? 0));
    const qtyBrl = Math.max(0, Math.round(params.numbersBrlQty ?? 0));
    const priceBrl = Math.max(0, params.numberPriceBrl ?? 0);

    receivedPyg = qtyPyg * pricePyg;
    receivedBrl = Number((qtyBrl * priceBrl).toFixed(2));
    impliedRate = calculateImpliedRate(pricePyg, priceBrl);
  } else {
    receivedPyg = Math.max(0, Math.round(params.directPyg ?? 0));
    receivedBrl = Number(Math.max(0, params.directBrl ?? 0).toFixed(2));
  }

  const effectiveExchangeRate = impliedRate ?? fallbackRate;
  const brlConvertedToPyg = Math.round(receivedBrl * effectiveExchangeRate);
  const totalRevenuePyg = receivedPyg + brlConvertedToPyg;
  const realProfitPyg = totalRevenuePyg - totalCostPyg;
  const deltaVsRetailPyg = totalRevenuePyg - referenceRetailPyg;

  return {
    totalCostPyg,
    referenceRetailPyg,
    receivedPyg,
    receivedBrl,
    brlConvertedToPyg,
    totalRevenuePyg,
    realProfitPyg,
    deltaVsRetailPyg,
    effectiveExchangeRate,
    isImpliedRate: Boolean(impliedRate && params.inputMode === 'numbers'),
  };
}

export function calculateCashBalances(movements: CashMovement[]): {
  balanceBrl: number;
  balancePyg: number;
} {
  let balanceBrl = 0;
  let balancePyg = 0;

  for (const mov of movements) {
    balanceBrl += Number.isFinite(mov.deltaBrl) ? mov.deltaBrl : 0;
    balancePyg += Number.isFinite(mov.deltaPyg) ? mov.deltaPyg : 0;
  }

  return {
    balanceBrl: Number(balanceBrl.toFixed(2)),
    balancePyg: Math.round(balancePyg),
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

export function formatRate(rate: number): string {
  const safe = Number.isFinite(rate) ? rate : 0;
  return safe.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function parseDecimalInput(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) {
    return 0;
  }

  const hasComma = trimmed.includes(',');
  const normalized = hasComma ? trimmed.replace(/\./g, '').replace(',', '.') : trimmed;

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function parseExchangeRateInput(raw: string): number {
  const compact = raw.trim().replace(/\s+/g, '');
  if (!compact) {
    return 0;
  }

  if (/^\d{1,3}(\.\d{3})+$/.test(compact)) {
    const parsed = Number(compact.replace(/\./g, ''));
    return Number.isFinite(parsed) ? parsed : 0;
  }

  return parseDecimalInput(compact);
}

export function parseIntegerInput(raw: string): number {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) {
    return 0;
  }
  const parsed = Number.parseInt(digits, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}
