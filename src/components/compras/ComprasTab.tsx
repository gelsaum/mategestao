import {
  ArrowRight,
  Globe,
  Loader2,
  Plus,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { useApp } from '../../context/AppContext';
import {
  calculatePurchaseAllocation,
  formatBrl,
  formatGs,
  getLocalTodayIso,
  normalizeProductName,
  parseDecimalInput,
  parseIntegerInput,
} from '../../domain/pricing';
import { fetchBrlToPygRate } from '../../services/exchangeRate';
import type { PurchaseItemDraft } from '../../types/domain';
import { ProductCombobox } from './ProductCombobox';
import { PurchaseHistoryCard } from './PurchaseHistoryCard';

export function ComprasTab() {
  const { products, purchaseOrders, settings, submitPurchaseOrder, showToast } = useApp();

  const [purchaseDate, setPurchaseDate] = useState(getLocalTodayIso);
  const [exchangeRateRaw, setExchangeRateRaw] = useState('1400');
  const [freightRaw, setFreightRaw] = useState('0');
  const [notes, setNotes] = useState('');
  const [deductFromCash, setDeductFromCash] = useState(true);
  const [rateInfo, setRateInfo] = useState<string | null>(null);
  const [fetchingRate, setFetchingRate] = useState(false);

  // Item builder state
  const [itemName, setItemName] = useState('');
  const [itemQtyRaw, setItemQtyRaw] = useState('1');
  const [itemPriceRaw, setItemPriceRaw] = useState('');
  const [draftItems, setDraftItems] = useState<PurchaseItemDraft[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const exchangeRate = parseDecimalInput(exchangeRateRaw);
  const freightBrl = parseDecimalInput(freightRaw);

  const allocation = useMemo(
    () => calculatePurchaseAllocation(draftItems, freightBrl, exchangeRate, settings),
    [draftItems, freightBrl, exchangeRate, settings]
  );

  const existingNormalizedSet = useMemo(
    () => new Set(products.map((p) => p.normalizedName)),
    [products]
  );

  async function handleSuggestRate() {
    setFetchingRate(true);
    try {
      const quote = await fetchBrlToPygRate();
      setExchangeRateRaw(String(quote.rate));
      setRateInfo(`Cotação atual (${quote.source}): 1 R$ = ${quote.rate.toLocaleString('pt-BR')} Gs.`);
      showToast(`Cotação sugerida: ${quote.rate.toLocaleString('pt-BR')} Gs.`, 'info');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao consultar câmbio.';
      showToast(msg, 'error');
    } finally {
      setFetchingRate(false);
    }
  }

  function handleAddDraftItem() {
    const trimmedName = itemName.trim();
    const qty = parseIntegerInput(itemQtyRaw);
    const unitPriceBrl = parseDecimalInput(itemPriceRaw);

    if (!trimmedName) {
      showToast('Informe o nome do produto.', 'error');
      return;
    }
    if (qty <= 0) {
      showToast('Quantidade deve ser maior que zero.', 'error');
      return;
    }
    if (unitPriceBrl < 0) {
      showToast('Valor unitário inválido.', 'error');
      return;
    }

    const newDraft: PurchaseItemDraft = {
      id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      productName: trimmedName,
      quantity: qty,
      unitPriceBrl,
    };

    setDraftItems((prev) => [...prev, newDraft]);
    setItemName('');
    setItemQtyRaw('1');
    setItemPriceRaw('');
  }

  function handleRemoveDraftItem(id: string) {
    setDraftItems((prev) => prev.filter((item) => item.id !== id));
  }

  async function handleSubmitOrder(event: FormEvent) {
    event.preventDefault();
    if (exchangeRate <= 0) {
      showToast('Informe uma cotação do Real válida (maior que 0).', 'error');
      return;
    }
    if (draftItems.length === 0) {
      showToast('Adicione pelo menos um item ao pedido.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await submitPurchaseOrder({
        purchaseDate,
        exchangeRate,
        freightBrl: Math.max(0, freightBrl),
        notes: notes.trim() || undefined,
        deductFromCash,
        items: draftItems.map((item) => ({
          productName: item.productName,
          quantity: item.quantity,
          unitPriceBrl: item.unitPriceBrl,
        })),
      });

      setDraftItems([]);
      setFreightRaw('0');
      setNotes('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar pedido.';
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Novo Pedido de Compra */}
      <section className="bg-white rounded-2xl border border-stone-200/90 shadow-xs p-4 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-[#155E42] flex items-center justify-center">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-stone-900">Novo Pedido de Compra</h2>
              <p className="text-[11px] text-stone-500">
                Rateio automático do frete + conversão R$ → Gs.
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmitOrder} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="purchase-date"
                className="block text-xs font-semibold text-stone-700 mb-1"
              >
                Data do pedido
              </label>
              <input
                id="purchase-date"
                type="date"
                required
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-stone-300 bg-stone-50/70 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#155E42] focus:bg-white"
              />
            </div>

            <div>
              <label
                htmlFor="purchase-freight"
                className="block text-xs font-semibold text-stone-700 mb-1"
              >
                Frete total (R$)
              </label>
              <input
                id="purchase-freight"
                type="text"
                inputMode="decimal"
                value={freightRaw}
                onChange={(e) => setFreightRaw(e.target.value)}
                placeholder="0,00"
                className="w-full h-11 px-3 rounded-xl border border-stone-300 bg-stone-50/70 text-sm text-stone-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#155E42] focus:bg-white"
              />
            </div>
          </div>

          {/* Cotação travada por pedido */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="purchase-exchange-rate"
                className="text-xs font-semibold text-stone-700"
              >
                Cotação travada (Gs. por 1 R$)
              </label>
              <button
                type="button"
                onClick={() => void handleSuggestRate()}
                disabled={fetchingRate}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#155E42] hover:text-[#0F4C35] disabled:opacity-60"
              >
                {fetchingRate ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Globe className="w-3.5 h-3.5" />
                )}
                <span>Sugerir cotação atual</span>
              </button>
            </div>
            <input
              id="purchase-exchange-rate"
              type="text"
              inputMode="decimal"
              required
              value={exchangeRateRaw}
              onChange={(e) => {
                setExchangeRateRaw(e.target.value);
                setRateInfo(null);
              }}
              placeholder="1400"
              className="w-full h-11 px-3 rounded-xl border border-stone-300 bg-stone-50/70 text-sm font-semibold text-stone-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#155E42] focus:bg-white"
            />
            {rateInfo && <p className="text-[11px] text-emerald-800 mt-1 font-medium">{rateInfo}</p>}
          </div>

          {/* Construtor de Itens com Autocadastro */}
          <div className="p-3 rounded-xl bg-stone-50 border border-stone-200/80 space-y-2.5">
            <p className="text-xs font-bold text-stone-800">Adicionar item ao pedido</p>

            <ProductCombobox products={products} value={itemName} onChange={setItemName} />

            <div className="grid grid-cols-5 gap-2">
              <div className="col-span-2">
                <label
                  htmlFor="purchase-item-qty"
                  className="block text-[11px] font-semibold text-stone-600 mb-1"
                >
                  Qtd.
                </label>
                <input
                  id="purchase-item-qty"
                  type="text"
                  inputMode="numeric"
                  value={itemQtyRaw}
                  onChange={(e) => setItemQtyRaw(e.target.value)}
                  placeholder="1"
                  className="w-full h-10 px-2.5 rounded-xl border border-stone-300 bg-white text-sm text-stone-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#155E42]"
                />
              </div>

              <div className="col-span-3">
                <label
                  htmlFor="purchase-item-price"
                  className="block text-[11px] font-semibold text-stone-600 mb-1"
                >
                  Valor unit. (R$)
                </label>
                <input
                  id="purchase-item-price"
                  type="text"
                  inputMode="decimal"
                  value={itemPriceRaw}
                  onChange={(e) => setItemPriceRaw(e.target.value)}
                  placeholder="45,00"
                  className="w-full h-10 px-2.5 rounded-xl border border-stone-300 bg-white text-sm text-stone-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#155E42]"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleAddDraftItem}
              className="w-full h-10 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Adicionar item</span>
            </button>
          </div>

          {/* Preview em tempo real dos itens rateados */}
          {allocation.items.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-stone-800">
                  Itens no pedido ({allocation.items.length})
                </h3>
                <span className="text-[11px] font-semibold text-stone-500 tabular-nums">
                  Mercadoria: {formatBrl(allocation.merchandiseTotalBrl)}
                </span>
              </div>

              {allocation.items.map((item) => {
                const isNew = !existingNormalizedSet.has(normalizeProductName(item.productName));
                return (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl border border-stone-200 bg-white space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-extrabold text-stone-900 truncate">
                            {item.quantity}x {item.productName}
                          </span>
                          {isNew && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900">
                              Novo
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-stone-500 tabular-nums mt-0.5">
                          {formatBrl(item.unitPriceBrl)}/un. · {item.sharePercent.toFixed(1)}% do
                          pedido · Frete {formatBrl(item.allocatedFreightBrl)}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemoveDraftItem(item.id)}
                        aria-label={`Remover ${item.productName}`}
                        className="p-1.5 rounded-lg text-stone-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                      <div className="bg-stone-50 rounded-lg px-2 py-1.5 border border-stone-100">
                        <span className="block text-[10px] text-stone-500">Custo Real Un.</span>
                        <span className="font-bold text-stone-900 tabular-nums">
                          {formatGs(item.realUnitCostPyg)}
                        </span>
                      </div>
                      <div className="bg-emerald-50 rounded-lg px-2 py-1.5 border border-emerald-100">
                        <span className="block text-[10px] text-emerald-700">Preço Sugerido</span>
                        <span className="font-extrabold text-emerald-900 tabular-nums">
                          {formatGs(item.suggestedPricePyg)}
                        </span>
                      </div>
                      <div className="bg-amber-50 rounded-lg px-2 py-1.5 border border-amber-100">
                        <span className="block text-[10px] text-amber-800">Lucro Livre</span>
                        <span className="font-bold text-amber-900 tabular-nums">
                          {formatGs(item.unitProfitPyg)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}

              <div>
                <label
                  htmlFor="purchase-notes"
                  className="block text-[11px] font-semibold text-stone-600 mb-1"
                >
                  Observação (opcional)
                </label>
                <input
                  id="purchase-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex: Fornecedor Cidade do Leste / Transportadora"
                  className="w-full h-10 px-3 rounded-xl border border-stone-300 bg-stone-50/70 text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#155E42] focus:bg-white"
                />
              </div>

              <div className="p-3 rounded-xl bg-emerald-950 text-white flex items-center justify-between">
                <div>
                  <span className="block text-[10px] uppercase tracking-wider text-emerald-200/80 font-semibold">
                    Total do Pedido
                  </span>
                  <span className="text-xs font-semibold text-emerald-100 tabular-nums">
                    {formatBrl(allocation.totalBrl)}
                  </span>
                </div>
                <div className="text-right">
                  <span className="block text-[10px] text-emerald-200/80">Convertido</span>
                  <span className="text-base font-extrabold tabular-nums">
                    {formatGs(allocation.totalCostPyg)}
                  </span>
                </div>
              </div>

              <label className="flex items-center gap-2 px-1 pt-0.5 text-xs font-semibold text-stone-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={deductFromCash}
                  onChange={(e) => setDeductFromCash(e.target.checked)}
                  className="w-4 h-4 rounded accent-[#155E42]"
                />
                <span>Descontar total em R$ do Caixa ({formatBrl(allocation.totalBrl)})</span>
              </label>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || draftItems.length === 0}
            className="w-full h-12 rounded-xl bg-[#155E42] hover:bg-[#0F4C35] active:scale-[0.99] text-white font-bold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-45 shadow-sm"
          >
            <span>{submitting ? 'Registrando...' : 'Registrar Compra e Dar Entrada'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </section>

      {/* Histórico de Pedidos */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-stone-600">
            Histórico de Compras ({purchaseOrders.length})
          </h2>
        </div>

        {purchaseOrders.length === 0 ? (
          <div className="bg-white rounded-2xl border border-stone-200 p-6 text-center text-xs text-stone-500">
            Nenhum pedido de compra registrado ainda.
          </div>
        ) : (
          <div className="space-y-2.5">
            {purchaseOrders.map((order) => (
              <PurchaseHistoryCard key={order.id} order={order} settings={settings} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
