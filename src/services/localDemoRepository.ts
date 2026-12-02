import {
  calculatePurchaseAllocation,
  calculateWeightedAverageCost,
  DEFAULT_APP_SETTINGS,
  normalizeProductName,
} from '../domain/pricing';
import type {
  AppDataBundle,
  AppSettings,
  AuthUser,
  CreatePurchaseOrderInput,
  CreateSaleInput,
  Product,
  PurchaseOrder,
  Sale,
} from '../types/domain';
import type { DataRepository } from './repository';

const STORAGE_KEY = 'mategestao_demo_v1';
const AUTH_KEY = 'mategestao_demo_user_v1';

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function createDemoSeedData(): AppDataBundle {
  const now = new Date().toISOString();
  const today = todayIso();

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
      createdAt: now,
      updatedAt: now,
    },
    {
      id: p2Id,
      name: 'Bomba Inox Bojo 23cm',
      normalizedName: normalizeProductName('Bomba Inox Bojo 23cm'),
      stockQty: 6,
      realUnitCostPyg: 38000,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: p3Id,
      name: 'Garrafa Térmica Inox 1L',
      normalizedName: normalizeProductName('Garrafa Térmica Inox 1L'),
      stockQty: 3,
      realUnitCostPyg: 145000,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: p4Id,
      name: 'Erva-Mate Tereré Menta & Limão 500g',
      normalizedName: normalizeProductName('Erva-Mate Tereré Menta & Limão 500g'),
      stockQty: 8,
      realUnitCostPyg: 22000,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: p5Id,
      name: 'Mateira Couro Sintético',
      normalizedName: normalizeProductName('Mateira Couro Sintético'),
      stockQty: 2,
      realUnitCostPyg: 112000,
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

  return {
    settings: { ...DEFAULT_APP_SETTINGS, updatedAt: now },
    products,
    purchaseOrders,
    sales,
  };
}

export class LocalDemoRepository implements DataRepository {
  readonly mode = 'demo' as const;
  private listeners = new Set<(user: AuthUser | null) => void>();

  private readStore(): AppDataBundle {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        return JSON.parse(raw) as AppDataBundle;
      }
    } catch {
      // Fallback to fresh seed data
    }
    const seed = createDemoSeedData();
    this.writeStore(seed);
    return seed;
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
    const orderItems = allocation.items.map((calcItem) => {
      const normName = normalizeProductName(calcItem.productName);
      const existingIndex = nextProducts.findIndex((p) => p.normalizedName === normName);

      let productId: string;
      if (existingIndex === -1) {
        productId = makeId();
        const created: Product = {
          id: productId,
          name: calcItem.productName.trim(),
          normalizedName: normName,
          stockQty: calcItem.quantity,
          realUnitCostPyg: calcItem.realUnitCostPyg,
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
      id: makeId(),
      purchaseDate: input.purchaseDate || todayIso(),
      exchangeRate: input.exchangeRate,
      freightBrl: input.freightBrl,
      merchandiseTotalBrl: allocation.merchandiseTotalBrl,
      totalCostPyg: allocation.totalCostPyg,
      notes: input.notes?.trim() || undefined,
      createdAt: now,
      items: orderItems,
    };

    this.writeStore({
      ...store,
      products: nextProducts,
      purchaseOrders: [newOrder, ...store.purchaseOrders],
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

    const newSale: Sale = {
      id: makeId(),
      saleDate: input.saleDate || todayIso(),
      saleType: input.saleType,
      title: input.title?.trim() || undefined,
      raffleInputMode: input.raffleInputMode ?? null,
      raffleNumbersQty: input.raffleNumbersQty ?? null,
      raffleNumberPricePyg: input.raffleNumberPricePyg ?? null,
      referenceRetailPyg: input.referenceRetailPyg,
      totalCostPyg,
      totalRevenuePyg: Math.round(input.totalRevenuePyg),
      realProfitPyg: Math.round(input.totalRevenuePyg) - totalCostPyg,
      createdAt: now,
      items: saleItems,
    };

    this.writeStore({
      ...store,
      products: nextProducts,
      sales: [newSale, ...store.sales],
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
    });
  }
}
