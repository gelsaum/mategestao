import { ChevronDown, ChevronUp, Pencil, ReceiptText } from 'lucide-react';
import { useState } from 'react';
import { formatBrl, formatGs } from '../../domain/pricing';
import type { PurchaseOrder } from '../../types/domain';

interface PurchaseHistoryCardProps {
  order: PurchaseOrder;
  onEdit: (order: PurchaseOrder) => void;
}

function formatDatePt(iso: string): string {
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

export function PurchaseHistoryCard({ order, onEdit }: PurchaseHistoryCardProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="bg-white rounded-2xl border border-stone-200/90 shadow-xs overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full p-3.5 text-left flex items-center justify-between gap-2 hover:bg-stone-50/60 transition-colors"
      >
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#4A6128] flex items-center justify-center shrink-0 mt-0.5">
            <ReceiptText className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold text-stone-900">
                {formatDatePt(order.purchaseDate)}
              </span>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 tabular-nums">
                1 R$ = {order.exchangeRate.toLocaleString('pt-BR')} Gs.
              </span>
            </div>
            <p className="text-[11px] text-stone-500 mt-0.5 tabular-nums">
              {order.items.length} {order.items.length === 1 ? 'item' : 'itens'} · Frete{' '}
              {formatBrl(order.freightBrl)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="text-right">
            <p className="text-xs font-extrabold text-stone-900 tabular-nums">
              {formatBrl(order.merchandiseTotalBrl + order.freightBrl)}
            </p>
            <p className="text-[10px] text-stone-500 tabular-nums">
              {formatGs(order.totalCostPyg)}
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
        <div className="px-3.5 pb-3.5 pt-2 border-t border-stone-100 space-y-2 bg-stone-50/40">
          {order.notes && (
            <p className="text-[11px] text-stone-600 italic">Obs.: {order.notes}</p>
          )}
          {order.items.map((item) => {
            const itemTotalBrl = item.unitPriceBrl * item.quantity + item.allocatedFreightBrl;
            const realUnitCostBrl =
              item.quantity > 0 ? itemTotalBrl / item.quantity : item.unitPriceBrl;

            return (
              <div
                key={item.id}
                className="p-2.5 rounded-xl bg-white border border-stone-200/80 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-stone-900 truncate">
                    {item.quantity}x {item.productName}
                  </span>
                  <span className="text-[10px] font-semibold text-stone-500 tabular-nums shrink-0">
                    {formatBrl(item.unitPriceBrl)}/un. · Rateio {item.sharePercent.toFixed(1)}%
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  <div className="bg-emerald-50/80 rounded-lg px-2.5 py-1.5 border border-emerald-200/70">
                    <span className="block text-[10px] text-emerald-800 font-semibold">
                      Custo Real Un.
                    </span>
                    <span className="block text-sm font-extrabold text-[#4A6128] tabular-nums leading-tight">
                      {formatBrl(realUnitCostBrl)}
                    </span>
                    <span className="block text-[10px] text-emerald-800/80 tabular-nums mt-0.5">
                      {formatGs(item.realUnitCostPyg)}
                    </span>
                  </div>
                  <div className="bg-stone-50 rounded-lg px-2.5 py-1.5 border border-stone-200/60">
                    <span className="block text-[10px] text-stone-500">Total do Item</span>
                    <span className="block text-sm font-extrabold text-stone-900 tabular-nums leading-tight">
                      {formatBrl(itemTotalBrl)}
                    </span>
                    <span className="block text-[10px] text-stone-500 tabular-nums mt-0.5">
                      {formatGs(item.realUnitCostPyg * item.quantity)} · Frete{' '}
                      {formatBrl(item.allocatedFreightBrl)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={() => onEdit(order)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-lilac-50 hover:bg-lilac-100 text-lilac-900 border border-lilac-200 text-xs font-bold transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Editar pedido</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
