import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { DEFAULT_APP_SETTINGS } from '../domain/pricing';
import { dataRepository } from '../services';
import type { DataRepository } from '../services/repository';
import type {
  AppSettings,
  AuthUser,
  CashMovement,
  CreateCashExchangeInput,
  CreateManualCashMovementInput,
  CreatePurchaseOrderInput,
  CreateSaleInput,
  Product,
  PurchaseOrder,
  Sale,
} from '../types/domain';

export interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface AppContextValue {
  repoMode: 'supabase' | 'demo';
  user: AuthUser | null;
  authLoading: boolean;
  dataLoading: boolean;
  settings: AppSettings;
  products: Product[];
  purchaseOrders: PurchaseOrder[];
  sales: Sale[];
  cashMovements: CashMovement[];
  toast: ToastMessage | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshData: () => Promise<void>;
  saveSettings: (next: AppSettings) => Promise<void>;
  submitPurchaseOrder: (input: CreatePurchaseOrderInput) => Promise<void>;
  submitSale: (input: CreateSaleInput) => Promise<void>;
  removeSale: (saleId: string) => Promise<void>;
  submitCashExchange: (input: CreateCashExchangeInput) => Promise<void>;
  submitManualCashMovement: (input: CreateManualCashMovementInput) => Promise<void>;
  removeCashMovement: (movementId: string) => Promise<void>;
  showToast: (text: string, type?: ToastMessage['type']) => void;
  clearToast: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

interface AppProviderProps {
  children: ReactNode;
  repository?: DataRepository;
}

export function AppProvider({ children, repository = dataRepository }: AppProviderProps) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(false);

  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [products, setProducts] = useState<Product[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [cashMovements, setCashMovements] = useState<CashMovement[]>([]);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback((text: string, type: ToastMessage['type'] = 'success') => {
    setToast({ id: Date.now(), type, text });
  }, []);

  const clearToast = useCallback(() => {
    setToast(null);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      setToast(null);
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const refreshData = useCallback(async () => {
    setDataLoading(true);
    try {
      const bundle = await repository.loadAllData();
      setSettings(bundle.settings);
      setProducts(bundle.products);
      setPurchaseOrders(bundle.purchaseOrders);
      setSales(bundle.sales);
      setCashMovements(bundle.cashMovements);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro ao carregar dados.';
      showToast(message, 'error');
    } finally {
      setDataLoading(false);
    }
  }, [repository, showToast]);

  useEffect(() => {
    let active = true;

    repository
      .getCurrentUser()
      .then((currentUser) => {
        if (!active) return;
        setUser(currentUser);
        setAuthLoading(false);
        if (currentUser) {
          void refreshData();
        }
      })
      .catch(() => {
        if (active) {
          setAuthLoading(false);
        }
      });

    const unsubscribe = repository.onAuthStateChange((nextUser) => {
      if (!active) return;
      setUser(nextUser);
      if (nextUser) {
        void refreshData();
      } else {
        setProducts([]);
        setPurchaseOrders([]);
        setSales([]);
        setCashMovements([]);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [repository, refreshData]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const logged = await repository.signIn(email, password);
      setUser(logged);
      await refreshData();
    },
    [repository, refreshData]
  );

  const signOut = useCallback(async () => {
    await repository.signOut();
    setUser(null);
  }, [repository]);

  const saveSettings = useCallback(
    async (next: AppSettings) => {
      const saved = await repository.updateSettings(next);
      setSettings(saved);
      showToast('Parâmetros salvos e preços recalculados!');
    },
    [repository, showToast]
  );

  const submitPurchaseOrder = useCallback(
    async (input: CreatePurchaseOrderInput) => {
      await repository.createPurchaseOrder(input);
      await refreshData();
      showToast('Compra registrada e entrada lançada no estoque!');
    },
    [repository, refreshData, showToast]
  );

  const submitSale = useCallback(
    async (input: CreateSaleInput) => {
      await repository.createSale(input);
      await refreshData();
      showToast(
        input.saleType === 'raffle'
          ? 'Kit / Sorteio registrado no estoque e no Caixa!'
          : 'Venda registrada no estoque e no Caixa!'
      );
    },
    [repository, refreshData, showToast]
  );

  const removeSale = useCallback(
    async (saleId: string) => {
      await repository.deleteSale(saleId);
      await refreshData();
      showToast('Registro cancelado, estoque e Caixa estornados.', 'info');
    },
    [repository, refreshData, showToast]
  );

  const submitCashExchange = useCallback(
    async (input: CreateCashExchangeInput) => {
      await repository.createCashExchange(input);
      await refreshData();
      showToast('Conversão registrada no Caixa!');
    },
    [repository, refreshData, showToast]
  );

  const submitManualCashMovement = useCallback(
    async (input: CreateManualCashMovementInput) => {
      await repository.createManualCashMovement(input);
      await refreshData();
      showToast('Movimentação registrada no Caixa!');
    },
    [repository, refreshData, showToast]
  );

  const removeCashMovement = useCallback(
    async (movementId: string) => {
      await repository.deleteCashMovement(movementId);
      await refreshData();
      showToast('Movimentação removida do Caixa.', 'info');
    },
    [repository, refreshData, showToast]
  );

  const value = useMemo<AppContextValue>(
    () => ({
      repoMode: repository.mode,
      user,
      authLoading,
      dataLoading,
      settings,
      products,
      purchaseOrders,
      sales,
      cashMovements,
      toast,
      signIn,
      signOut,
      refreshData,
      saveSettings,
      submitPurchaseOrder,
      submitSale,
      removeSale,
      submitCashExchange,
      submitManualCashMovement,
      removeCashMovement,
      showToast,
      clearToast,
    }),
    [
      repository.mode,
      user,
      authLoading,
      dataLoading,
      settings,
      products,
      purchaseOrders,
      sales,
      cashMovements,
      toast,
      signIn,
      signOut,
      refreshData,
      saveSettings,
      submitPurchaseOrder,
      submitSale,
      removeSale,
      submitCashExchange,
      submitManualCashMovement,
      removeCashMovement,
      showToast,
      clearToast,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp deve ser usado dentro de AppProvider.');
  }
  return ctx;
}
