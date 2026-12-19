import {
  ArrowRight,
  Globe,
  Loader2,
  Pencil,
  Plus,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { useApp } from '../../context/AppContext';
import { useConfirm } from '../../context/ConfirmContext';
import {
  buildProductAverageCostBrlMap,
  calculatePurchaseAllocation,
  formatBrl,
  formatGs,
  getLocalTodayIso,
  normalizeProductName,
  parseDecimalInput,
  parseIntegerInput,
} from '../../domain/pricing';
import { fetchBrlToPygRate } from '../../services/exchangeRate';
import type { PurchaseOrder } from '../../types/domain';
import { ProductCombobox } from './ProductCombobox';
import { PurchaseHistoryCard } from './PurchaseHistoryCard';

interface EditablePurchaseDraft {
  id: string;
  productName: string;
  qtyRaw: string;
  priceRaw: string;
  profitRaw: string;
}

function formatDatePt(iso: string): string {
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

export function ComprasTab() {
  const {
    products,
    purchaseOrders,
    cashMovements,
    settings,
    submitPurchaseOrder,
    editPurchaseOrder,
    showToast,
  } = useApp();
  const confirm = useConfirm();

  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [editingOriginalDate, setEditingOriginalDate] = useState<string>('');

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
  const [itemProfitRaw, setItemProfitRaw] = useState('');
  const [draftItems, setDraftItems] = useState<EditablePurchaseDraft[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const exchangeRate = parseDecimalInput(exchangeRateRaw);
  const freightBrl = parseDecimalInput(freightRaw);

  const parsedDraftItems = useMemo(
    () =>
      draftItems.map((item) => ({
        id: item.id,
        productName: item.productName,
        quantity: Math.max(1, parseIntegerInput(item.qtyRaw)),
        unitPriceBrl: Math.max(0, parseDecimalInput(item.priceRaw)),
      })),
    [draftItems]
  );

  const allocation = useMemo(
    () => calculatePurchaseAllocation(parsedDraftItems, freightBrl, exchangeRate, settings),
    [parsedDraftItems, freightBrl, exchangeRate, settings]
  );

  const existingNormalizedSet = useMemo(
    () => new Set(products.map((p) => p.normalizedName)),
    [products]
  );

  const avgCostBrlByProduct = useMemo(
    () => buildProductAverageCostBrlMap(products, purchaseOrders, { includeFreight: false }),
    [products, purchaseOrders]
  );

  function resetForm() {
    setEditingOrderId(null);
    setEditingOriginalDate('');
    setPurchaseDate(getLocalTodayIso());
    setFreightRaw('0');
    setNotes('');
    setDeductFromCash(true);
    setDraftItems([]);
    setItemName('');
    setItemQtyRaw('1');
    setItemPriceRaw('');
    setItemProfitRaw('');
  }

  function handleStartEdit(order: PurchaseOrder) {
    const hasCashDeduction = cashMovements.some((m) => m.purchaseOrderId === order.id);

    setEditingOrderId(order.id);
    setEditingOriginalDate(order.purchaseDate);
    setPurchaseDate(order.purchaseDate);
    setExchangeRateRaw(String(order.exchangeRate));
    setFreightRaw(String(order.freightBrl));
    setNotes(order.notes ?? '');
    setDeductFromCash(hasCashDeduction || cashMovements.length === 0);
    setRateInfo(null);
    setDraftItems(
      order.items.map((item) => {
        const matchedProd = products.find((p) => p.id === item.productId);
        return {
          id: item.id,
          productName: item.productName,
          qtyRaw: String(item.quantity),
          priceRaw: String(item.unitPriceBrl),
          profitRaw:
            matchedProd?.defaultProfitPercent != null
              ? String(matchedProd.defaultProfitPercent)
              : '',
        };
      })
    );

    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      try {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch {
        // Ignore in jsdom
      }
    }
  }

  async function handleSuggestRate() {
    setFetchingRate(true);
    try {
      const quote = await fetchBrlToPygRate({ side: 'sell' });
      setExchangeRateRaw(String(quote.rate));
      const detail =
        quote.buyRate != null && quote.sellRate != null
          ? `Venda: ${quote.sellRate.toLocaleString('pt-BR')} Gs. · Compra: ${quote.buyRate.toLocaleString('pt-BR')} Gs.`
          : `1 R$ = ${quote.rate.toLocaleString('pt-BR')} Gs.`;
      setRateInfo(`${quote.source}: ${detail}`);
      showToast(`Cotação (Venda): ${quote.rate.toLocaleString('pt-BR')} Gs.`, 'info');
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

    if (itemProfitRaw.trim()) {
      const parsedProfit = parseDecimalInput(itemProfitRaw);
      if (parsedProfit < 0 || parsedProfit >= 1000) {
        showToast('Informe uma % de lucro válida (entre 0 e 999%).', 'error');
        return;
      }
    }

    const newDraft: EditablePurchaseDraft = {
      id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      productName: trimmedName,
      qtyRaw: String(qty),
      priceRaw: itemPriceRaw.trim() || String(unitPriceBrl),
      profitRaw: itemProfitRaw.trim(),
    };

    setDraftItems((prev) => [...prev, newDraft]);
    setItemName('');
    setItemQtyRaw('1');
    setItemPriceRaw('');
    setItemProfitRaw('');
  }

  function handleUpdateDraftField(
    id: string,
    field: 'productName' | 'qtyRaw' | 'priceRaw' | 'profitRaw',
    value: string
  ) {
    setDraftItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
  }

  async function handleRemoveDraftItem(id: string, productName: string) {
    const ok = await confirm({
      title: 'Remover item?',
      message: `Tem certeza que deseja remover "${productName}" do pedido?`,
      confirmLabel: 'Sim, remover',
      variant: 'danger',
    });
    if (!ok) return;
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

    for (const item of draftItems) {
      if (!item.productName.trim()) {
        showToast('Todos os itens precisam de um nome de produto.', 'error');
        return;
      }
      if (parseIntegerInput(item.qtyRaw) <= 0) {
        showToast(`Quantidade de "${item.productName}" deve ser maior que zero.`, 'error');
        return;
      }
    }

    const payload = {
      purchaseDate,
      exchangeRate,
      freightBrl: Math.max(0, freightBrl),
      notes: notes.trim() || undefined,
      deductFromCash,
      items: draftItems.map((item) => {
        const hasProfit = Boolean(item.profitRaw.trim());
        const parsedProfit = hasProfit ? parseDecimalInput(item.profitRaw) : null;
        return {
          productName: item.productName.trim(),
          quantity: parseIntegerInput(item.qtyRaw),
          unitPriceBrl: Math.max(0, parseDecimalInput(item.priceRaw)),
          defaultProfitPercent:
            parsedProfit !== null && parsedProfit >= 0 && parsedProfit < 1000
              ? parsedProfit
              : undefined,
        };
      }),
    };

    const ok = await confirm(
      editingOrderId
        ? {
            title: 'Salvar alterações do pedido?',
            message: 'Tem certeza que deseja salvar as alterações neste pedido de compra?',
            confirmLabel: 'Sim, salvar',
            variant: 'primary',
          }
        : {
            title: 'Registrar compra?',
            message:
              'Tem certeza que deseja registrar este pedido de compra e dar entrada no estoque?',
            confirmLabel: 'Sim, registrar',
            variant: 'primary',
          }
    );
    if (!ok) return;

    setSubmitting(true);
    try {
      if (editingOrderId) {
        await editPurchaseOrder(editingOrderId, payload);
      } else {
        await submitPurchaseOrder(payload);
      }
      resetForm();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar pedido.';
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Novo / Editar Pedido de Compra */}
      <section className="bg-white rounded-2xl border border-stone-200/90 shadow-xs p-4 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                editingOrderId
                  ? 'bg-lilac-100 text-lilac-800'
                  : 'bg-emerald-50 text-[#4A6128]'
              }`}
            >
              {editingOrderId ? (
                <Pencil className="w-4 h-4" />
              ) : (
                <ShoppingBag className="w-4 h-4" />
              )}
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-stone-900">
                {editingOrderId ? 'Editar Pedido de Compra' : 'Novo Pedido de Compra'}
              </h2>
              <p className="text-[11px] text-stone-500">
                {editingOrderId
                  ? `Corrigindo pedido de ${formatDatePt(editingOriginalDate)}`
                  : 'Rateio automático do frete + conversão R$ → Gs.'}
              </p>
            </div>
          </div>

          {editingOrderId && (
            <button
              type="button"
              onClick={async () => {
                const ok = await confirm({
                  title: 'Cancelar edição?',
                  message:
                    'Tem certeza que deseja cancelar a edição? As alterações não salvas serão perdidas.',
                  confirmLabel: 'Sim, cancelar',
                  variant: 'danger',
                });
                if (ok) resetForm();
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-700 text-[11px] font-bold"
            >
              <X className="w-3.5 h-3.5" />
              <span>Cancelar</span>
            </button>
          )}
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
                className="w-full h-11 px-3 rounded-xl border border-stone-300 bg-stone-50/70 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#4A6128] focus:bg-white"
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
                className="w-full h-11 px-3 rounded-xl border border-stone-300 bg-stone-50/70 text-sm text-stone-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#4A6128] focus:bg-white"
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
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#4A6128] hover:text-[#3B4E20] disabled:opacity-60"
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
              className="w-full h-11 px-3 rounded-xl border border-stone-300 bg-stone-50/70 text-sm font-semibold text-stone-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#4A6128] focus:bg-white"
            />
            {rateInfo && <p className="text-[11px] text-emerald-800 mt-1 font-medium">{rateInfo}</p>}
          </div>

          {/* Construtor de Itens com Autocadastro */}
          <div className="p-3 rounded-xl bg-stone-50 border border-stone-200/80 space-y-2.5">
            <p className="text-xs font-bold text-stone-800">Adicionar item ao pedido</p>

            <ProductCombobox
              products={products}
              avgCostBrlByProduct={avgCostBrlByProduct}
              value={itemName}
              onChange={(nextName) => {
                setItemName(nextName);
                const norm = normalizeProductName(nextName);
                const matched = products.find((p) => p.normalizedName === norm);
                if (matched?.defaultProfitPercent != null) {
                  setItemProfitRaw(String(matched.defaultProfitPercent));
                } else {
                  setItemProfitRaw('');
                }
              }}
            />

            <div className="grid grid-cols-12 gap-2">
              <div className="col-span-3">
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
                  className="w-full h-10 px-2.5 rounded-xl border border-stone-300 bg-white text-sm text-stone-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#4A6128]"
                />
              </div>

              <div className="col-span-5">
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
                  className="w-full h-10 px-2.5 rounded-xl border border-stone-300 bg-white text-sm text-stone-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#4A6128]"
                />
              </div>

              <div className="col-span-4">
                <label
                  htmlFor="purchase-item-profit"
                  className="block text-[11px] font-semibold text-stone-600 mb-1"
                >
                  % Lucro (opc.)
                </label>
                <input
                  id="purchase-item-profit"
                  type="text"
                  inputMode="decimal"
                  value={itemProfitRaw}
                  onChange={(e) => setItemProfitRaw(e.target.value)}
                  placeholder={`${settings.profitPercent}%`}
                  className="w-full h-10 px-2.5 rounded-xl border border-stone-300 bg-white text-sm text-stone-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#4A6128]"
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

          {/* Itens no pedido (editáveis inline) */}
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

              {allocation.items.map((item, idx) => {
                const draft = draftItems[idx];
                const isNew = !existingNormalizedSet.has(normalizeProductName(item.productName));
                return (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl border border-stone-200 bg-white space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            aria-label={`Nome do item ${idx + 1}`}
                            value={draft?.productName ?? item.productName}
                            onChange={(e) =>
                              handleUpdateDraftField(item.id, 'productName', e.target.value)
                            }
                            className="w-full h-8 px-2 rounded-lg border border-stone-200 bg-stone-50/70 text-xs font-extrabold text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#4A6128] focus:bg-white"
                          />
                          {isNew && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-lilac-100 text-lilac-900 shrink-0">
                              Novo
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-3 gap-1.5">
                          <div className="flex items-center gap-1">
                            <span className="text-[10px] font-semibold text-stone-500">Qtd:</span>
                            <input
                              type="text"
                              inputMode="numeric"
                              aria-label={`Quantidade do item ${idx + 1}`}
                              value={draft?.qtyRaw ?? String(item.quantity)}
                              onChange={(e) =>
                                handleUpdateDraftField(item.id, 'qtyRaw', e.target.value)
                              }
                              className="w-full h-7 px-2 rounded-lg border border-stone-200 text-xs font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#4A6128]"
                            />
                          </div>
                          <div className="flex items-center gap-1">
                            <span className="text-[10px] font-semibold text-stone-500">R$:</span>
                            <input
                              type="text"
                              inputMode="decimal"
                              aria-label={`Valor unitário do item ${idx + 1}`}
                              value={draft?.priceRaw ?? String(item.unitPriceBrl)}
                              onChange={(e) =>
                                handleUpdateDraftField(item.id, 'priceRaw', e.target.value)
                              }
                              className="w-full h-7 px-2 rounded-lg border border-stone-200 text-xs font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#4A6128]"
                            />
                          </div>
                          <div className="flex items-center gap-1">
                            <span className="text-[10px] font-semibold text-stone-500">%</span>
                            <input
                              type="text"
                              inputMode="decimal"
                              aria-label={`% Lucro do item ${idx + 1}`}
                              value={draft?.profitRaw ?? ''}
                              onChange={(e) =>
                                handleUpdateDraftField(item.id, 'profitRaw', e.target.value)
                              }
                              placeholder={`${settings.profitPercent}`}
                              className="w-full h-7 px-2 rounded-lg border border-stone-200 text-xs font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#4A6128]"
                            />
                          </div>
                        </div>

                        <p className="text-[10.5px] text-stone-500 tabular-nums">
                          {item.sharePercent.toFixed(1)}% do pedido · Frete{' '}
                          {formatBrl(item.allocatedFreightBrl)}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleRemoveDraftItem(item.id, item.productName)}
                        aria-label={`Remover ${item.productName}`}
                        className="p-1.5 rounded-lg text-stone-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                      <div className="bg-emerald-50 rounded-lg px-2.5 py-1.5 border border-emerald-200/80">
                        <span className="block text-[10px] text-emerald-800 font-semibold">
                          Custo Real Un.
                        </span>
                        <span className="block text-sm font-extrabold text-[#4A6128] tabular-nums leading-tight">
                          {formatBrl(item.realUnitCostBrl)}
                        </span>
                        <span className="block text-[10px] text-emerald-800/80 tabular-nums mt-0.5">
                          {formatGs(item.realUnitCostPyg)}
                        </span>
                      </div>
                      <div className="bg-stone-50 rounded-lg px-2.5 py-1.5 border border-stone-200/70">
                        <span className="block text-[10px] text-stone-500">Total do Item</span>
                        <span className="block text-sm font-extrabold text-stone-900 tabular-nums leading-tight">
                          {formatBrl(item.lineSubtotalBrl + item.allocatedFreightBrl)}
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
                  className="w-full h-10 px-3 rounded-xl border border-stone-300 bg-stone-50/70 text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#4A6128] focus:bg-white"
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
                  className="w-4 h-4 rounded accent-[#4A6128]"
                />
                <span>Descontar total em R$ do Caixa ({formatBrl(allocation.totalBrl)})</span>
              </label>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || draftItems.length === 0}
            className="w-full h-12 rounded-xl bg-[#4A6128] hover:bg-[#3B4E20] active:scale-[0.99] text-white font-bold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-45 shadow-sm"
          >
            <span>
              {submitting
                ? 'Salvando...'
                : editingOrderId
                  ? 'Salvar Alterações do Pedido'
                  : 'Registrar Compra e Dar Entrada'}
            </span>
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
              <PurchaseHistoryCard
                key={order.id}
                order={order}
                onEdit={handleStartEdit}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
