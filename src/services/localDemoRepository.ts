import { addDaysIso, generateInstallmentSchedule } from '../domain/credit';
import {
  calculateImpliedRate,
  calculatePurchaseAllocation,
  calculateWeightedAverageCost,
  DEFAULT_APP_SETTINGS,
  getLocalTodayIso,
  normalizeProductName,
} from '../domain/pricing';
import { blobToDataUrl, compressImageFile, MAX_PRODUCT_IMAGES } from '../domain/productImages';
import type {
  AppDataBundle,
  AppSettings,
  AuthUser,
  CashMovement,
  CreateCashExchangeInput,
  CreateCreditAccountInput,
  CreateManualCashMovementInput,
  CreatePurchaseOrderInput,
  CreateSaleInput,
  CreateSavedQuoteInput,
  CreditAccount,
  CreditInstallment,
  Product,
  ProductImage,
  PurchaseOrder,
  Sale,
  SavedQuote,
} from '../types/domain';
import type { DataRepository } from './repository';

const STORAGE_KEY = 'mategestao_demo_v3';
const AUTH_KEY = 'mategestao_demo_user_v1';

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function createDemoSeedData(): AppDataBundle {
  const now = new Date().toISOString();
  const today = getLocalTodayIso();

  const p1Id = 'prod-cuia-porongo';
  const p2Id = 'prod-bomba-inox';
  const p3Id = 'prod-termica-1l';
  const p4Id = 'prod-erva-terere';
  const p5Id = 'prod-mateira-couro';

  const products: Product[] = [
    {
      id: p1Id,
      name: 'Cuia Porongo Premium',
      normalizedName: normalizeProductName('Cuia Porongo Premium'),
      stockQty: 5,
      realUnitCostPyg: 65000,
      lastUnitCostPyg: 65000,
      images: [],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: p2Id,
      name: 'Bomba Inox Bojo 23cm',
      normalizedName: normalizeProductName('Bomba Inox Bojo 23cm'),
      stockQty: 6,
      realUnitCostPyg: 38000,
      lastUnitCostPyg: 38000,
      images: [],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: p3Id,
      name: 'Garrafa Térmica Inox 1L',
      normalizedName: normalizeProductName('Garrafa Térmica Inox 1L'),
      stockQty: 3,
      realUnitCostPyg: 145000,
      lastUnitCostPyg: 145000,
      images: [],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: p4Id,
      name: 'Erva-Mate Tereré Menta & Limão 500g',
      normalizedName: normalizeProductName('Erva-Mate Tereré Menta & Limão 500g'),
      stockQty: 8,
      realUnitCostPyg: 22000,
      lastUnitCostPyg: 22000,
      images: [],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: p5Id,
      name: 'Mateira Couro Sintético',
      normalizedName: normalizeProductName('Mateira Couro Sintético'),
      stockQty: 2,
      realUnitCostPyg: 112000,
      lastUnitCostPyg: 112000,
      images: [],
      createdAt: now,
      updatedAt: now,
    },
  ];

  const purchaseOrders: PurchaseOrder[] = [
    {
      id: 'po-seed-1',
      purchaseDate: today,
      exchangeRate: 1400,
      freightBrl: 45,
      merchandiseTotalBrl: 520,
      totalCostPyg: 791000,
      notes: 'Pedido inicial de reposição',
      createdAt: now,
      items: [
        {
          id: 'poi-1',
          productId: p1Id,
          productName: 'Cuia Porongo Premium',
          quantity: 5,
          unitPriceBrl: 42.75,
          sharePercent: 41.11,
          allocatedFreightBrl: 18.5,
          realUnitCostPyg: 65000,
        },
        {
          id: 'poi-2',
          productId: p3Id,
          productName: 'Garrafa Térmica Inox 1L',
          quantity: 3,
          unitPriceBrl: 95.33,
          sharePercent: 55.0,
          allocatedFreightBrl: 24.75,
          realUnitCostPyg: 145000,
        },
      ],
    },
  ];

  const sales: Sale[] = [
    {
      id: 'sale-seed-1',
      saleDate: today,
      saleType: 'single',
      title: 'Venda balcão',
      raffleInputMode: null,
      raffleNumbersQty: null,
      raffleNumberPricePyg: null,
      raffleNumbersBrlQty: null,
      raffleNumberPriceBrl: null,
      exchangeRate: null,
      receivedPyg: 130000,
      receivedBrl: 0,
      referenceRetailPyg: 130000,
      totalCostPyg: 87000,
      totalRevenuePyg: 130000,
      realProfitPyg: 43000,
      createdAt: now,
      items: [
        {
          id: 'si-1',
          productId: p1Id,
          productName: 'Cuia Porongo Premium',
          quantity: 1,
          unitCostPyg: 65000,
          unitReferencePricePyg: 95000,
          unitSoldPricePyg: 95000,
        },
        {
          id: 'si-2',
          productId: p4Id,
          productName: 'Erva-Mate Tereré Menta & Limão 500g',
          quantity: 1,
          unitCostPyg: 22000,
          unitReferencePricePyg: 35000,
          unitSoldPricePyg: 35000,
        },
      ],
    },
  ];

  const cashMovements: CashMovement[] = [
    {
      id: 'cm-seed-sale-1',
      movementDate: today,
      movementType: 'sale_in',
      deltaBrl: 0,
      deltaPyg: 130000,
      exchangeRate: null,
      description: 'Venda balcão',
      saleId: 'sale-seed-1',
      purchaseOrderId: null,
      createdByEmail: 'admin@mategestao.app',
      createdAt: now,
    },
    {
      id: 'cm-seed-po-1',
      movementDate: today,
      movementType: 'purchase_out',
      deltaBrl: -565,
      deltaPyg: 0,
      exchangeRate: 1400,
      description: 'Pedido inicial de reposição',
      saleId: null,
      purchaseOrderId: 'po-seed-1',
      createdByEmail: 'admin@mategestao.app',
      createdAt: now,
    },
    {
      id: 'cm-seed-init-brl',
      movementDate: today,
      movementType: 'manual_in',
      deltaBrl: 1000,
      deltaPyg: 0,
      exchangeRate: null,
      description: 'Capital inicial em Real',
      saleId: null,
      purchaseOrderId: null,
      createdByEmail: 'admin@mategestao.app',
      createdAt: now,
    },
    {
      id: 'cm-seed-init-pyg',
      movementDate: today,
      movementType: 'manual_in',
      deltaBrl: 0,
      deltaPyg: 350000,
      exchangeRate: null,
      description: 'Fundo de troco em Guarani',
      saleId: null,
      purchaseOrderId: null,
      createdByEmail: 'admin@mategestao.app',
      createdAt: now,
    },
  ];

  const creditAccounts: CreditAccount[] = [
    {
      id: 'cred-seed-1',
      customerName: 'João Silva',
      description: 'Kit Tereré 2x (Térmica + Bomba)',
      saleDate: addDaysIso(today, -28),
      currency: 'PYG',
      exchangeRate: null,
      totalAmount: 260000,
      downPayment: 0,
      installmentsCount: 2,
      alertDaysBefore: 3,
      totalCostPyg: 183000,
      notes: 'Combinado pagamento via transferência',
      createdAt: now,
      installments: [
        {
          id: 'cred-inst-1',
          creditAccountId: 'cred-seed-1',
          installmentNumber: 1,
          dueDate: addDaysIso(today, 2),
          amount: 130000,
          status: 'pending',
          paidAt: null,
          cashMovementId: null,
        },
        {
          id: 'cred-inst-2',
          creditAccountId: 'cred-seed-1',
          installmentNumber: 2,
          dueDate: addDaysIso(today, 32),
          amount: 130000,
          status: 'pending',
          paidAt: null,
          cashMovementId: null,
        },
      ],
    },
  ];

  return {
    settings: { ...DEFAULT_APP_SETTINGS, updatedAt: now },
    products,
    purchaseOrders,
    sales,
    cashMovements,
    creditAccounts,
    savedQuotes: [],
  };
}

export class LocalDemoRepository implements DataRepository {
  readonly mode = 'demo' as const;
  private listeners = new Set<(user: AuthUser | null) => void>();

  private readStore(): AppDataBundle {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<AppDataBundle>;
        return {
          settings: {
            ...DEFAULT_APP_SETTINGS,
            ...(parsed.settings ?? {}),
          },
          products: (parsed.products ?? []).map((p) => ({
            ...p,
            lastUnitCostPyg: p.lastUnitCostPyg > 0 ? p.lastUnitCostPyg : p.realUnitCostPyg,
            defaultProfitPercent: p.defaultProfitPercent ?? null,
            images: Array.isArray(p.images) ? p.images : [],
          })),
          purchaseOrders: parsed.purchaseOrders ?? [],
          sales: parsed.sales ?? [],
          cashMovements: parsed.cashMovements ?? [],
          creditAccounts: parsed.creditAccounts ?? [],
          savedQuotes: parsed.savedQuotes ?? [],
        };
      }
    } catch {
      // Fallback to fresh seed data
    }
    const seed = createDemoSeedData();
    this.writeStore(seed);
    return seed;
  }

  private getActiveUserEmail(): string {
    try {
      const raw = localStorage.getItem(AUTH_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<AuthUser>;
        if (parsed.email) return parsed.email;
      }
    } catch {
      // Fallback to default demo email
    }
    return 'admin@mategestao.app';
  }

  private writeStore(data: AppDataBundle): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage quota errors in restricted environments
    }
  }

  async getCurrentUser(): Promise<AuthUser | null> {
    try {
      const raw = localStorage.getItem(AUTH_KEY);
      return raw ? (JSON.parse(raw) as AuthUser) : null;
    } catch {
      return null;
    }
  }

  onAuthStateChange(callback: (user: AuthUser | null) => void): () => void {
    this.listeners.add(callback);
    return () => {
      this.listeners.delete(callback);
    };
  }

  async signIn(email: string, _password: string): Promise<AuthUser> {
    const cleanEmail = email.trim() || 'socio@mategestao.app';
    const user: AuthUser = {
      id: `demo-${cleanEmail.toLowerCase()}`,
      email: cleanEmail,
    };
    localStorage.setItem(AUTH_KEY, JSON.stringify(user));
    this.listeners.forEach((cb) => cb(user));
    return user;
  }

  async signOut(): Promise<void> {
    localStorage.removeItem(AUTH_KEY);
    this.listeners.forEach((cb) => cb(null));
  }

  async loadAllData(): Promise<AppDataBundle> {
    const data = this.readStore();
    return {
      settings: { ...data.settings },
      products: [...data.products].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
      purchaseOrders: [...data.purchaseOrders],
      sales: [...data.sales],
      cashMovements: [...data.cashMovements],
      creditAccounts: [...data.creditAccounts],
      savedQuotes: [...(data.savedQuotes ?? [])],
    };
  }

  async updateSettings(settings: AppSettings): Promise<AppSettings> {
    if (settings.pricingMode === 'margin' && settings.profitPercent >= 100) {
      throw new Error('Margem sobre venda deve ser menor que 100%.');
    }
    const store = this.readStore();
    const updated: AppSettings = {
      ...settings,
      updatedAt: new Date().toISOString(),
    };
    this.writeStore({ ...store, settings: updated });
    return updated;
  }

  async createPurchaseOrder(input: CreatePurchaseOrderInput): Promise<void> {
    if (input.exchangeRate <= 0) {
      throw new Error('Cotação do Real deve ser maior que zero.');
    }
    if (input.freightBrl < 0) {
      throw new Error('Frete não pode ser negativo.');
    }
    if (input.items.length === 0) {
      throw new Error('Adicione ao menos um item ao pedido.');
    }

    const store = this.readStore();
    const now = new Date().toISOString();
    const orderDate = input.purchaseDate || getLocalTodayIso();
    const orderId = makeId();

    const allocation = calculatePurchaseAllocation(
      input.items.map((item, idx) => ({
        id: `draft-${idx}`,
        productName: item.productName.trim(),
        quantity: item.quantity,
        unitPriceBrl: item.unitPriceBrl,
      })),
      input.freightBrl,
      input.exchangeRate,
      store.settings
    );

    let nextProducts = [...store.products];
    const orderItems = allocation.items.map((calcItem, idx) => {
      const normName = normalizeProductName(calcItem.productName);
      const existingIndex = nextProducts.findIndex((p) => p.normalizedName === normName);
      const rawProfit = input.items[idx]?.defaultProfitPercent;
      const validProfit =
        typeof rawProfit === 'number' && Number.isFinite(rawProfit) && rawProfit >= 0 && rawProfit < 1000
          ? Number(rawProfit.toFixed(2))
          : undefined;

      let productId: string;
      if (existingIndex === -1) {
        productId = makeId();
        const created: Product = {
          id: productId,
          name: calcItem.productName.trim(),
          normalizedName: normName,
          stockQty: calcItem.quantity,
          realUnitCostPyg: calcItem.realUnitCostPyg,
          lastUnitCostPyg: calcItem.realUnitCostPyg,
          defaultProfitPercent: validProfit ?? null,
          images: [],
          createdAt: now,
          updatedAt: now,
        };
        nextProducts = [...nextProducts, created];
      } else {
        const current = nextProducts[existingIndex];
        productId = current.id;
        const blendedCost = calculateWeightedAverageCost(
          current.stockQty,
          current.realUnitCostPyg,
          calcItem.quantity,
          calcItem.realUnitCostPyg
        );
        const updatedProduct: Product = {
          ...current,
          stockQty: current.stockQty + calcItem.quantity,
          realUnitCostPyg: blendedCost,
          lastUnitCostPyg: calcItem.realUnitCostPyg,
          defaultProfitPercent: validProfit !== undefined ? validProfit : (current.defaultProfitPercent ?? null),
          updatedAt: now,
        };
        nextProducts = nextProducts.map((p, i) => (i === existingIndex ? updatedProduct : p));
      }

      return {
        id: makeId(),
        productId,
        productName: calcItem.productName.trim(),
        quantity: calcItem.quantity,
        unitPriceBrl: calcItem.unitPriceBrl,
        sharePercent: calcItem.sharePercent,
        allocatedFreightBrl: calcItem.allocatedFreightBrl,
        realUnitCostPyg: calcItem.realUnitCostPyg,
      };
    });

    const newOrder: PurchaseOrder = {
      id: orderId,
      purchaseDate: orderDate,
      exchangeRate: input.exchangeRate,
      freightBrl: input.freightBrl,
      merchandiseTotalBrl: allocation.merchandiseTotalBrl,
      totalCostPyg: allocation.totalCostPyg,
      notes: input.notes?.trim() || undefined,
      createdAt: now,
      items: orderItems,
    };

    const shouldDeduct = input.deductFromCash !== false && allocation.totalBrl > 0;
    const nextMovements: CashMovement[] = shouldDeduct
      ? [
          {
            id: makeId(),
            movementDate: orderDate,
            movementType: 'purchase_out',
            deltaBrl: -allocation.totalBrl,
            deltaPyg: 0,
            exchangeRate: input.exchangeRate,
            description: input.notes?.trim() || 'Compra de mercadoria (R$)',
            saleId: null,
            purchaseOrderId: orderId,
            createdByEmail: this.getActiveUserEmail(),
            createdAt: now,
          },
          ...store.cashMovements,
        ]
      : store.cashMovements;

    this.writeStore({
      ...store,
      products: nextProducts,
      purchaseOrders: [newOrder, ...store.purchaseOrders],
      cashMovements: nextMovements,
    });
  }

  async updatePurchaseOrder(orderId: string, input: CreatePurchaseOrderInput): Promise<void> {
    if (input.exchangeRate <= 0) {
      throw new Error('Cotação do Real deve ser maior que zero.');
    }
    if (input.freightBrl < 0) {
      throw new Error('Frete não pode ser negativo.');
    }
    if (input.items.length === 0) {
      throw new Error('Adicione ao menos um item ao pedido.');
    }

    const store = this.readStore();
    const orderIdx = store.purchaseOrders.findIndex((o) => o.id === orderId);
    if (orderIdx === -1) {
      throw new Error('Pedido de compra não encontrado.');
    }

    const oldOrder = store.purchaseOrders[orderIdx];
    const now = new Date().toISOString();
    const orderDate = input.purchaseDate || oldOrder.purchaseDate;

    const allocation = calculatePurchaseAllocation(
      input.items.map((item, idx) => ({
        id: `draft-${idx}`,
        productName: item.productName.trim(),
        quantity: item.quantity,
        unitPriceBrl: item.unitPriceBrl,
      })),
      input.freightBrl,
      input.exchangeRate,
      store.settings
    );

    let nextProducts = [...store.products];

    // Rename unreferenced old product in-place when user fixed a typo
    const newNormSet = new Set(allocation.items.map((i) => normalizeProductName(i.productName)));
    for (let idx = 0; idx < allocation.items.length; idx++) {
      const cleanNewName = allocation.items[idx].productName.trim();
      const newNorm = normalizeProductName(cleanNewName);
      if (nextProducts.some((p) => p.normalizedName === newNorm)) continue;

      const candidateOld = oldOrder.items[idx];
      if (!candidateOld) continue;
      const oldProdIdx = nextProducts.findIndex((p) => p.id === candidateOld.productId);
      if (oldProdIdx === -1) continue;

      const oldProd = nextProducts[oldProdIdx];
      if (newNormSet.has(oldProd.normalizedName)) continue;

      const usedInOtherPurchases = store.purchaseOrders.some(
        (o) => o.id !== orderId && o.items.some((i) => i.productId === oldProd.id)
      );
      const usedInSales = store.sales.some((s) =>
        s.items.some((i) => i.productId === oldProd.id)
      );

      if (!usedInOtherPurchases && !usedInSales) {
        nextProducts = nextProducts.map((p, i) =>
          i === oldProdIdx
            ? { ...p, name: cleanNewName, normalizedName: newNorm, updatedAt: now }
            : p
        );
      }
    }

    // Resolve or create product for each new item
    const newOrderItems = allocation.items.map((calcItem, idx) => {
      const cleanName = calcItem.productName.trim();
      const normName = normalizeProductName(cleanName);
      const rawProfit = input.items[idx]?.defaultProfitPercent;
      const validProfit =
        typeof rawProfit === 'number' && Number.isFinite(rawProfit) && rawProfit >= 0 && rawProfit < 1000
          ? Number(rawProfit.toFixed(2))
          : undefined;

      let prod = nextProducts.find((p) => p.normalizedName === normName);

      if (!prod) {
        prod = {
          id: makeId(),
          name: cleanName,
          normalizedName: normName,
          stockQty: 0,
          realUnitCostPyg: calcItem.realUnitCostPyg,
          lastUnitCostPyg: calcItem.realUnitCostPyg,
          defaultProfitPercent: validProfit ?? null,
          images: [],
          createdAt: now,
          updatedAt: now,
        };
        nextProducts = [...nextProducts, prod];
      } else if (validProfit !== undefined) {
        prod = {
          ...prod,
          defaultProfitPercent: validProfit,
          updatedAt: now,
        };
        nextProducts = nextProducts.map((p) => (p.id === prod!.id ? prod! : p));
      }

      return {
        id: makeId(),
        productId: prod.id,
        productName: cleanName,
        quantity: calcItem.quantity,
        unitPriceBrl: calcItem.unitPriceBrl,
        sharePercent: calcItem.sharePercent,
        allocatedFreightBrl: calcItem.allocatedFreightBrl,
        realUnitCostPyg: calcItem.realUnitCostPyg,
      };
    });

    const oldQtyByProd = new Map<string, number>();
    for (const item of oldOrder.items) {
      oldQtyByProd.set(item.productId, (oldQtyByProd.get(item.productId) ?? 0) + item.quantity);
    }
    const newQtyByProd = new Map<string, number>();
    for (const item of newOrderItems) {
      newQtyByProd.set(item.productId, (newQtyByProd.get(item.productId) ?? 0) + item.quantity);
    }

    const affectedIds = new Set<string>([...oldQtyByProd.keys(), ...newQtyByProd.keys()]);
    for (const prodId of affectedIds) {
      const prod = nextProducts.find((p) => p.id === prodId);
      if (!prod) continue;
      const delta = (newQtyByProd.get(prodId) ?? 0) - (oldQtyByProd.get(prodId) ?? 0);
      if (prod.stockQty + delta < 0) {
        throw new Error(
          `Não é possível reduzir "${prod.name}" abaixo de ${Math.abs(delta)} un. pois parte já foi vendida.`
        );
      }
    }

    const updatedOrder: PurchaseOrder = {
      ...oldOrder,
      purchaseDate: orderDate,
      exchangeRate: input.exchangeRate,
      freightBrl: input.freightBrl,
      merchandiseTotalBrl: allocation.merchandiseTotalBrl,
      totalCostPyg: allocation.totalCostPyg,
      notes: input.notes?.trim() || undefined,
      items: newOrderItems,
    };

    const nextOrders = store.purchaseOrders.map((o, i) => (i === orderIdx ? updatedOrder : o));

    // Recalculate stock and costs for every affected product from purchase history
    const sortedOrders = [...nextOrders].sort((a, b) => {
      if (a.purchaseDate !== b.purchaseDate) {
        return b.purchaseDate.localeCompare(a.purchaseDate);
      }
      return b.createdAt.localeCompare(a.createdAt);
    });

    nextProducts = nextProducts.map((prod) => {
      if (!affectedIds.has(prod.id)) return prod;
      const delta = (newQtyByProd.get(prod.id) ?? 0) - (oldQtyByProd.get(prod.id) ?? 0);
      const nextStock = prod.stockQty + delta;

      let remaining = nextStock;
      let weightedSum = 0;
      let weightedQty = 0;
      let lastCost: number | null = null;

      for (const ord of sortedOrders) {
        for (const item of ord.items) {
          if (item.productId !== prod.id) continue;
          if (lastCost === null) {
            lastCost = item.realUnitCostPyg;
          }
          if (remaining > 0) {
            const take = Math.min(item.quantity, remaining);
            weightedSum += take * item.realUnitCostPyg;
            weightedQty += take;
            remaining -= take;
          }
        }
      }

      const resolvedLast = lastCost ?? prod.lastUnitCostPyg;
      const resolvedAvg =
        weightedQty > 0 ? Math.round(weightedSum / weightedQty) : resolvedLast;

      return {
        ...prod,
        stockQty: nextStock,
        realUnitCostPyg: resolvedAvg,
        lastUnitCostPyg: resolvedLast,
        updatedAt: now,
      };
    });

    // Clean up orphaned products with 0 stock, 0 purchases, 0 sales
    nextProducts = nextProducts.filter((prod) => {
      if (prod.stockQty > 0) return true;
      const hasPurchase = nextOrders.some((o) => o.items.some((i) => i.productId === prod.id));
      const hasSale = store.sales.some((s) => s.items.some((i) => i.productId === prod.id));
      return hasPurchase || hasSale;
    });

    // Sync linked cash movement
    const shouldDeduct = input.deductFromCash !== false && allocation.totalBrl > 0;
    const existingCashIdx = store.cashMovements.findIndex(
      (m) => m.purchaseOrderId === orderId
    );
    let nextMovements = [...store.cashMovements];

    if (shouldDeduct) {
      const updatedCash: CashMovement = {
        id: existingCashIdx >= 0 ? nextMovements[existingCashIdx].id : makeId(),
        movementDate: orderDate,
        movementType: 'purchase_out',
        deltaBrl: -allocation.totalBrl,
        deltaPyg: 0,
        exchangeRate: input.exchangeRate,
        description: input.notes?.trim() || 'Compra de mercadoria (R$)',
        saleId: null,
        purchaseOrderId: orderId,
        createdByEmail:
          existingCashIdx >= 0
            ? (nextMovements[existingCashIdx].createdByEmail ?? this.getActiveUserEmail())
            : this.getActiveUserEmail(),
        createdAt: existingCashIdx >= 0 ? nextMovements[existingCashIdx].createdAt : now,
      };
      if (existingCashIdx >= 0) {
        nextMovements = nextMovements.map((m, i) => (i === existingCashIdx ? updatedCash : m));
      } else {
        nextMovements = [updatedCash, ...nextMovements];
      }
    } else if (existingCashIdx >= 0) {
      nextMovements = nextMovements.filter((_, i) => i !== existingCashIdx);
    }

    this.writeStore({
      ...store,
      products: nextProducts,
      purchaseOrders: nextOrders,
      cashMovements: nextMovements,
    });
  }

  async createSale(input: CreateSaleInput): Promise<void> {
    if (input.items.length === 0) {
      throw new Error('Selecione ao menos um item do estoque.');
    }
    if (input.totalRevenuePyg < 0) {
      throw new Error('Valor total da venda não pode ser negativo.');
    }

    const store = this.readStore();
    const now = new Date().toISOString();
    const saleDate = input.saleDate || getLocalTodayIso();
    const saleId = makeId();
    let nextProducts = [...store.products];
    let totalCostPyg = 0;

    const saleItems = input.items.map((line) => {
      if (line.quantity <= 0) {
        throw new Error('Quantidade vendida deve ser maior que zero.');
      }
      const idx = nextProducts.findIndex((p) => p.id === line.productId);
      if (idx === -1) {
        throw new Error('Produto não encontrado no estoque.');
      }
      const product = nextProducts[idx];
      if (product.stockQty < line.quantity) {
        throw new Error(
          `Estoque insuficiente para "${product.name}": disponível ${product.stockQty}, solicitado ${line.quantity}.`
        );
      }

      const updatedProduct: Product = {
        ...product,
        stockQty: product.stockQty - line.quantity,
        updatedAt: now,
      };
      nextProducts = nextProducts.map((p, i) => (i === idx ? updatedProduct : p));
      totalCostPyg += product.realUnitCostPyg * line.quantity;

      return {
        id: makeId(),
        productId: product.id,
        productName: product.name,
        quantity: line.quantity,
        unitCostPyg: product.realUnitCostPyg,
        unitReferencePricePyg: line.unitReferencePricePyg,
        unitSoldPricePyg: line.unitSoldPricePyg ?? null,
      };
    });

    const receivedPyg = Math.max(0, Math.round(input.receivedPyg));
    const receivedBrl = Number(Math.max(0, input.receivedBrl).toFixed(2));
    const title = input.title?.trim() || undefined;

    const newSale: Sale = {
      id: saleId,
      saleDate,
      saleType: input.saleType,
      title,
      raffleInputMode: input.raffleInputMode ?? null,
      raffleNumbersQty: input.raffleNumbersQty ?? null,
      raffleNumberPricePyg: input.raffleNumberPricePyg ?? null,
      raffleNumbersBrlQty: input.raffleNumbersBrlQty ?? null,
      raffleNumberPriceBrl: input.raffleNumberPriceBrl ?? null,
      exchangeRate: input.exchangeRate ?? null,
      receivedPyg,
      receivedBrl,
      referenceRetailPyg: input.referenceRetailPyg,
      totalCostPyg,
      totalRevenuePyg: Math.round(input.totalRevenuePyg),
      realProfitPyg: Math.round(input.totalRevenuePyg) - totalCostPyg,
      createdAt: now,
      items: saleItems,
    };

    const nextMovements: CashMovement[] =
      receivedPyg > 0 || receivedBrl > 0
        ? [
            {
              id: makeId(),
              movementDate: saleDate,
              movementType: 'sale_in',
              deltaBrl: receivedBrl,
              deltaPyg: receivedPyg,
              exchangeRate: input.exchangeRate ?? null,
              description:
                title || (input.saleType === 'raffle' ? 'Kit / Sorteio' : 'Venda avulsa'),
              saleId,
              purchaseOrderId: null,
              createdByEmail: this.getActiveUserEmail(),
              createdAt: now,
            },
            ...store.cashMovements,
          ]
        : store.cashMovements;

    this.writeStore({
      ...store,
      products: nextProducts,
      sales: [newSale, ...store.sales],
      cashMovements: nextMovements,
    });
  }

  async deleteSale(saleId: string): Promise<void> {
    const store = this.readStore();
    const sale = store.sales.find((s) => s.id === saleId);
    if (!sale) {
      throw new Error('Venda ou sorteio não encontrado.');
    }

    const now = new Date().toISOString();
    let nextProducts = [...store.products];

    for (const item of sale.items) {
      nextProducts = nextProducts.map((product) =>
        product.id === item.productId
          ? {
              ...product,
              stockQty: product.stockQty + item.quantity,
              updatedAt: now,
            }
          : product
      );
    }

    this.writeStore({
      ...store,
      products: nextProducts,
      sales: store.sales.filter((s) => s.id !== saleId),
      cashMovements: store.cashMovements.filter((m) => m.saleId !== saleId),
    });
  }

  async createCashExchange(input: CreateCashExchangeInput): Promise<void> {
    if (input.amountPyg <= 0 || input.amountBrl <= 0) {
      throw new Error('Informe valores maiores que zero em Gs. e em R$.');
    }

    const rate = calculateImpliedRate(input.amountPyg, input.amountBrl);
    if (!rate) {
      throw new Error('Não foi possível calcular a cotação da conversão.');
    }

    const store = this.readStore();
    const now = new Date().toISOString();
    const cleanPyg = Math.round(input.amountPyg);
    const cleanBrl = Number(input.amountBrl.toFixed(2));
    const isPygToBrl = input.direction === 'pyg_to_brl';

    const movement: CashMovement = {
      id: makeId(),
      movementDate: input.movementDate || getLocalTodayIso(),
      movementType: 'exchange',
      deltaPyg: isPygToBrl ? -cleanPyg : cleanPyg,
      deltaBrl: isPygToBrl ? cleanBrl : -cleanBrl,
      exchangeRate: rate,
      description:
        input.description?.trim() ||
        (isPygToBrl ? 'Conversão Gs. → R$' : 'Conversão R$ → Gs.'),
      saleId: null,
      purchaseOrderId: null,
      createdByEmail: this.getActiveUserEmail(),
      createdAt: now,
    };

    this.writeStore({
      ...store,
      cashMovements: [movement, ...store.cashMovements],
    });
  }

  async createManualCashMovement(input: CreateManualCashMovementInput): Promise<void> {
    if (input.amount <= 0) {
      throw new Error('Valor deve ser maior que zero.');
    }

    const store = this.readStore();
    const now = new Date().toISOString();
    const sign = input.movementType === 'manual_in' ? 1 : -1;

    const movement: CashMovement = {
      id: makeId(),
      movementDate: input.movementDate || getLocalTodayIso(),
      movementType: input.movementType,
      deltaBrl: input.currency === 'BRL' ? Number((input.amount * sign).toFixed(2)) : 0,
      deltaPyg: input.currency === 'PYG' ? Math.round(input.amount) * sign : 0,
      exchangeRate: null,
      description: input.description.trim() || 'Movimento manual',
      saleId: null,
      purchaseOrderId: null,
      createdByEmail: this.getActiveUserEmail(),
      createdAt: now,
    };

    this.writeStore({
      ...store,
      cashMovements: [movement, ...store.cashMovements],
    });
  }

  async deleteCashMovement(movementId: string): Promise<void> {
    const store = this.readStore();
    const target = store.cashMovements.find((m) => m.id === movementId);
    if (!target) {
      throw new Error('Movimentação não encontrada.');
    }
    if (target.movementType === 'sale_in' || target.movementType === 'purchase_out') {
      throw new Error(
        'Movimentações vinculadas a vendas ou compras devem ser estornadas na origem.'
      );
    }

    this.writeStore({
      ...store,
      cashMovements: store.cashMovements.filter((m) => m.id !== movementId),
    });
  }

  async createCreditAccount(input: CreateCreditAccountInput): Promise<void> {
    if (!input.customerName.trim()) {
      throw new Error('Informe o nome do cliente.');
    }

    const schedule = generateInstallmentSchedule({
      totalAmount: input.totalAmount,
      downPayment: input.downPayment,
      installmentsCount: input.installmentsCount,
      firstDueDate: input.firstDueDate,
      intervalDays: input.intervalDays,
      currency: input.currency,
    });

    const store = this.readStore();
    const now = new Date().toISOString();
    const accountId = makeId();
    const saleDate = input.saleDate || getLocalTodayIso();

    let nextProducts = [...store.products];
    let totalCostPyg = 0;

    if (input.items && input.items.length > 0) {
      for (const line of input.items) {
        const idx = nextProducts.findIndex((p) => p.id === line.productId);
        if (idx === -1) {
          throw new Error('Produto não encontrado no estoque.');
        }
        const product = nextProducts[idx];
        if (input.deductStock) {
          if (product.stockQty < line.quantity) {
            throw new Error(
              `Estoque insuficiente para "${product.name}": disponível ${product.stockQty}, solicitado ${line.quantity}.`
            );
          }
          nextProducts = nextProducts.map((p, i) =>
            i === idx ? { ...p, stockQty: p.stockQty - line.quantity, updatedAt: now } : p
          );
        }
        totalCostPyg += product.realUnitCostPyg * line.quantity;
      }
    }

    const installments: CreditInstallment[] = schedule.map((item) => ({
      id: makeId(),
      creditAccountId: accountId,
      installmentNumber: item.installmentNumber,
      dueDate: item.dueDate,
      amount: item.amount,
      status: 'pending',
      paidAt: null,
      cashMovementId: null,
    }));

    const account: CreditAccount = {
      id: accountId,
      customerName: input.customerName.trim(),
      customerPhone: input.customerPhone?.trim() || undefined,
      description: input.description.trim() || 'Venda parcelada',
      saleDate,
      currency: input.currency,
      exchangeRate: input.exchangeRate ?? null,
      totalAmount:
        input.currency === 'PYG'
          ? Math.round(input.totalAmount)
          : Number(input.totalAmount.toFixed(2)),
      downPayment:
        input.currency === 'PYG'
          ? Math.round(input.downPayment)
          : Number(input.downPayment.toFixed(2)),
      installmentsCount: input.installmentsCount,
      alertDaysBefore: Math.max(0, Math.round(input.alertDaysBefore)),
      totalCostPyg,
      notes: input.notes?.trim() || undefined,
      createdAt: now,
      installments,
    };

    const nextMovements =
      input.downPayment > 0
        ? [
            {
              id: makeId(),
              movementDate: saleDate,
              movementType: 'sale_in' as const,
              deltaBrl:
                input.currency === 'BRL' ? Number(input.downPayment.toFixed(2)) : 0,
              deltaPyg: input.currency === 'PYG' ? Math.round(input.downPayment) : 0,
              exchangeRate: input.exchangeRate ?? null,
              description: `Entrada crédito: ${account.customerName}`,
              saleId: null,
              purchaseOrderId: null,
              createdByEmail: this.getActiveUserEmail(),
              createdAt: now,
            },
            ...store.cashMovements,
          ]
        : store.cashMovements;

    this.writeStore({
      ...store,
      products: nextProducts,
      cashMovements: nextMovements,
      creditAccounts: [account, ...store.creditAccounts],
    });
  }

  async payCreditInstallment(
    installmentId: string,
    paidDate: string,
    addToCash: boolean = true
  ): Promise<void> {
    const store = this.readStore();
    const now = new Date().toISOString();
    const cleanPaidDate = paidDate || getLocalTodayIso();

    let foundAccount: CreditAccount | undefined;
    let foundInstallment: CreditInstallment | undefined;

    for (const acc of store.creditAccounts) {
      const inst = acc.installments.find((i) => i.id === installmentId);
      if (inst) {
        foundAccount = acc;
        foundInstallment = inst;
        break;
      }
    }

    if (!foundAccount || !foundInstallment) {
      throw new Error('Parcela não encontrada.');
    }
    if (foundInstallment.status === 'paid') {
      throw new Error('Esta parcela já está paga.');
    }

    let cashMovementId: string | null = null;
    let nextMovements = [...store.cashMovements];

    if (addToCash) {
      cashMovementId = makeId();
      nextMovements = [
        {
          id: cashMovementId,
          movementDate: cleanPaidDate,
          movementType: 'sale_in',
          deltaBrl:
            foundAccount.currency === 'BRL'
              ? Number(foundInstallment.amount.toFixed(2))
              : 0,
          deltaPyg:
            foundAccount.currency === 'PYG' ? Math.round(foundInstallment.amount) : 0,
          exchangeRate: foundAccount.exchangeRate ?? null,
          description: `Parcela ${foundInstallment.installmentNumber}/${foundAccount.installmentsCount} — ${foundAccount.customerName}`,
          saleId: null,
          purchaseOrderId: null,
          createdByEmail: this.getActiveUserEmail(),
          createdAt: now,
        },
        ...nextMovements,
      ];
    }

    const nextAccounts = store.creditAccounts.map((acc) => {
      if (acc.id !== foundAccount.id) return acc;
      return {
        ...acc,
        installments: acc.installments.map((inst) =>
          inst.id === installmentId
            ? {
                ...inst,
                status: 'paid' as const,
                paidAt: cleanPaidDate,
                cashMovementId,
              }
            : inst
        ),
      };
    });

    this.writeStore({
      ...store,
      cashMovements: nextMovements,
      creditAccounts: nextAccounts,
    });
  }

  async unpayCreditInstallment(installmentId: string): Promise<void> {
    const store = this.readStore();
    let cashIdToRemove: string | null = null;

    const nextAccounts = store.creditAccounts.map((acc) => ({
      ...acc,
      installments: acc.installments.map((inst) => {
        if (inst.id !== installmentId) return inst;
        cashIdToRemove = inst.cashMovementId ?? null;
        return {
          ...inst,
          status: 'pending' as const,
          paidAt: null,
          cashMovementId: null,
        };
      }),
    }));

    const nextMovements = cashIdToRemove
      ? store.cashMovements.filter((m) => m.id !== cashIdToRemove)
      : store.cashMovements;

    this.writeStore({
      ...store,
      cashMovements: nextMovements,
      creditAccounts: nextAccounts,
    });
  }

  async deleteCreditAccount(accountId: string): Promise<void> {
    const store = this.readStore();
    const target = store.creditAccounts.find((a) => a.id === accountId);
    if (!target) {
      throw new Error('Parcelamento não encontrado.');
    }

    const cashIds = new Set(
      target.installments
        .map((i) => i.cashMovementId)
        .filter((id): id is string => Boolean(id))
    );

    this.writeStore({
      ...store,
      cashMovements: store.cashMovements.filter((m) => !cashIds.has(m.id)),
      creditAccounts: store.creditAccounts.filter((a) => a.id !== accountId),
    });
  }

  async createSavedQuote(input: CreateSavedQuoteInput): Promise<void> {
    if (input.items.length === 0) {
      throw new Error('Adicione ao menos um produto ao orçamento para salvar.');
    }

    const store = this.readStore();
    const quote: SavedQuote = {
      id: makeId(),
      customerName: input.customerName?.trim() || undefined,
      quoteDate: input.quoteDate || getLocalTodayIso(),
      exchangeRate:
        input.exchangeRate != null && input.exchangeRate > 0 ? input.exchangeRate : null,
      totalCostPyg: Math.round(input.totalCostPyg),
      totalPricePyg: Math.round(input.totalPricePyg),
      items: input.items.map((item) => ({ ...item })),
      notes: input.notes?.trim() || undefined,
      createdAt: new Date().toISOString(),
    };

    this.writeStore({
      ...store,
      savedQuotes: [quote, ...(store.savedQuotes ?? [])],
    });
  }

  async deleteSavedQuote(quoteId: string): Promise<void> {
    const store = this.readStore();
    this.writeStore({
      ...store,
      savedQuotes: (store.savedQuotes ?? []).filter((q) => q.id !== quoteId),
    });
  }

  async uploadProductImage(productId: string, file: File): Promise<ProductImage> {
    const store = this.readStore();
    const product = store.products.find((p) => p.id === productId);
    if (!product) {
      throw new Error('Produto não encontrado.');
    }

    const currentImages = Array.isArray(product.images) ? product.images : [];
    if (currentImages.length >= MAX_PRODUCT_IMAGES) {
      throw new Error(`Limite máximo de ${MAX_PRODUCT_IMAGES} fotos por produto atingido.`);
    }

    const compressed = await compressImageFile(file);
    const dataUrl = await blobToDataUrl(compressed.blob);
    const imageId = makeId();
    const newImage: ProductImage = {
      id: imageId,
      productId,
      storagePath: `${productId}/${imageId}.${compressed.extension}`,
      url: dataUrl,
      sortOrder: currentImages.length,
      createdAt: new Date().toISOString(),
    };

    const nextProducts = store.products.map((p) =>
      p.id === productId
        ? {
            ...p,
            images: [...currentImages, newImage],
            updatedAt: new Date().toISOString(),
          }
        : p
    );

    this.writeStore({
      ...store,
      products: nextProducts,
    });

    return newImage;
  }

  async deleteProductImage(productId: string, imageId: string): Promise<void> {
    const store = this.readStore();
    const product = store.products.find((p) => p.id === productId);
    if (!product) {
      throw new Error('Produto não encontrado.');
    }

    const remaining = (product.images ?? [])
      .filter((img) => img.id !== imageId)
      .map((img, idx) => ({ ...img, sortOrder: idx }));

    const nextProducts = store.products.map((p) =>
      p.id === productId
        ? {
            ...p,
            images: remaining,
            updatedAt: new Date().toISOString(),
          }
        : p
    );

    this.writeStore({
      ...store,
      products: nextProducts,
    });
  }

  async setPrimaryProductImage(productId: string, imageId: string): Promise<void> {
    const store = this.readStore();
    const product = store.products.find((p) => p.id === productId);
    if (!product) {
      throw new Error('Produto não encontrado.');
    }

    const current = product.images ?? [];
    const target = current.find((img) => img.id === imageId);
    if (!target) {
      throw new Error('Foto não encontrada.');
    }

    const reordered = [target, ...current.filter((img) => img.id !== imageId)].map((img, idx) => ({
      ...img,
      sortOrder: idx,
    }));

    const nextProducts = store.products.map((p) =>
      p.id === productId
        ? {
            ...p,
            images: reordered,
            updatedAt: new Date().toISOString(),
          }
        : p
    );

    this.writeStore({
      ...store,
      products: nextProducts,
    });
  }

  async updateProductDefaultProfit(productId: string, profitPercent: number | null): Promise<void> {
    if (profitPercent !== null && (!Number.isFinite(profitPercent) || profitPercent < 0 || profitPercent >= 1000)) {
      throw new Error('Porcentagem de lucro inválida.');
    }

    const store = this.readStore();
    if (!store.products.some((p) => p.id === productId)) {
      throw new Error('Produto não encontrado.');
    }

    const cleanValue = profitPercent === null ? null : Number(profitPercent.toFixed(2));
    const nextProducts = store.products.map((p) =>
      p.id === productId
        ? {
            ...p,
            defaultProfitPercent: cleanValue,
            updatedAt: new Date().toISOString(),
          }
        : p
    );

    this.writeStore({
      ...store,
      products: nextProducts,
    });
  }

  async renameProduct(productId: string, nextName: string): Promise<void> {
    const cleanName = nextName.trim().replace(/\s+/g, ' ');
    if (!cleanName) {
      throw new Error('Informe um nome válido para o produto.');
    }

    const store = this.readStore();
    if (!store.products.some((p) => p.id === productId)) {
      throw new Error('Produto não encontrado.');
    }

    const norm = normalizeProductName(cleanName);
    if (store.products.some((p) => p.id !== productId && p.normalizedName === norm)) {
      throw new Error('Já existe outro produto cadastrado com esse nome.');
    }

    const now = new Date().toISOString();
    this.writeStore({
      ...store,
      products: store.products.map((p) =>
        p.id === productId
          ? { ...p, name: cleanName, normalizedName: norm, updatedAt: now }
          : p
      ),
      purchaseOrders: store.purchaseOrders.map((order) => ({
        ...order,
        items: order.items.map((item) =>
          item.productId === productId ? { ...item, productName: cleanName } : item
        ),
      })),
      sales: store.sales.map((sale) => ({
        ...sale,
        items: sale.items.map((item) =>
          item.productId === productId ? { ...item, productName: cleanName } : item
        ),
      })),
    });
  }
}
