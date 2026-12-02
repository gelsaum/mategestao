import { Plus, TrendingUp, Wallet, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { formatGs } from '../../domain/pricing';
import { SaleForm } from './SaleForm';
import { SaleHistoryCard } from './SaleHistoryCard';

type SaleFilter = 'all' | 'single' | 'raffle';

export function VendasTab() {
  const { sales, removeSale } = useApp();
  const [showForm, setShowForm] = useState(true);
  const [filter, setFilter] = useState<SaleFilter>('all');

  const kpis = useMemo(() => {
    const totalSoldPyg = sales.reduce((sum, s) => sum + s.totalRevenuePyg, 0);
    const totalProfitPyg = sales.reduce((sum, s) => sum + s.realProfitPyg, 0);
    return { totalSoldPyg, totalProfitPyg };
  }, [sales]);

  const filteredSales = useMemo(() => {
    if (filter === 'all') return sales;
    return sales.filter((s) => s.saleType === filter);
  }, [sales, filter]);

  return (
    <div className="space-y-4">
      {/* KPI Cards: Total Vendido e Lucro Real Acumulado */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="bg-white rounded-2xl border border-stone-200/90 shadow-xs p-3.5">
          <div className="flex items-center gap-1.5 text-stone-500 mb-1">
            <Wallet className="w-3.5 h-3.5 text-[#155E42]" />
            <span className="text-[11px] font-bold uppercase tracking-wide">Total Vendido</span>
          </div>
          <p className="text-base font-extrabold text-stone-900 tabular-nums">
            {formatGs(kpis.totalSoldPyg)}
          </p>
        </div>

        <div className="bg-emerald-900 rounded-2xl border border-emerald-800 shadow-xs p-3.5 text-white">
          <div className="flex items-center gap-1.5 text-emerald-200 mb-1">
            <TrendingUp className="w-3.5 h-3.5" />
            <span className="text-[11px] font-bold uppercase tracking-wide">Lucro Acumulado</span>
          </div>
          <p className="text-base font-extrabold tabular-nums">
            {formatGs(kpis.totalProfitPyg)}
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
              <Plus className="w-3.5 h-3.5 text-[#155E42]" />
              <span>Nova Venda / Sorteio</span>
            </>
          )}
        </button>
      </div>

      {showForm && <SaleForm onComplete={() => {}} />}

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
                    ? 'bg-[#155E42] text-white'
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
            Nenhuma venda ou sorteio registrado neste filtro.
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredSales.map((sale) => (
              <SaleHistoryCard key={sale.id} sale={sale} onDelete={removeSale} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
