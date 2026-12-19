import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { summarizeCreditAlerts, type CreditAlertSummary } from '../domain/credit';
import { DEFAULT_APP_SETTINGS } from '../domain/pricing';
import { MAX_PRODUCT_IMAGES } from '../domain/productImages';
import { dataRepository } from '../services';
import type { DataRepository } from '../services/repository';
import type {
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
  Product,
  PurchaseOrder,
  Sale,
  SavedQuote,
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
  creditAccounts: CreditAccount[];
  creditSummary: CreditAlertSummary;
  savedQuotes: SavedQuote[];
  toast: ToastMessage | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshData: () => Promise<void>;
  saveSettings: (next: AppSettings) => Promise<void>;
  submitPurchaseOrder: (input: CreatePurchaseOrderInput) => Promise<void>;
  editPurchaseOrder: (orderId: string, input: CreatePurchaseOrderInput) => Promise<void>;
  submitSale: (input: CreateSaleInput) => Promise<void>;
  editSale: (saleId: string, input: CreateSaleInput) => Promise<void>;
  removeSale: (saleId: string) => Promise<void>;
  submitCashExchange: (input: CreateCashExchangeInput) => Promise<void>;
  submitManualCashMovement: (input: CreateManualCashMovementInput) => Promise<void>;
  removeCashMovement: (movementId: string) => Promise<void>;
  submitCreditAccount: (input: CreateCreditAccountInput) => Promise<void>;
  markInstallmentPaid: (
    installmentId: string,
    paidDate: string,
    addToCash?: boolean
  ) => Promise<void>;
  revertInstallmentPaid: (installmentId: string) => Promise<void>;
  removeCreditAccount: (accountId: string) => Promise<void>;
  saveQuote: (input: CreateSavedQuoteInput) => Promise<void>;
  removeSavedQuote: (quoteId: string) => Promise<void>;
  uploadProductImages: (productId: string, files: File[]) => Promise<void>;
  removeProductImage: (productId: string, imageId: string) => Promise<void>;
  makePrimaryProductImage: (productId: string, imageId: string) => Promise<void>;
  saveProductDefaultProfit: (productId: string, profitPercent: number | null) => Promise<void>;
  renameProduct: (productId: string, nextName: string) => Promise<void>;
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
  const [creditAccounts, setCreditAccounts] = useState<CreditAccount[]>([]);
  const [savedQuotes, setSavedQuotes] = useState<SavedQuote[]>([]);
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
      setCreditAccounts(bundle.creditAccounts);
      setSavedQuotes(bundle.savedQuotes);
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
        setCreditAccounts([]);
        setSavedQuotes([]);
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

  const editPurchaseOrder = useCallback(
    async (orderId: string, input: CreatePurchaseOrderInput) => {
      await repository.updatePurchaseOrder(orderId, input);
      await refreshData();
      showToast('Pedido de compra atualizado e custos recalculados!');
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

  const editSale = useCallback(
    async (saleId: string, input: CreateSaleInput) => {
      await repository.deleteSale(saleId);
      await repository.createSale(input);
      await refreshData();
      showToast('Venda atualizada, estoque e Caixa recalculados!');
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

  const submitCreditAccount = useCallback(
    async (input: CreateCreditAccountInput) => {
      await repository.createCreditAccount(input);
      await refreshData();
      showToast('Parcelamento salvo com alertas de vencimento!');
    },
    [repository, refreshData, showToast]
  );

  const markInstallmentPaid = useCallback(
    async (installmentId: string, paidDate: string, addToCash: boolean = true) => {
      await repository.payCreditInstallment(installmentId, paidDate, addToCash);
      await refreshData();
      showToast(
        addToCash
          ? 'Parcela recebida e lançada no Caixa!'
          : 'Parcela marcada como paga!'
      );
    },
    [repository, refreshData, showToast]
  );

  const revertInstallmentPaid = useCallback(
    async (installmentId: string) => {
      await repository.unpayCreditInstallment(installmentId);
      await refreshData();
      showToast('Pagamento da parcela estornado.', 'info');
    },
    [repository, refreshData, showToast]
  );

  const removeCreditAccount = useCallback(
    async (accountId: string) => {
      await repository.deleteCreditAccount(accountId);
      await refreshData();
      showToast('Parcelamento excluído.', 'info');
    },
    [repository, refreshData, showToast]
  );

  const saveQuote = useCallback(
    async (input: CreateSavedQuoteInput) => {
      await repository.createSavedQuote(input);
      await refreshData();
      showToast('Orçamento salvo! Você pode transformar em venda quando quiser.');
    },
    [repository, refreshData, showToast]
  );

  const removeSavedQuote = useCallback(
    async (quoteId: string) => {
      await repository.deleteSavedQuote(quoteId);
      await refreshData();
      showToast('Orçamento removido.', 'info');
    },
    [repository, refreshData, showToast]
  );

  const uploadProductImages = useCallback(
    async (productId: string, files: File[]) => {
      if (files.length === 0) return;

      const currentCount = products.find((p) => p.id === productId)?.images.length ?? 0;
      const availableSlots = Math.max(0, MAX_PRODUCT_IMAGES - currentCount);

      if (availableSlots === 0) {
        showToast(`Esse produto já tem o máximo de ${MAX_PRODUCT_IMAGES} fotos.`, 'error');
        return;
      }

      const filesToUpload = files.slice(0, availableSlots);
      for (const file of filesToUpload) {
        await repository.uploadProductImage(productId, file);
      }

      await refreshData();

      if (files.length > availableSlots) {
        showToast(
          `${filesToUpload.length} foto(s) enviada(s). Limite máximo é de ${MAX_PRODUCT_IMAGES} fotos por produto.`,
          'info'
        );
      } else {
        showToast(
          filesToUpload.length === 1
            ? 'Foto adicionada ao produto!'
            : `${filesToUpload.length} fotos adicionadas ao produto!`
        );
      }
    },
    [products, repository, refreshData, showToast]
  );

  const removeProductImage = useCallback(
    async (productId: string, imageId: string) => {
      await repository.deleteProductImage(productId, imageId);
      await refreshData();
      showToast('Foto removida do produto.', 'info');
    },
    [repository, refreshData, showToast]
  );

  const makePrimaryProductImage = useCallback(
    async (productId: string, imageId: string) => {
      await repository.setPrimaryProductImage(productId, imageId);
      await refreshData();
      showToast('Foto definida como capa do produto!');
    },
    [repository, refreshData, showToast]
  );

  const saveProductDefaultProfit = useCallback(
    async (productId: string, profitPercent: number | null) => {
      await repository.updateProductDefaultProfit(productId, profitPercent);
      await refreshData();
      showToast(
        profitPercent === null
          ? 'Produto voltou a usar a % padrão da Config.'
          : `Lucro fixo de +${profitPercent}% salvo neste produto!`
      );
    },
    [repository, refreshData, showToast]
  );

  const renameProduct = useCallback(
    async (productId: string, nextName: string) => {
      await repository.renameProduct(productId, nextName);
      await refreshData();
      showToast('Nome do produto atualizado!');
    },
    [repository, refreshData, showToast]
  );

  const creditSummary = useMemo(
    () => summarizeCreditAlerts(creditAccounts),
    [creditAccounts]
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
      creditAccounts,
      creditSummary,
      savedQuotes,
      toast,
      signIn,
      signOut,
      refreshData,
      saveSettings,
      submitPurchaseOrder,
      editPurchaseOrder,
      submitSale,
      editSale,
      removeSale,
      submitCashExchange,
      submitManualCashMovement,
      removeCashMovement,
      submitCreditAccount,
      markInstallmentPaid,
      revertInstallmentPaid,
      removeCreditAccount,
      saveQuote,
      removeSavedQuote,
      uploadProductImages,
      removeProductImage,
      makePrimaryProductImage,
      saveProductDefaultProfit,
      renameProduct,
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
      creditAccounts,
      creditSummary,
      savedQuotes,
      toast,
      signIn,
      signOut,
      refreshData,
      saveSettings,
      submitPurchaseOrder,
      editPurchaseOrder,
      submitSale,
      editSale,
      removeSale,
      submitCashExchange,
      submitManualCashMovement,
      removeCashMovement,
      submitCreditAccount,
      markInstallmentPaid,
      revertInstallmentPaid,
      removeCreditAccount,
      saveQuote,
      removeSavedQuote,
      uploadProductImages,
      removeProductImage,
      makePrimaryProductImage,
      saveProductDefaultProfit,
      renameProduct,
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
