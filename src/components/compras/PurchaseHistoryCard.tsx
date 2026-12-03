import { ChevronDown, ChevronUp, Pencil, ReceiptText } from 'lucide-react';
import { useState } from 'react';
import {
  calculateProductPricing,
  formatBrl,
  formatGs,
  getProductPricingCost,
} from '../../domain/pricing';
import type { AppSettings, PurchaseOrder } from '../../types/domain';

interface PurchaseHistoryCardProps {
  order: PurchaseOrder;
  settings: AppSettings;
  onEdit: (order: PurchaseOrder) => void;
}

function formatDatePt(iso: string): string {
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

export function PurchaseHistoryCard({ order, settings, onEdit }: PurchaseHistoryCardProps) {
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
              {formatGs(order.totalCostPyg)}
            </p>
            <p className="text-[10px] text-stone-500 tabular-nums">
              {formatBrl(order.merchandiseTotalBrl + order.freightBrl)}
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
            const costForPricing = getProductPricingCost(
              { realUnitCostPyg: item.realUnitCostPyg, lastUnitCostPyg: item.realUnitCostPyg },
              settings.costBasis ?? 'replacement'
            );
            const pricing = calculateProductPricing(costForPricing, settings);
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
                <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                  <div className="bg-stone-50 rounded-lg px-2 py-1">
                    <span className="block text-[10px] text-stone-500">Custo Real</span>
                    <span className="font-bold text-stone-800 tabular-nums">
                      {formatGs(item.realUnitCostPyg)}
                    </span>
                  </div>
                  <div className="bg-emerald-50/70 rounded-lg px-2 py-1">
                    <span className="block text-[10px] text-emerald-700">Sugerido</span>
                    <span className="font-bold text-emerald-900 tabular-nums">
                      {formatGs(pricing.suggestedPricePyg)}
                    </span>
                  </div>
                  <div className="bg-amber-50/70 rounded-lg px-2 py-1">
                    <span className="block text-[10px] text-amber-800">Lucro Livre</span>
                    <span className="font-bold text-amber-900 tabular-nums">
                      {formatGs(pricing.unitProfitPyg)}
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-bold transition-colors"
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
