import {
  Calculator,
  Copy,
  CreditCard,
  Globe,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { buildWhatsappQuoteText } from '../../domain/credit';
import {
  calculateProductPricing,
  formatBrl,
  formatGs,
  parseDecimalInput,
  parseIntegerInput,
} from '../../domain/pricing';
import { fetchBrlToPygRate } from '../../services/exchangeRate';
import type { PricingMode, RoundingStep } from '../../types/domain';
import { ProductSearchSelect } from '../common/ProductSearchSelect';

const PROFIT_CHIPS = [30, 40, 50, 60, 80, 100];

export interface QuotePrefillPayload {
  description: string;
  totalAmountPyg: number;
  exchangeRate: number | null;
  items: Array<{ productId: string; quantity: number; unitPricePyg?: number }>;
}

interface QuoteLine {
  id: string;
  productId: string;
  quantity: number;
  profitPercent: number;
  pricingMode: PricingMode;
  roundingStep: RoundingStep;
}

interface OrcamentoViewProps {
  onSendToCredit: (payload: QuotePrefillPayload) => void;
}

export function OrcamentoView({ onSendToCredit }: OrcamentoViewProps) {
  const { products, settings, showToast } = useApp();

  const [profitRaw, setProfitRaw] = useState(String(settings.profitPercent));
  const [pricingMode, setPricingMode] = useState<PricingMode>(settings.pricingMode);
  const [roundingStep, setRoundingStep] = useState<RoundingStep>(settings.roundingStep);
  const [exchangeRateRaw, setExchangeRateRaw] = useState('1400');
  const [fetchingRate, setFetchingRate] = useState(false);

  const [selectedProductId, setSelectedProductId] = useState('');
  const [qtyRaw, setQtyRaw] = useState('1');
  const [quoteLines, setQuoteLines] = useState<QuoteLine[]>([]);

  const profitPercent = parseDecimalInput(profitRaw);
  const exchangeRate = parseDecimalInput(exchangeRateRaw);
  const isInvalidMargin = pricingMode === 'margin' && profitPercent >= 100;

  const productMap = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  const activeProductId = selectedProductId || products[0]?.id || '';
  const previewProduct = productMap.get(activeProductId) ?? null;

  const quoteProductOptions = useMemo(
    () =>
      products.map((p) => {
        const repCost = p.lastUnitCostPyg > 0 ? p.lastUnitCostPyg : p.realUnitCostPyg;
        return {
          id: p.id,
          name: p.name,
          metaText: `Reposição ${formatGs(repCost)}`,
        };
      }),
    [products]
  );

  const localSettings = useMemo(
    () => ({
      profitPercent: isInvalidMargin ? 95 : Math.max(0, profitPercent),
      pricingMode,
      roundingStep,
    }),
    [isInvalidMargin, profitPercent, pricingMode, roundingStep]
  );

  const previewPricing = useMemo(() => {
    if (!previewProduct) return null;
    const replacementCost =
      previewProduct.lastUnitCostPyg > 0
        ? previewProduct.lastUnitCostPyg
        : previewProduct.realUnitCostPyg;
    return calculateProductPricing(replacementCost, localSettings);
  }, [previewProduct, localSettings]);

  const enrichedLines = useMemo(() => {
    return quoteLines
      .map((line) => {
        const product = productMap.get(line.productId);
        if (!product) return null;
        const replacementCost =
          product.lastUnitCostPyg > 0 ? product.lastUnitCostPyg : product.realUnitCostPyg;
        const pricing = calculateProductPricing(replacementCost, {
          profitPercent: line.profitPercent,
          pricingMode: line.pricingMode,
          roundingStep: line.roundingStep,
        });
        return {
          ...line,
          product,
          unitCostPyg: pricing.costPyg,
          unitSuggestedPyg: pricing.suggestedPricePyg,
          unitProfitPyg: pricing.unitProfitPyg,
          lineTotalPyg: pricing.suggestedPricePyg * line.quantity,
          lineCostPyg: pricing.costPyg * line.quantity,
          lineProfitPyg: pricing.unitProfitPyg * line.quantity,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [quoteLines, productMap]);

  const totals = useMemo(() => {
    if (enrichedLines.length > 0) {
      const totalCostPyg = enrichedLines.reduce((sum, l) => sum + l.lineCostPyg, 0);
      const totalPricePyg = enrichedLines.reduce((sum, l) => sum + l.lineTotalPyg, 0);
      return {
        totalCostPyg,
        totalPricePyg,
        totalProfitPyg: totalPricePyg - totalCostPyg,
      };
    }

    if (previewProduct && previewPricing) {
      const qty = Math.max(1, parseIntegerInput(qtyRaw));
      return {
        totalCostPyg: previewPricing.costPyg * qty,
        totalPricePyg: previewPricing.suggestedPricePyg * qty,
        totalProfitPyg: previewPricing.unitProfitPyg * qty,
      };
    }

    return { totalCostPyg: 0, totalPricePyg: 0, totalProfitPyg: 0 };
  }, [enrichedLines, previewProduct, previewPricing, qtyRaw]);

  async function handleSuggestRate() {
    setFetchingRate(true);
    try {
      const quote = await fetchBrlToPygRate();
      setExchangeRateRaw(String(quote.rate));
      showToast(`Cotação sugerida: ${quote.rate.toLocaleString('pt-BR')} Gs.`, 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao consultar câmbio.', 'error');
    } finally {
      setFetchingRate(false);
    }
  }

  function handleAddToQuote() {
    if (!previewProduct) {
      showToast('Cadastre ou selecione um produto primeiro.', 'error');
      return;
    }
    const qty = Math.max(1, parseIntegerInput(qtyRaw));
    const savedPercent = localSettings.profitPercent;
    const savedMode = localSettings.pricingMode;
    const savedRounding = localSettings.roundingStep;

    setQuoteLines((prev) => {
      const idx = prev.findIndex(
        (l) =>
          l.productId === previewProduct.id &&
          l.profitPercent === savedPercent &&
          l.pricingMode === savedMode &&
          l.roundingStep === savedRounding
      );
      if (idx >= 0) {
        return prev.map((l, i) => (i === idx ? { ...l, quantity: l.quantity + qty } : l));
      }
      return [
        ...prev,
        {
          id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          productId: previewProduct.id,
          quantity: qty,
          profitPercent: savedPercent,
          pricingMode: savedMode,
          roundingStep: savedRounding,
        },
      ];
    });
    setQtyRaw('1');
  }

  function handleRemoveLine(id: string) {
    setQuoteLines((prev) => prev.filter((l) => l.id !== id));
  }

  async function handleCopyWhatsapp() {
    const itemsToCopy =
      enrichedLines.length > 0
        ? enrichedLines.map((l) => ({
            name: l.product.name,
            quantity: l.quantity,
            unitPricePyg: l.unitSuggestedPyg,
          }))
        : previewProduct && previewPricing
          ? [
              {
                name: previewProduct.name,
                quantity: Math.max(1, parseIntegerInput(qtyRaw)),
                unitPricePyg: previewPricing.suggestedPricePyg,
              },
            ]
          : [];

    if (itemsToCopy.length === 0) {
      showToast('Selecione ao menos um produto.', 'error');
      return;
    }

    const text = buildWhatsappQuoteText({
      items: itemsToCopy,
      totalPyg: totals.totalPricePyg,
      exchangeRate: exchangeRate > 0 ? exchangeRate : null,
      installmentsCount: 2,
    });

    try {
      await navigator.clipboard.writeText(text);
      showToast('Orçamento copiado para o WhatsApp!');
    } catch {
      showToast('Não foi possível copiar automaticamente.', 'info');
    }
  }

  function handleSendToCredit() {
    const itemsToSend =
      enrichedLines.length > 0
        ? enrichedLines.map((l) => ({
            productId: l.productId,
            quantity: l.quantity,
            unitPricePyg: l.unitSuggestedPyg,
          }))
        : previewProduct
          ? [
              {
                productId: previewProduct.id,
                quantity: Math.max(1, parseIntegerInput(qtyRaw)),
                unitPricePyg: previewPricing?.suggestedPricePyg,
              },
            ]
          : [];

    const description =
      enrichedLines.length > 0
        ? enrichedLines.map((l) => `${l.quantity}x ${l.product.name}`).join(', ')
        : previewProduct
          ? `${Math.max(1, parseIntegerInput(qtyRaw))}x ${previewProduct.name}`
          : 'Orçamento parcelado';

    onSendToCredit({
      description,
      totalAmountPyg: totals.totalPricePyg,
      exchangeRate: exchangeRate > 0 ? exchangeRate : null,
      items: itemsToSend,
    });
  }

  return (
    <div className="space-y-4">
      {/* Simulador de Produto + % de Lucro */}
      <section className="bg-white rounded-2xl border border-stone-200/90 shadow-xs p-4 space-y-3.5">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-emerald-50 text-[#4A6128] flex items-center justify-center">
            <Calculator className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-stone-900">Simulador de Orçamento</h2>
            <p className="text-[11px] text-stone-500">
              Escolha o produto e teste o % de lucro sem alterar a Config global.
            </p>
          </div>
        </div>

        {/* Selecionar Produto */}
        <div className="space-y-2">
          {products.length === 0 ? (
            <>
              <p className="text-xs font-bold text-stone-800">Produto do estoque</p>
              <p className="text-xs text-amber-800 bg-amber-50 p-2.5 rounded-xl border border-amber-200">
                Nenhum produto cadastrado ainda. Cadastre em Compras.
              </p>
            </>
          ) : (
            <ProductSearchSelect
              id="quote-product-select"
              label="Produto do estoque"
              options={quoteProductOptions}
              selectedId={activeProductId}
              onSelect={setSelectedProductId}
              placeholder="Buscar produto por nome, marca, tamanho ou cor..."
            />
          )}
        </div>

        {/* Porcentagem de lucro personalizada */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="quote-profit-percent" className="text-xs font-bold text-stone-800">
              % de Lucro do Orçamento
            </label>
            <div className="flex items-center gap-1 bg-stone-100 p-0.5 rounded-lg">
              <button
                type="button"
                onClick={() => setPricingMode('markup')}
                className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold ${
                  pricingMode === 'markup' ? 'bg-white text-[#4A6128] shadow-2xs' : 'text-stone-600'
                }`}
              >
                Markup
              </button>
              <button
                type="button"
                onClick={() => setPricingMode('margin')}
                className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold ${
                  pricingMode === 'margin' ? 'bg-white text-[#4A6128] shadow-2xs' : 'text-stone-600'
                }`}
              >
                Margem
              </button>
            </div>
          </div>

          <div className="grid grid-cols-12 gap-2">
            <div className="col-span-5 relative">
              <input
                id="quote-profit-percent"
                type="text"
                inputMode="decimal"
                value={profitRaw}
                onChange={(e) => setProfitRaw(e.target.value)}
                className="w-full h-10 pl-3 pr-7 rounded-xl border border-stone-300 bg-stone-50/70 text-sm font-extrabold text-stone-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#4A6128] focus:bg-white"
              />
              <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-stone-500">
                %
              </span>
            </div>

            <select
              aria-label="Arredondamento do orçamento"
              value={roundingStep}
              onChange={(e) => setRoundingStep(Number(e.target.value) as RoundingStep)}
              className="col-span-7 h-10 px-2.5 rounded-xl border border-stone-300 bg-stone-50/70 text-xs font-semibold text-stone-800 focus:outline-none focus:ring-2 focus:ring-[#4A6128]"
            >
              <option value={5000}>Arredondar Gs. 5.000</option>
              <option value={1000}>Arredondar Gs. 1.000</option>
              <option value={1}>Valor exato (Gs.)</option>
            </select>
          </div>

          <div className="grid grid-cols-6 gap-1.5">
            {PROFIT_CHIPS.map((pct) => (
              <button
                key={pct}
                type="button"
                onClick={() => setProfitRaw(String(pct))}
                className={`h-8 rounded-lg text-[11px] font-bold border tabular-nums transition-colors ${
                  profitPercent === pct
                    ? 'bg-[#4A6128] text-white border-[#4A6128]'
                    : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                }`}
              >
                {pct}%
              </button>
            ))}
          </div>

          {isInvalidMargin && (
            <p className="text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl p-2">
              Na Margem sobre venda, use um percentual menor que 100%.
            </p>
          )}
        </div>

        {/* Cotação opcional para mostrar também em Real */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label htmlFor="quote-exchange-rate" className="text-[11px] font-semibold text-stone-700">
              Cotação para referência em R$ (Gs. / R$)
            </label>
            <button
              type="button"
              onClick={() => void handleSuggestRate()}
              disabled={fetchingRate}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#4A6128] hover:underline"
            >
              {fetchingRate ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Globe className="w-3 h-3" />
              )}
              <span>Sugerir cotação</span>
            </button>
          </div>
          <input
            id="quote-exchange-rate"
            type="text"
            inputMode="decimal"
            value={exchangeRateRaw}
            onChange={(e) => setExchangeRateRaw(e.target.value)}
            className="w-full h-9 px-3 rounded-xl border border-stone-300 bg-stone-50/70 text-xs font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#4A6128] focus:bg-white"
          />
        </div>

        {/* Pré-visualização imediata do produto selecionado */}
        {previewProduct && previewPricing && (
          <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/80 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-emerald-950 truncate">
                {previewProduct.name}
              </span>
              <span className="text-[10.5px] font-semibold text-emerald-800 shrink-0 tabular-nums">
                Últ. Custo: {formatGs(previewPricing.costPyg)}
                {previewProduct.realUnitCostPyg !== previewPricing.costPyg
                  ? ` (Médio: ${formatGs(previewProduct.realUnitCostPyg)})`
                  : ''}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="bg-white rounded-lg p-2 border border-emerald-200/70">
                <span className="block text-[10px] text-emerald-700 font-semibold">Sugerido (Gs.)</span>
                <span className="text-sm font-extrabold text-[#4A6128] tabular-nums">
                  {formatGs(previewPricing.suggestedPricePyg)}
                </span>
              </div>
              <div className="bg-white rounded-lg p-2 border border-emerald-200/70">
                <span className="block text-[10px] text-stone-500 font-semibold">Em Real (R$)</span>
                <span className="text-xs font-extrabold text-stone-900 tabular-nums">
                  {exchangeRate > 0
                    ? formatBrl(previewPricing.suggestedPricePyg / exchangeRate)
                    : '—'}
                </span>
              </div>
              <div className="bg-white rounded-lg p-2 border border-amber-200/70">
                <span className="block text-[10px] text-amber-800 font-semibold">Lucro Un.</span>
                <span className="text-xs font-extrabold text-amber-900 tabular-nums">
                  {formatGs(previewPricing.unitProfitPyg)}
                </span>
              </div>
            </div>
          </div>
        )}

        {products.length > 0 && (
          <div className="grid grid-cols-12 gap-2">
            <div className="col-span-4 flex items-center gap-1.5">
              <label
                htmlFor="quote-item-qty"
                className="text-[11px] font-bold text-stone-600 shrink-0"
              >
                Qtd:
              </label>
              <input
                id="quote-item-qty"
                type="text"
                inputMode="numeric"
                aria-label="Quantidade no orçamento"
                value={qtyRaw}
                onChange={(e) => setQtyRaw(e.target.value)}
                className="w-full h-10 px-2 rounded-xl border border-stone-300 bg-white text-xs text-center font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#4A6128]"
              />
            </div>

            <button
              type="button"
              onClick={handleAddToQuote}
              aria-label="Adicionar ao orçamento"
              className="col-span-8 h-10 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Adicionar ao orçamento (+{localSettings.profitPercent}%)</span>
            </button>
          </div>
        )}
      </section>

      {/* Lista de itens montados no orçamento (cada um com sua % individual) */}
      {enrichedLines.length > 0 && (
        <section className="bg-white rounded-2xl border border-stone-200/90 shadow-xs p-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-extrabold text-stone-800">
              Itens do Orçamento ({enrichedLines.length})
            </h3>
            <button
              type="button"
              onClick={() => setQuoteLines([])}
              className="text-[11px] font-semibold text-stone-500 hover:text-red-700"
            >
              Limpar lista
            </button>
          </div>

          {enrichedLines.map((line) => {
            const modeLabel = line.pricingMode === 'margin' ? 'Margem' : 'Markup';
            return (
              <div
                key={line.id}
                className="p-2.5 rounded-xl bg-stone-50 border border-stone-200/80 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <p className="text-xs font-bold text-stone-900 truncate">
                      {line.quantity}x {line.product.name}
                    </p>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-lilac-100 text-lilac-900 border border-lilac-200 shrink-0 tabular-nums">
                      +{line.profitPercent}% {modeLabel}
                    </span>
                  </div>
                  <p className="text-[11px] text-stone-500 tabular-nums mt-0.5">
                    Custo: {formatGs(line.unitCostPyg)} → Un.: {formatGs(line.unitSuggestedPyg)} ·
                    Lucro: {formatGs(line.lineProfitPyg)}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-extrabold text-[#4A6128] tabular-nums">
                    {formatGs(line.lineTotalPyg)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemoveLine(line.id)}
                    aria-label={`Remover ${line.product.name}`}
                    className="p-1 rounded-lg text-stone-400 hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Resumo Total + Ações (Copiar / Parcelar no Crédito) */}
      {totals.totalPricePyg > 0 && (
        <section className="bg-stone-900 rounded-2xl p-4 text-white space-y-3">
          {enrichedLines.length > 0 && (
            <div className="text-[10.5px] text-lilac-200 bg-white/5 rounded-xl px-2.5 py-1.5 border border-white/10">
              <span className="font-bold text-white/90">Resumo das margens: </span>
              <span>
                {enrichedLines
                  .map(
                    (l) =>
                      `${l.quantity}x ${l.product.name} (+${l.profitPercent}% ${
                        l.pricingMode === 'margin' ? 'Margem' : 'Markup'
                      })`
                  )
                  .join(' · ')}
              </span>
            </div>
          )}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div>
              <span className="block text-[10px] text-stone-400">Custo Real</span>
              <span className="text-xs font-bold tabular-nums">
                {formatGs(totals.totalCostPyg)}
              </span>
            </div>
            <div>
              <span className="block text-[10px] text-stone-400">Preço Sugerido</span>
              <span className="text-sm font-extrabold text-emerald-300 tabular-nums">
                {formatGs(totals.totalPricePyg)}
              </span>
            </div>
            <div>
              <span className="block text-[10px] text-stone-400">Lucro Estimado</span>
              <span className="text-xs font-extrabold text-amber-300 tabular-nums">
                {formatGs(totals.totalProfitPyg)}
              </span>
            </div>
          </div>

          <div className="pt-2 border-t border-stone-700/80 flex items-center justify-between text-[11px] text-stone-300 tabular-nums">
            <span>
              2x de {formatGs(Math.ceil(totals.totalPricePyg / 2))} · 3x de{' '}
              {formatGs(Math.ceil(totals.totalPricePyg / 3))}
            </span>
            {exchangeRate > 0 && (
              <span className="font-bold text-white">
                {formatBrl(totals.totalPricePyg / exchangeRate)}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void handleCopyWhatsapp()}
              className="h-10 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copiar WhatsApp</span>
            </button>

            <button
              type="button"
              onClick={handleSendToCredit}
              className="h-10 rounded-xl bg-lilac-600 hover:bg-lilac-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>Parcelar no Crédito</span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
