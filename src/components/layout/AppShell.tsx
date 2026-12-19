import {
  BellRing,
  Calculator,
  ChevronRight,
  Cloud,
  HardDrive,
  LogOut,
  Package,
  RefreshCw,
  ShoppingBag,
  SlidersHorizontal,
  Ticket,
  Wallet,
  X,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useApp } from '../../context/AppContext';
import { useConfirm } from '../../context/ConfirmContext';
import type { AppTab } from '../../types/domain';

interface AppShellProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  onOpenCreditAlerts: () => void;
  children: ReactNode;
}

const TAB_ITEMS: Array<{
  id: AppTab;
  label: string;
  title: string;
  icon: typeof ShoppingBag;
}> = [
  { id: 'compras', label: 'Compras', title: 'Compras (R$ → Gs.)', icon: ShoppingBag },
  { id: 'estoque', label: 'Estoque', title: 'Estoque & Custos', icon: Package },
  { id: 'vendas', label: 'Vendas', title: 'Vendas & Sorteios', icon: Ticket },
  { id: 'caixa', label: 'Caixa', title: 'Caixa (R$ & Gs.)', icon: Wallet },
  { id: 'orcamento', label: 'Orçam.', title: 'Simulador de Orçamento', icon: Calculator },
  { id: 'config', label: 'Config', title: 'Precificação Global', icon: SlidersHorizontal },
];

export function AppShell({
  activeTab,
  onTabChange,
  onOpenCreditAlerts,
  children,
}: AppShellProps) {
  const {
    repoMode,
    user,
    dataLoading,
    creditSummary,
    toast,
    clearToast,
    refreshData,
    signOut,
  } = useApp();
  const confirm = useConfirm();
  const currentTab = TAB_ITEMS.find((t) => t.id === activeTab) ?? TAB_ITEMS[0];

  const hasOverdue = creditSummary.overdueCount > 0;
  const showBanner = creditSummary.activeAlertCount > 0 && activeTab !== 'vendas';

  return (
    <div className="min-h-dvh w-full bg-[#EFE8DC] flex justify-center">
      <div className="w-full max-w-[440px] min-h-dvh bg-[#FAF5EC] sm:shadow-2xl sm:border-x sm:border-stone-300/60 flex flex-col relative">
        {/* Top Header */}
        <header className="sticky top-0 z-30 h-14 px-4 bg-[#4A6128] border-b-2 border-lilac-300/75 text-white flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/logo.png"
              alt="Ateliê do Mate"
              className="w-10 h-10 rounded-full object-cover bg-[#FAF5EC] ring-2 ring-lilac-200/80 shadow-xs shrink-0"
            />
            <div className="min-w-0">
              <p className="text-[11px] uppercase tracking-wider text-lilac-100 font-semibold leading-none">
                Ateliê do Mate
              </p>
              <h1 className="text-sm font-bold truncate leading-tight mt-0.5">
                {currentTab.title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-lilac-200/20 text-lilac-50 border border-lilac-200/30"
              title={repoMode === 'supabase' ? 'Sincronizado na nuvem' : 'Modo Demo Local'}
            >
              {repoMode === 'supabase' ? (
                <>
                  <Cloud className="w-3 h-3" />
                  <span>Nuvem</span>
                </>
              ) : (
                <>
                  <HardDrive className="w-3 h-3" />
                  <span>Demo</span>
                </>
              )}
            </span>

            <button
              type="button"
              onClick={() => void refreshData()}
              disabled={dataLoading}
              aria-label="Atualizar dados"
              className="p-2 rounded-lg hover:bg-white/15 active:bg-white/25 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${dataLoading ? 'animate-spin' : ''}`} />
            </button>

            {user && (
              <button
                type="button"
                onClick={async () => {
                  const ok = await confirm({
                    title: 'Sair da conta?',
                    message: 'Tem certeza que deseja sair da sua conta?',
                    confirmLabel: 'Sim, sair',
                    variant: 'danger',
                  });
                  if (ok) void signOut();
                }}
                aria-label="Sair"
                title={`Sair (${user.email})`}
                className="p-2 rounded-lg hover:bg-white/15 active:bg-white/25 transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </header>

        {/* Global Alert Banner for Upcoming / Overdue Credit Installments */}
        {showBanner && (
          <button
            type="button"
            onClick={onOpenCreditAlerts}
            className={`w-full px-3.5 py-2 flex items-center justify-between gap-2 text-left text-xs font-bold border-b transition-colors ${
              hasOverdue
                ? 'bg-red-50 text-red-900 border-red-200 hover:bg-red-100/80'
                : 'bg-lilac-50 text-lilac-950 border-lilac-200 hover:bg-lilac-100/80'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <BellRing
                className={`w-4 h-4 shrink-0 ${
                  hasOverdue ? 'text-red-600' : 'text-lilac-600'
                }`}
              />
              <span className="truncate">
                {creditSummary.activeAlertCount === 1
                  ? '1 parcela próxima ou vencida'
                  : `${creditSummary.activeAlertCount} parcelas próximas ou vencidas`}
              </span>
            </div>
            <span className="inline-flex items-center gap-0.5 text-[11px] underline shrink-0">
              Ver Prestações
              <ChevronRight className="w-3.5 h-3.5" />
            </span>
          </button>
        )}

        {/* Floating Toast inside 440px shell */}
        {toast && (
          <div className="sticky top-16 z-40 px-3 pt-2 pointer-events-none">
            <div
              role="status"
              className={`pointer-events-auto flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl shadow-lg text-xs font-semibold border ${
                toast.type === 'error'
                  ? 'bg-red-50 text-red-900 border-red-200'
                  : toast.type === 'info'
                    ? 'bg-lilac-50 text-lilac-900 border-lilac-200'
                    : 'bg-emerald-900 text-white border-emerald-800'
              }`}
            >
              <span>{toast.text}</span>
              <button
                type="button"
                onClick={clearToast}
                aria-label="Fechar aviso"
                className="p-0.5 rounded hover:opacity-75"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Main Scrollable Content */}
        <main className="flex-1 px-3.5 pt-3.5 pb-24 overflow-y-auto">{children}</main>

        {/* Fixed Bottom 6-Tab Navigation */}
        <nav
          aria-label="Navegação principal"
          className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[440px] z-30 bg-white/95 backdrop-blur border-t border-stone-200 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_rgba(0,0,0,0.05)]"
        >
          <div className="grid grid-cols-6 h-16">
            {TAB_ITEMS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              const badgeCount = tab.id === 'vendas' ? creditSummary.activeAlertCount : 0;

              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onTabChange(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition-colors relative ${
                    isActive
                      ? 'text-[#4A6128]'
                      : 'text-stone-500 hover:text-stone-800 active:text-stone-900'
                  }`}
                >
                  {isActive && (
                    <span className="absolute top-0 inset-x-2 h-0.5 rounded-b-full bg-lilac-400" />
                  )}
                  <div className="relative">
                    <Icon className={`w-[18px] h-[18px] ${isActive ? 'stroke-[2.3]' : 'stroke-[1.8]'}`} />
                    {badgeCount > 0 && (
                      <span
                        aria-label={`${badgeCount} alertas de vencimento`}
                        className={`absolute -top-1.5 -right-2 min-w-[15px] h-[15px] px-1 rounded-full text-[9px] font-extrabold text-white flex items-center justify-center leading-none ${
                          hasOverdue ? 'bg-red-600' : 'bg-lilac-600'
                        }`}
                      >
                        {badgeCount}
                      </span>
                    )}
                  </div>
                  <span className="truncate max-w-full px-0.5">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
