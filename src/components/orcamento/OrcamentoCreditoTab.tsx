import { Calculator, CreditCard } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { CreditoView } from './CreditoView';
import { OrcamentoView, type QuotePrefillPayload } from './OrcamentoView';

export type OrcamentoSection = 'orcamento' | 'credito';

interface OrcamentoCreditoTabProps {
  requestedSection?: OrcamentoSection | null;
  onConsumedSectionRequest?: () => void;
}

export function OrcamentoCreditoTab({
  requestedSection,
  onConsumedSectionRequest,
}: OrcamentoCreditoTabProps) {
  const { creditSummary } = useApp();
  const [section, setSection] = useState<OrcamentoSection>(requestedSection ?? 'orcamento');
  const [creditPrefill, setCreditPrefill] = useState<QuotePrefillPayload | null>(null);

  useEffect(() => {
    if (!requestedSection) return;
    setSection(requestedSection);
    onConsumedSectionRequest?.();
  }, [requestedSection, onConsumedSectionRequest]);

  function handleSendToCredit(payload: QuotePrefillPayload) {
    setCreditPrefill(payload);
    setSection('credito');
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-stone-200/75">
        <button
          type="button"
          onClick={() => setSection('orcamento')}
          className={`h-10 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all ${
            section === 'orcamento'
              ? 'bg-white text-[#155E42] shadow-xs'
              : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          <Calculator className="w-4 h-4" />
          <span>Orçamento</span>
        </button>

        <button
          type="button"
          onClick={() => setSection('credito')}
          className={`h-10 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all ${
            section === 'credito'
              ? 'bg-white text-amber-900 shadow-xs'
              : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          <CreditCard className="w-4 h-4" />
          <span>Crédito</span>
          {creditSummary.activeAlertCount > 0 && (
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold text-white leading-none ${
                creditSummary.overdueCount > 0 ? 'bg-red-600' : 'bg-amber-600'
              }`}
            >
              {creditSummary.activeAlertCount}
            </span>
          )}
        </button>
      </div>

      {section === 'orcamento' ? (
        <OrcamentoView onSendToCredit={handleSendToCredit} />
      ) : (
        <CreditoView
          prefill={creditPrefill}
          onConsumePrefill={() => setCreditPrefill(null)}
        />
      )}
    </div>
  );
}
