import { ChevronDown, ChevronUp, Pencil, RotateCcw, ShoppingCart, Ticket } from 'lucide-react';
import { useState } from 'react';
import { formatBrl, formatGs, formatRate } from '../../domain/pricing';
import type { Sale } from '../../types/domain';

interface SaleHistoryCardProps {
  sale: Sale;
  onEdit?: (sale: Sale) => void;
  onDelete: (saleId: string) => Promise<void>;
}

function formatDatePt(iso: string): string {
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

export function SaleHistoryCard({ sale, onEdit, onDelete }: SaleHistoryCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const isRaffle = sale.saleType === 'raffle';

  async function handleConfirmDelete() {
    setDeleting(true);
    try {
      await onDelete(sale.id);
    } finally {
      setDeleting(false);
      setConfirmingDelete(false);
    }
  }

  return (
    <article className="bg-white rounded-2xl border border-stone-200/90 shadow-xs overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full p-3.5 text-left flex items-center justify-between gap-2 hover:bg-stone-50/60 transition-colors"
      >
        <div className="flex items-start gap-2.5 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
              isRaffle ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-[#4A6128]'
            }`}
          >
            {isRaffle ? <Ticket className="w-4 h-4" /> : <ShoppingCart className="w-4 h-4" />}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  isRaffle
                    ? 'bg-amber-100 text-amber-900'
                    : 'bg-emerald-100 text-emerald-900'
                }`}
              >
                {isRaffle ? 'Kit / Sorteio' : 'Avulsa'}
              </span>
              <span className="text-[11px] font-semibold text-stone-500">
                {formatDatePt(sale.saleDate)}
              </span>
              {sale.exchangeRate != null && sale.exchangeRate > 0 && (
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-stone-100 text-stone-700 tabular-nums">
                  1 R$ = {formatRate(sale.exchangeRate)} Gs.
                </span>
              )}
            </div>

            <h3 className="text-xs font-extrabold text-stone-900 truncate mt-0.5">
              {sale.title || (isRaffle ? 'Sorteio de Kit' : 'Venda avulsa')}
            </h3>

            {isRaffle && sale.raffleInputMode === 'numbers' && (
              <p className="text-[10px] text-stone-500 tabular-nums">
                {sale.raffleNumbersQty && sale.raffleNumberPricePyg != null
                  ? `${sale.raffleNumbersQty}× ${formatGs(sale.raffleNumberPricePyg)}`
                  : ''}
                {sale.raffleNumbersQty && sale.raffleNumbersBrlQty ? ' + ' : ''}
                {sale.raffleNumbersBrlQty && sale.raffleNumberPriceBrl != null
                  ? `${sale.raffleNumbersBrlQty}× ${formatBrl(sale.raffleNumberPriceBrl)}`
                  : ''}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="text-right">
            <p className="text-xs font-extrabold text-stone-900 tabular-nums">
              {formatGs(sale.totalRevenuePyg)}
            </p>
            {sale.receivedBrl > 0 && (
              <p className="text-[10px] font-semibold text-stone-500 tabular-nums">
                {sale.receivedPyg > 0 ? `${formatGs(sale.receivedPyg)} + ` : ''}
                {formatBrl(sale.receivedBrl)}
              </p>
            )}
            <p
              className={`text-[11px] font-bold tabular-nums ${
                sale.realProfitPyg >= 0 ? 'text-[#4A6128]' : 'text-red-600'
              }`}
            >
              Lucro: {formatGs(sale.realProfitPyg)}
            </p>
          </div>
          {expanded ? (
            <ChevronUp className="w-4 h-4 text-stone-400" />
          ) : (
            <ChevronDown className="w-4 h-4 text-stone-400" />
          )}
        </div>
      </button>

      {expanded && (
        <div className="px-3.5 pb-3.5 pt-2 border-t border-stone-100 bg-stone-50/50 space-y-2.5">
          <div className="grid grid-cols-3 gap-1.5 text-[11px]">
            <div className="bg-white rounded-lg p-2 border border-stone-200/70">
              <span className="block text-[10px] text-stone-500">Custo Real</span>
              <span className="font-bold text-stone-900 tabular-nums">
                {formatGs(sale.totalCostPyg)}
              </span>
            </div>
            <div className="bg-white rounded-lg p-2 border border-stone-200/70">
              <span className="block text-[10px] text-stone-500">Ref. Avulso</span>
              <span className="font-bold text-stone-700 tabular-nums">
                {formatGs(sale.referenceRetailPyg)}
              </span>
            </div>
            <div className="bg-emerald-50 rounded-lg p-2 border border-emerald-200/70">
              <span className="block text-[10px] text-emerald-700">Lucro Real</span>
              <span className="font-extrabold text-emerald-900 tabular-nums">
                {formatGs(sale.realProfitPyg)}
              </span>
            </div>
          </div>

          <div className="space-y-1">
            <p className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
              Itens baixados do estoque
            </p>
            {sale.items.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between text-xs bg-white px-2.5 py-1.5 rounded-lg border border-stone-200/70"
              >
                <span className="font-semibold text-stone-800 truncate pr-2">
                  {item.quantity}x {item.productName}
                </span>
                <span className="text-[11px] text-stone-500 tabular-nums shrink-0">
                  Custo {formatGs(item.unitCostPyg * item.quantity)}
                </span>
              </div>
            ))}
          </div>

          <div className="pt-1 flex items-center justify-between gap-2 flex-wrap">
            {onEdit && !confirmingDelete ? (
              <button
                type="button"
                onClick={() => onEdit(sale)}
                className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#4A6128] hover:text-[#3B4E20] px-2.5 py-1.5 rounded-lg hover:bg-emerald-50 transition-colors"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Editar venda</span>
              </button>
            ) : (
              <span />
            )}
            {!confirmingDelete ? (
              <button
                type="button"
                onClick={() => setConfirmingDelete(true)}
                className="inline-flex items-center gap-1.5 text-[11px] font-bold text-red-700 hover:text-red-900 px-2.5 py-1.5 rounded-lg hover:bg-red-50 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Cancelar e estornar estoque</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  disabled={deleting}
                  className="px-2.5 py-1 rounded-lg border border-stone-300 bg-white text-[11px] font-semibold text-stone-700"
                >
                  Manter
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmDelete()}
                  disabled={deleting}
                  className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-[11px] font-bold disabled:opacity-50"
                >
                  {deleting ? 'Estornando...' : 'Confirmar estorno'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </article>
  );
}
