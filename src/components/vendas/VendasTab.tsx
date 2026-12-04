import { Calendar, CreditCard, Plus, Ticket, TrendingUp, Wallet, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  formatBrl,
  formatGs,
  getCurrentMonthStartIso,
  getDaysAgoIso,
  getLocalTodayIso,
  isDateInRange,
} from '../../domain/pricing';
import type { Sale } from '../../types/domain';
import { CreditoView } from '../orcamento/CreditoView';
import type { QuotePrefillPayload } from '../orcamento/OrcamentoView';
import { SaleForm } from './SaleForm';
import { SaleHistoryCard } from './SaleHistoryCard';

type SaleFilter = 'all' | 'single' | 'raffle';
type PeriodPreset = 'month' | '7d' | '30d' | 'all' | 'custom';
export type VendasSection = 'vendas' | 'prestacoes';

interface VendasTabProps {
  requestedSection?: VendasSection | null;
  onConsumedSectionRequest?: () => void;
  creditPrefill?: QuotePrefillPayload | null;
  onConsumeCreditPrefill?: () => void;
}

export function VendasTab({
  requestedSection,
  onConsumedSectionRequest,
  creditPrefill,
  onConsumeCreditPrefill,
}: VendasTabProps) {
  const { sales, creditSummary, removeSale } = useApp();
  const [section, setSection] = useState<VendasSection>(requestedSection ?? 'vendas');
  const [showForm, setShowForm] = useState(true);
  const [editingSale, setEditingSale] = useState<Sale | null>(null);
  const [filter, setFilter] = useState<SaleFilter>('all');

  const [periodPreset, setPeriodPreset] = useState<PeriodPreset>('month');
  const [startDate, setStartDate] = useState(getCurrentMonthStartIso);
  const [endDate, setEndDate] = useState(getLocalTodayIso);

  useEffect(() => {
    if (!requestedSection) return;
    setSection(requestedSection);
    onConsumedSectionRequest?.();
  }, [requestedSection, onConsumedSectionRequest]);

  useEffect(() => {
    if (!creditPrefill) return;
    setSection('vendas');
    setShowForm(true);
  }, [creditPrefill]);

  function applyPreset(preset: Exclude<PeriodPreset, 'custom'>) {
    setPeriodPreset(preset);
    const today = getLocalTodayIso();
    if (preset === 'month') {
      setStartDate(getCurrentMonthStartIso());
      setEndDate(today);
    } else if (preset === '7d') {
      setStartDate(getDaysAgoIso(6));
      setEndDate(today);
    } else if (preset === '30d') {
      setStartDate(getDaysAgoIso(29));
      setEndDate(today);
    } else {
      setStartDate('');
      setEndDate('');
    }
  }

  const periodSales = useMemo(() => {
    if (periodPreset === 'all' && !startDate && !endDate) {
      return sales;
    }
    return sales.filter((s) => isDateInRange(s.saleDate, startDate, endDate));
  }, [sales, periodPreset, startDate, endDate]);

  const kpis = useMemo(() => {
    const totalSoldPyg = periodSales.reduce((sum, s) => sum + s.totalRevenuePyg, 0);
    const totalProfitPyg = periodSales.reduce((sum, s) => sum + s.realProfitPyg, 0);
    const totalReceivedPyg = periodSales.reduce((sum, s) => sum + s.receivedPyg, 0);
    const totalReceivedBrl = periodSales.reduce((sum, s) => sum + s.receivedBrl, 0);
    return {
      totalSoldPyg,
      totalProfitPyg,
      totalReceivedPyg,
      totalReceivedBrl: Number(totalReceivedBrl.toFixed(2)),
      count: periodSales.length,
    };
  }, [periodSales]);

  const filteredSales = useMemo(() => {
    if (filter === 'all') return periodSales;
    return periodSales.filter((s) => s.saleType === filter);
  }, [periodSales, filter]);

  return (
    <div className="space-y-4">
      {/* Sub-abas: Vendas & Sorteios vs Prestações / Crédito */}
      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-stone-200/75">
        <button
          type="button"
          onClick={() => setSection('vendas')}
          className={`h-10 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all ${
            section === 'vendas'
              ? 'bg-white text-[#4A6128] shadow-xs'
              : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          <Ticket className="w-4 h-4" />
          <span>Vendas &amp; Sorteios</span>
        </button>

        <button
          type="button"
          onClick={() => setSection('prestacoes')}
          className={`h-10 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all ${
            section === 'prestacoes'
              ? 'bg-white text-lilac-700 shadow-xs'
              : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          <CreditCard className="w-4 h-4" />
          <span>Prestações</span>
          {creditSummary.activeAlertCount > 0 && (
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold text-white leading-none ${
                creditSummary.overdueCount > 0 ? 'bg-red-600' : 'bg-lilac-600'
              }`}
            >
              {creditSummary.activeAlertCount}
            </span>
          )}
        </button>
      </div>

      {section === 'prestacoes' ? (
        <CreditoView />
      ) : (
        <>
          {/* Filtro por Período */}
          <section className="bg-white rounded-2xl border border-stone-200/90 shadow-xs p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-stone-700">
                <Calendar className="w-3.5 h-3.5 text-[#4A6128]" />
                <span className="text-[11px] font-extrabold uppercase tracking-wider">
                  Período do Lucro
                </span>
              </div>

              <div className="flex items-center gap-1">
                {(
                  [
                    { id: 'month', label: 'Mês' },
                    { id: '7d', label: '7d' },
                    { id: '30d', label: '30d' },
                    { id: 'all', label: 'Tudo' },
                  ] as const
                ).map((btn) => (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => applyPreset(btn.id)}
                    className={`px-2 py-1 rounded-lg text-[10.5px] font-bold transition-colors ${
                      periodPreset === btn.id
                        ? 'bg-[#4A6128] text-white'
                        : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                    }`}
                  >
                    {btn.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor="vendas-period-start"
                  className="block text-[10px] font-semibold text-stone-500 mb-0.5"
                >
                  De
                </label>
                <input
                  id="vendas-period-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setPeriodPreset('custom');
                    setStartDate(e.target.value);
                  }}
                  className="w-full h-9 px-2.5 rounded-xl border border-stone-300 bg-stone-50/70 text-xs font-semibold text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#4A6128] focus:bg-white"
                />
              </div>
              <div>
                <label
                  htmlFor="vendas-period-end"
                  className="block text-[10px] font-semibold text-stone-500 mb-0.5"
                >
                  Até
                </label>
                <input
                  id="vendas-period-end"
                  type="date"
                  value={endDate}
                  onChange={(e) => {
                    setPeriodPreset('custom');
                    setEndDate(e.target.value);
                  }}
                  className="w-full h-9 px-2.5 rounded-xl border border-stone-300 bg-stone-50/70 text-xs font-semibold text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#4A6128] focus:bg-white"
                />
              </div>
            </div>
          </section>

          {/* KPI Cards: Total Vendido e Lucro Real do Período */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="bg-white rounded-2xl border border-stone-200/90 shadow-xs p-3.5">
              <div className="flex items-center gap-1.5 text-stone-500 mb-1">
                <Wallet className="w-3.5 h-3.5 text-[#4A6128]" />
                <span className="text-[11px] font-bold uppercase tracking-wide">
                  Total Vendido
                </span>
              </div>
              <p className="text-base font-extrabold text-stone-900 tabular-nums">
                {formatGs(kpis.totalSoldPyg)}
              </p>
              {kpis.totalReceivedBrl > 0 && (
                <p className="text-[10px] font-semibold text-stone-500 mt-0.5 tabular-nums">
                  {formatGs(kpis.totalReceivedPyg)} + {formatBrl(kpis.totalReceivedBrl)}
                </p>
              )}
            </div>

            <div className="bg-emerald-900 rounded-2xl border border-emerald-800 shadow-xs p-3.5 text-white">
              <div className="flex items-center gap-1.5 text-emerald-200 mb-1">
                <TrendingUp className="w-3.5 h-3.5" />
                <span className="text-[11px] font-bold uppercase tracking-wide">Lucro Real</span>
              </div>
              <p className="text-base font-extrabold tabular-nums">
                {formatGs(kpis.totalProfitPyg)}
              </p>
              <p className="text-[10px] text-emerald-200/80 mt-0.5 tabular-nums">
                {kpis.count}{' '}
                {kpis.count === 1 ? 'registro no período' : 'registros no período'}
              </p>
            </div>
          </div>

          {/* Toggle Nova Venda / Sorteio */}
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-stone-600 px-1">
              Lançamento
            </h2>
            <button
              type="button"
              onClick={() => setShowForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-white border border-stone-200 text-stone-800 hover:bg-stone-50 shadow-2xs"
            >
              {showForm ? (
                <>
                  <X className="w-3.5 h-3.5" />
                  <span>Recolher</span>
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5 text-[#4A6128]" />
                  <span>Nova Venda / Sorteio</span>
                </>
              )}
            </button>
          </div>

          {showForm && (
            <SaleForm
              creditPrefill={creditPrefill}
              onConsumeCreditPrefill={onConsumeCreditPrefill}
              editingSale={editingSale}
              onCancelEdit={() => setEditingSale(null)}
              onComplete={() => {
                setEditingSale(null);
              }}
            />
          )}

          {/* Histórico */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 px-1">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-stone-600">
                Histórico ({filteredSales.length})
              </h2>
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: 'all', label: 'Todos' },
                    { id: 'single', label: 'Avulsas' },
                    { id: 'raffle', label: 'Sorteios' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFilter(opt.id)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors ${
                      filter === opt.id
                        ? 'bg-[#4A6128] text-white'
                        : 'bg-white text-stone-600 border border-stone-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredSales.length === 0 ? (
              <div className="bg-white rounded-2xl border border-stone-200 p-6 text-center text-xs text-stone-500">
                Nenhuma venda ou sorteio registrado neste período/filtro.
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredSales.map((sale) => (
                  <SaleHistoryCard
                    key={sale.id}
                    sale={sale}
                    onEdit={(selectedSale) => {
                      setEditingSale(selectedSale);
                      setShowForm(true);
                      try {
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      } catch {
                        // Ignore in non-browser environments
                      }
                    }}
                    onDelete={(saleId) => {
                      if (editingSale?.id === saleId) {
                        setEditingSale(null);
                      }
                      return removeSale(saleId);
                    }}
                  />
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
