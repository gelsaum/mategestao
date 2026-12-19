import { Loader2 } from 'lucide-react';
import { useState } from 'react';
import { AuthScreen } from './components/auth/AuthScreen';
import { CaixaTab } from './components/caixa/CaixaTab';
import { ComprasTab } from './components/compras/ComprasTab';
import { ConfigTab } from './components/config/ConfigTab';
import { EstoqueTab } from './components/estoque/EstoqueTab';
import { AppShell } from './components/layout/AppShell';
import {
  OrcamentoView,
  type QuotePrefillPayload,
} from './components/orcamento/OrcamentoView';
import { VendasTab, type VendasSection } from './components/vendas/VendasTab';
import { AppProvider, useApp } from './context/AppContext';
import { ConfirmProvider } from './context/ConfirmContext';
import type { DataRepository } from './services/repository';
import type { AppTab } from './types/domain';

function AppContent() {
  const { user, authLoading } = useApp();
  const [activeTab, setActiveTab] = useState<AppTab>('compras');
  const [vendasSection, setVendasSection] = useState<VendasSection | null>(null);
  const [creditPrefill, setCreditPrefill] = useState<QuotePrefillPayload | null>(null);

  if (authLoading) {
    return (
      <div className="min-h-dvh w-full bg-[#EFE8DC] flex justify-center">
        <div className="w-full max-w-[440px] min-h-dvh bg-[#FAF5EC] flex items-center justify-center">
          <div className="flex flex-col items-center gap-2 text-stone-600">
            <Loader2 className="w-7 h-7 animate-spin text-[#4A6128]" />
            <span className="text-xs font-semibold">Carregando Ateliê do Mate...</span>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  function handleOpenCreditAlerts() {
    setVendasSection('prestacoes');
    setActiveTab('vendas');
  }

  function handleSendToCredit(payload: QuotePrefillPayload) {
    setCreditPrefill(payload);
    setVendasSection('vendas');
    setActiveTab('vendas');
  }

  return (
    <AppShell
      activeTab={activeTab}
      onTabChange={setActiveTab}
      onOpenCreditAlerts={handleOpenCreditAlerts}
    >
      {activeTab === 'compras' && <ComprasTab />}
      {activeTab === 'estoque' && <EstoqueTab />}
      {activeTab === 'vendas' && (
        <VendasTab
          requestedSection={vendasSection}
          onConsumedSectionRequest={() => setVendasSection(null)}
          creditPrefill={creditPrefill}
          onConsumeCreditPrefill={() => setCreditPrefill(null)}
        />
      )}
      {activeTab === 'caixa' && <CaixaTab />}
      {activeTab === 'orcamento' && (
        <OrcamentoView onSendToSale={handleSendToCredit} />
      )}
      {activeTab === 'config' && <ConfigTab />}
    </AppShell>
  );
}

interface AppProps {
  repository?: DataRepository;
}

export function App({ repository }: AppProps) {
  return (
    <AppProvider repository={repository}>
      <ConfirmProvider>
        <AppContent />
      </ConfirmProvider>
    </AppProvider>
  );
}

export default App;
