export type AppTab = 'compras' | 'estoque' | 'vendas' | 'config';

export type PricingMode = 'markup' | 'margin';

export type RoundingStep = 5000 | 1000 | 1;

export interface AppSettings {
  profitPercent: number;
  pricingMode: PricingMode;
  roundingStep: RoundingStep;
  updatedAt?: string;
}

export interface Product {
  id: string;
  name: string;
  normalizedName: string;
  stockQty: number;
  realUnitCostPyg: number;
  createdAt: string;
  updatedAt: string;
}

export interface PurchaseItemDraft {
  id: string;
  productName: string;
  quantity: number;
  unitPriceBrl: number;
}

export interface PurchaseItemCalculated extends PurchaseItemDraft {
  lineSubtotalBrl: number;
  sharePercent: number;
  allocatedFreightBrl: number;
  realUnitCostBrl: number;
  realUnitCostPyg: number;
  suggestedPricePyg: number;
  unitProfitPyg: number;
}

export interface PurchaseOrderItem {
  id: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPriceBrl: number;
  sharePercent: number;
  allocatedFreightBrl: number;
  realUnitCostPyg: number;
}

export interface PurchaseOrder {
  id: string;
  purchaseDate: string;
  exchangeRate: number;
  freightBrl: number;
  merchandiseTotalBrl: number;
  totalCostPyg: number;
  notes?: string;
  createdAt: string;
  items: PurchaseOrderItem[];
}

export interface CreatePurchaseOrderInput {
  purchaseDate: string;
  exchangeRate: number;
  freightBrl: number;
  notes?: string;
  items: Array<{
    productName: string;
    quantity: number;
    unitPriceBrl: number;
  }>;
}

export type SaleType = 'single' | 'raffle';

export type RaffleInputMode = 'direct' | 'numbers';

export interface SaleItemInput {
  productId: string;
  quantity: number;
  unitReferencePricePyg: number;
  unitSoldPricePyg?: number | null;
}

export interface CreateSaleInput {
  saleDate: string;
  saleType: SaleType;
  title?: string;
  raffleInputMode?: RaffleInputMode | null;
  raffleNumbersQty?: number | null;
  raffleNumberPricePyg?: number | null;
  referenceRetailPyg: number;
  totalRevenuePyg: number;
  items: SaleItemInput[];
}

export interface SaleItem {
  id: string;
  productId: string;
  productName: string;
  quantity: number;
  unitCostPyg: number;
  unitReferencePricePyg: number;
  unitSoldPricePyg: number | null;
}

export interface Sale {
  id: string;
  saleDate: string;
  saleType: SaleType;
  title?: string;
  raffleInputMode?: RaffleInputMode | null;
  raffleNumbersQty?: number | null;
  raffleNumberPricePyg?: number | null;
  referenceRetailPyg: number;
  totalCostPyg: number;
  totalRevenuePyg: number;
  realProfitPyg: number;
  createdAt: string;
  items: SaleItem[];
}

export interface AuthUser {
  id: string;
  email: string;
}

export interface AppDataBundle {
  settings: AppSettings;
  products: Product[];
  purchaseOrders: PurchaseOrder[];
  sales: Sale[];
}
