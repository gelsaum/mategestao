import type {
  AppDataBundle,
  AppSettings,
  AuthUser,
  CreateCashExchangeInput,
  CreateCreditAccountInput,
  CreateManualCashMovementInput,
  CreatePurchaseOrderInput,
  CreateSaleInput,
  CreateSavedQuoteInput,
  ProductImage,
} from '../types/domain';

export interface DataRepository {
  readonly mode: 'supabase' | 'demo';
  getCurrentUser(): Promise<AuthUser | null>;
  onAuthStateChange(callback: (user: AuthUser | null) => void): () => void;
  signIn(email: string, password: string): Promise<AuthUser>;
  signOut(): Promise<void>;
  loadAllData(): Promise<AppDataBundle>;
  updateSettings(settings: AppSettings): Promise<AppSettings>;
  createPurchaseOrder(input: CreatePurchaseOrderInput): Promise<void>;
  updatePurchaseOrder(orderId: string, input: CreatePurchaseOrderInput): Promise<void>;
  createSale(input: CreateSaleInput): Promise<void>;
  deleteSale(saleId: string): Promise<void>;
  createCashExchange(input: CreateCashExchangeInput): Promise<void>;
  createManualCashMovement(input: CreateManualCashMovementInput): Promise<void>;
  deleteCashMovement(movementId: string): Promise<void>;
  createCreditAccount(input: CreateCreditAccountInput): Promise<void>;
  payCreditInstallment(
    installmentId: string,
    paidDate: string,
    addToCash?: boolean
  ): Promise<void>;
  unpayCreditInstallment(installmentId: string): Promise<void>;
  deleteCreditAccount(accountId: string): Promise<void>;
  createSavedQuote(input: CreateSavedQuoteInput): Promise<void>;
  deleteSavedQuote(quoteId: string): Promise<void>;
  uploadProductImage(productId: string, file: File): Promise<ProductImage>;
  deleteProductImage(productId: string, imageId: string): Promise<void>;
  setPrimaryProductImage(productId: string, imageId: string): Promise<void>;
  updateProductDefaultProfit(productId: string, profitPercent: number | null): Promise<void>;
  renameProduct(productId: string, nextName: string): Promise<void>;
}
