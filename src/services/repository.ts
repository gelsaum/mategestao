import type {
  AppDataBundle,
  AppSettings,
  AuthUser,
  CreatePurchaseOrderInput,
  CreateSaleInput,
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
  createSale(input: CreateSaleInput): Promise<void>;
  deleteSale(saleId: string): Promise<void>;
}
