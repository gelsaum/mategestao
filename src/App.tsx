import { Loader2 } from 'lucide-react';
import { useState } from 'react';
import { AuthScreen } from './components/auth/AuthScreen';
import { CaixaTab } from './components/caixa/CaixaTab';
import { ComprasTab } from './components/compras/ComprasTab';
import { ConfigTab } from './components/config/ConfigTab';
import { EstoqueTab } from './components/estoque/EstoqueTab';
import { AppShell } from './components/layout/AppShell';
import {
  OrcamentoCreditoTab,
  type OrcamentoSection,
} from './components/orcamento/OrcamentoCreditoTab';
import { VendasTab } from './components/vendas/VendasTab';
import { AppProvider, useApp } from './context/AppContext';
import type { DataRepository } from './services/repository';
import type { AppTab } from './types/domain';

function AppContent() {
  const { user, authLoading } = useApp();
  const [activeTab, setActiveTab] = useState<AppTab>('compras');
  const [orcamentoSection, setOrcamentoSection] = useState<OrcamentoSection | null>(null);

  if (authLoading) {
    return (
      <div className="min-h-dvh w-full bg-stone-200 flex justify-center">
        <div className="w-full max-w-[440px] min-h-dvh bg-[#F8F7F4] flex items-center justify-center">
          <div className="flex flex-col items-center gap-2 text-stone-600">
            <Loader2 className="w-7 h-7 animate-spin text-[#155E42]" />
            <span className="text-xs font-semibold">Carregando MateGestão...</span>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  function handleOpenCreditAlerts() {
    setOrcamentoSection('credito');
    setActiveTab('orcamento');
  }

  return (
    <AppShell
      activeTab={activeTab}
      onTabChange={setActiveTab}
      onOpenCreditAlerts={handleOpenCreditAlerts}
    >
      {activeTab === 'compras' && <ComprasTab />}
      {activeTab === 'estoque' && <EstoqueTab />}
      {activeTab === 'vendas' && <VendasTab />}
      {activeTab === 'caixa' && <CaixaTab />}
      {activeTab === 'orcamento' && (
        <OrcamentoCreditoTab
          requestedSection={orcamentoSection}
          onConsumedSectionRequest={() => setOrcamentoSection(null)}
        />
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
      <AppContent />
    </AppProvider>
  );
}

export default App;
