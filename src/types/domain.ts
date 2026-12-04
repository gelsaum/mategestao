export type AppTab = 'compras' | 'estoque' | 'vendas' | 'caixa' | 'orcamento' | 'config';

export type PricingMode = 'markup' | 'margin';

export type PricingCostBasis = 'replacement' | 'average';

export type RoundingStep = 5000 | 1000 | 1;

export interface AppSettings {
  profitPercent: number;
  pricingMode: PricingMode;
  roundingStep: RoundingStep;
  costBasis?: PricingCostBasis;
  updatedAt?: string;
}

export interface ProductImage {
  id: string;
  productId: string;
  storagePath: string;
  url: string;
  sortOrder: number;
  createdAt: string;
}

export interface Product {
  id: string;
  name: string;
  normalizedName: string;
  stockQty: number;
  realUnitCostPyg: number;
  lastUnitCostPyg: number;
  defaultProfitPercent?: number | null;
  images: ProductImage[];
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
  deductFromCash?: boolean;
  items: Array<{
    productName: string;
    quantity: number;
    unitPriceBrl: number;
    defaultProfitPercent?: number | null;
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
  raffleNumbersBrlQty?: number | null;
  raffleNumberPriceBrl?: number | null;
  exchangeRate?: number | null;
  receivedPyg: number;
  receivedBrl: number;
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
  raffleNumbersBrlQty?: number | null;
  raffleNumberPriceBrl?: number | null;
  exchangeRate?: number | null;
  receivedPyg: number;
  receivedBrl: number;
  referenceRetailPyg: number;
  totalCostPyg: number;
  totalRevenuePyg: number;
  realProfitPyg: number;
  createdAt: string;
  items: SaleItem[];
}

export type CashMovementType =
  | 'sale_in'
  | 'purchase_out'
  | 'exchange'
  | 'manual_in'
  | 'manual_out';

export type CashExchangeDirection = 'pyg_to_brl' | 'brl_to_pyg';

export type CashCurrency = 'BRL' | 'PYG';

export interface CashMovement {
  id: string;
  movementDate: string;
  movementType: CashMovementType;
  deltaBrl: number;
  deltaPyg: number;
  exchangeRate?: number | null;
  description: string;
  saleId?: string | null;
  purchaseOrderId?: string | null;
  createdByEmail?: string | null;
  createdAt: string;
}

export interface CreateCashExchangeInput {
  movementDate: string;
  direction: CashExchangeDirection;
  amountPyg: number;
  amountBrl: number;
  description?: string;
}

export interface CreateManualCashMovementInput {
  movementDate: string;
  movementType: 'manual_in' | 'manual_out';
  currency: CashCurrency;
  amount: number;
  description: string;
}

export type CreditInstallmentStatus = 'pending' | 'paid';

export interface CreditInstallment {
  id: string;
  creditAccountId: string;
  installmentNumber: number;
  dueDate: string;
  amount: number;
  status: CreditInstallmentStatus;
  paidAt?: string | null;
  cashMovementId?: string | null;
}

export interface CreditAccount {
  id: string;
  customerName: string;
  customerPhone?: string;
  description: string;
  saleDate: string;
  currency: CashCurrency;
  exchangeRate?: number | null;
  totalAmount: number;
  downPayment: number;
  installmentsCount: number;
  alertDaysBefore: number;
  totalCostPyg: number;
  notes?: string;
  createdAt: string;
  installments: CreditInstallment[];
}

export interface CreateCreditAccountInput {
  customerName: string;
  customerPhone?: string;
  description: string;
  saleDate: string;
  currency: CashCurrency;
  exchangeRate?: number | null;
  totalAmount: number;
  downPayment: number;
  installmentsCount: number;
  firstDueDate: string;
  intervalDays: number;
  alertDaysBefore: number;
  notes?: string;
  items?: Array<{ productId: string; quantity: number }>;
  deductStock?: boolean;
}

export interface SavedQuoteItem {
  productId: string;
  productName: string;
  quantity: number;
  profitPercent: number;
  pricingMode: PricingMode;
  roundingStep: RoundingStep;
  unitCostPyg: number;
  unitPricePyg: number;
}

export interface SavedQuote {
  id: string;
  customerName?: string;
  quoteDate: string;
  exchangeRate?: number | null;
  totalCostPyg: number;
  totalPricePyg: number;
  items: SavedQuoteItem[];
  notes?: string;
  createdAt: string;
}

export interface CreateSavedQuoteInput {
  customerName?: string;
  quoteDate: string;
  exchangeRate?: number | null;
  totalCostPyg: number;
  totalPricePyg: number;
  items: SavedQuoteItem[];
  notes?: string;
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
  cashMovements: CashMovement[];
  creditAccounts: CreditAccount[];
  savedQuotes: SavedQuote[];
}
