import {
  ArrowRight,
  Globe,
  Layers,
  Loader2,
  Plus,
  ShoppingCart,
  Ticket,
  Trash2,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { useApp } from '../../context/AppContext';
import {
  calculateProductPricing,
  calculateRaffleSummary,
  formatBrl,
  formatGs,
  formatRate,
  getLocalTodayIso,
  getProductPricingCost,
  parseDecimalInput,
  parseIntegerInput,
} from '../../domain/pricing';
import { fetchBrlToPygRate } from '../../services/exchangeRate';
import type { RaffleInputMode, SaleType } from '../../types/domain';

interface DraftSaleLine {
  id: string;
  productId: string;
  quantity: number;
  unitSoldPricePyg: number;
}

type SinglePaymentCurrency = 'PYG' | 'BRL' | 'MIXED';

interface SaleFormProps {
  onComplete: () => void;
}

export function SaleForm({ onComplete }: SaleFormProps) {
  const { products, settings, submitSale, showToast } = useApp();

  const availableProducts = useMemo(
    () => products.filter((p) => p.stockQty > 0),
    [products]
  );

  const [saleType, setSaleType] = useState<SaleType>('single');
  const [saleDate, setSaleDate] = useState(getLocalTodayIso);
  const [title, setTitle] = useState('');

  // Cotação para vendas / kits em R$
  const [exchangeRateRaw, setExchangeRateRaw] = useState('1400');
  const [fetchingRate, setFetchingRate] = useState(false);

  // Venda Avulsa payment currency
  const [singleCurrency, setSingleCurrency] = useState<SinglePaymentCurrency>('PYG');
  const [singleBrlOverrideRaw, setSingleBrlOverrideRaw] = useState('');
  const [singleMixedPygRaw, setSingleMixedPygRaw] = useState('');
  const [singleMixedBrlRaw, setSingleMixedBrlRaw] = useState('');

  // Kit/Tapadita revenue mode (suporte R$ + Gs.)
  const [raffleInputMode, setRaffleInputMode] = useState<RaffleInputMode>('numbers');
  const [directPygRaw, setDirectPygRaw] = useState('');
  const [directBrlRaw, setDirectBrlRaw] = useState('');

  const [numbersPygQtyRaw, setNumbersPygQtyRaw] = useState('25');
  const [numberPricePygRaw, setNumberPricePygRaw] = useState('10000');
  const [numbersBrlQtyRaw, setNumbersBrlQtyRaw] = useState('25');
  const [numberPriceBrlRaw, setNumberPriceBrlRaw] = useState('7');

  // Line builder
  const [selectedProductId, setSelectedProductId] = useState('');
  const [lineQtyRaw, setLineQtyRaw] = useState('1');
  const [lines, setLines] = useState<DraftSaleLine[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const exchangeRate = parseDecimalInput(exchangeRateRaw);

  const productMap = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  const usedQtyByProduct = useMemo(() => {
    const map = new Map<string, number>();
    for (const line of lines) {
      map.set(line.productId, (map.get(line.productId) ?? 0) + line.quantity);
    }
    return map;
  }, [lines]);

  async function handleSuggestRate() {
    setFetchingRate(true);
    try {
      const quote = await fetchBrlToPygRate();
      setExchangeRateRaw(String(quote.rate));
      showToast(`Cotação sugerida: ${quote.rate.toLocaleString('pt-BR')} Gs.`, 'info');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao consultar câmbio.';
      showToast(msg, 'error');
    } finally {
      setFetchingRate(false);
    }
  }

  function handleAddLine() {
    const targetId = selectedProductId || availableProducts[0]?.id;
    if (!targetId) {
      showToast('Nenhum produto com saldo disponível no estoque.', 'error');
      return;
    }

    const product = productMap.get(targetId);
    if (!product) {
      showToast('Selecione um produto válido.', 'error');
      return;
    }

    const qty = parseIntegerInput(lineQtyRaw);
    if (qty <= 0) {
      showToast('Quantidade deve ser maior que zero.', 'error');
      return;
    }

    const alreadyUsed = usedQtyByProduct.get(product.id) ?? 0;
    if (alreadyUsed + qty > product.stockQty) {
      showToast(
        `Saldo insuficiente para "${product.name}". Disponível restante: ${product.stockQty - alreadyUsed} un.`,
        'error'
      );
      return;
    }

    const pricingCost = getProductPricingCost(product, settings.costBasis ?? 'replacement');
    const pricing = calculateProductPricing(pricingCost, settings);

    setLines((prev) => {
      const existingIdx = prev.findIndex((l) => l.productId === product.id);
      if (existingIdx >= 0) {
        return prev.map((l, idx) =>
          idx === existingIdx ? { ...l, quantity: l.quantity + qty } : l
        );
      }
      return [
        ...prev,
        {
          id: `line-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          productId: product.id,
          quantity: qty,
          unitSoldPricePyg: pricing.suggestedPricePyg,
        },
      ];
    });

    setLineQtyRaw('1');
  }

  function handleUpdateLinePrice(lineId: string, rawPrice: string) {
    const parsed = parseIntegerInput(rawPrice);
    setLines((prev) =>
      prev.map((l) => (l.id === lineId ? { ...l, unitSoldPricePyg: parsed } : l))
    );
  }

  function handleRemoveLine(lineId: string) {
    setLines((prev) => prev.filter((l) => l.id !== lineId));
  }

  const enrichedLines = useMemo(() => {
    return lines
      .map((line) => {
        const product = productMap.get(line.productId);
        if (!product) return null;
        const pricingCost = getProductPricingCost(product, settings.costBasis ?? 'replacement');
    const pricing = calculateProductPricing(pricingCost, settings);
        return {
          ...line,
          product,
          unitCostPyg: product.realUnitCostPyg,
          unitReferencePricePyg: pricing.suggestedPricePyg,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [lines, productMap, settings]);

  const singleSummary = useMemo(() => {
    const totalCostPyg = enrichedLines.reduce(
      (sum, l) => sum + l.quantity * l.unitCostPyg,
      0
    );
    const referenceRetailPyg = enrichedLines.reduce(
      (sum, l) => sum + l.quantity * l.unitReferencePricePyg,
      0
    );
    const itemsPygTotal = enrichedLines.reduce(
      (sum, l) => sum + l.quantity * l.unitSoldPricePyg,
      0
    );

    const safeRate = exchangeRate > 0 ? exchangeRate : 0;

    let receivedPyg = 0;
    let receivedBrl = 0;
    let totalRevenuePyg = 0;
    let usedRate: number | null = null;

    if (singleCurrency === 'PYG') {
      receivedPyg = itemsPygTotal;
      receivedBrl = 0;
      totalRevenuePyg = itemsPygTotal;
    } else if (singleCurrency === 'BRL') {
      const suggestedBrl = safeRate > 0 ? Number((itemsPygTotal / safeRate).toFixed(2)) : 0;
      const customBrl = singleBrlOverrideRaw.trim()
        ? parseDecimalInput(singleBrlOverrideRaw)
        : suggestedBrl;
      receivedBrl = Number(Math.max(0, customBrl).toFixed(2));
      receivedPyg = 0;
      usedRate = safeRate > 0 ? safeRate : null;
      totalRevenuePyg = Math.round(receivedBrl * safeRate);
    } else {
      receivedPyg = parseIntegerInput(singleMixedPygRaw);
      receivedBrl = Number(Math.max(0, parseDecimalInput(singleMixedBrlRaw)).toFixed(2));
      usedRate = receivedBrl > 0 && safeRate > 0 ? safeRate : null;
      totalRevenuePyg = receivedPyg + Math.round(receivedBrl * safeRate);
    }

    return {
      totalCostPyg,
      referenceRetailPyg,
      itemsPygTotal,
      receivedPyg,
      receivedBrl,
      totalRevenuePyg,
      realProfitPyg: totalRevenuePyg - totalCostPyg,
      usedRate,
    };
  }, [
    enrichedLines,
    singleCurrency,
    singleBrlOverrideRaw,
    singleMixedPygRaw,
    singleMixedBrlRaw,
    exchangeRate,
  ]);

  const raffleSummary = useMemo(() => {
    return calculateRaffleSummary({
      items: enrichedLines.map((l) => ({
        quantity: l.quantity,
        unitCostPyg: l.unitCostPyg,
        unitReferencePricePyg: l.unitReferencePricePyg,
      })),
      inputMode: raffleInputMode,
      directPyg: parseIntegerInput(directPygRaw),
      directBrl: parseDecimalInput(directBrlRaw),
      numbersPygQty: parseIntegerInput(numbersPygQtyRaw),
      numberPricePyg: parseIntegerInput(numberPricePygRaw),
      numbersBrlQty: parseIntegerInput(numbersBrlQtyRaw),
      numberPriceBrl: parseDecimalInput(numberPriceBrlRaw),
      fallbackExchangeRate: exchangeRate,
    });
  }, [
    enrichedLines,
    raffleInputMode,
    directPygRaw,
    directBrlRaw,
    numbersPygQtyRaw,
    numberPricePygRaw,
    numbersBrlQtyRaw,
    numberPriceBrlRaw,
    exchangeRate,
  ]);

  const activeSummary = saleType === 'raffle' ? raffleSummary : singleSummary;
  const needsManualRate =
    (saleType === 'single' && singleCurrency !== 'PYG') ||
    (saleType === 'raffle' && !raffleSummary.isImpliedRate && raffleSummary.receivedBrl > 0);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (enrichedLines.length === 0) {
      showToast('Adicione pelo menos um item do estoque.', 'error');
      return;
    }

    if (needsManualRate && exchangeRate <= 0) {
      showToast('Informe a cotação R$ → Gs. para converter o valor em Real.', 'error');
      return;
    }

    if (saleType === 'raffle' && raffleSummary.totalRevenuePyg <= 0) {
      showToast('Informe o valor arrecadado ou os números em Gs. / R$.', 'error');
      return;
    }

    const usedExchangeRate =
      saleType === 'raffle'
        ? raffleSummary.receivedBrl > 0 && raffleSummary.effectiveExchangeRate > 0
          ? raffleSummary.effectiveExchangeRate
          : null
        : singleSummary.usedRate;

    setSubmitting(true);
    try {
      await submitSale({
        saleDate,
        saleType,
        title:
          title.trim() ||
          (saleType === 'raffle' ? 'Kit / Tapadita Chimarrão & Tereré' : 'Venda avulsa'),
        raffleInputMode: saleType === 'raffle' ? raffleInputMode : null,
        raffleNumbersQty:
          saleType === 'raffle' && raffleInputMode === 'numbers'
            ? parseIntegerInput(numbersPygQtyRaw)
            : null,
        raffleNumberPricePyg:
          saleType === 'raffle' && raffleInputMode === 'numbers'
            ? parseIntegerInput(numberPricePygRaw)
            : null,
        raffleNumbersBrlQty:
          saleType === 'raffle' && raffleInputMode === 'numbers'
            ? parseIntegerInput(numbersBrlQtyRaw)
            : null,
        raffleNumberPriceBrl:
          saleType === 'raffle' && raffleInputMode === 'numbers'
            ? parseDecimalInput(numberPriceBrlRaw)
            : null,
        exchangeRate: usedExchangeRate,
        receivedPyg: activeSummary.receivedPyg,
        receivedBrl: activeSummary.receivedBrl,
        referenceRetailPyg: activeSummary.referenceRetailPyg,
        totalRevenuePyg: activeSummary.totalRevenuePyg,
        items: enrichedLines.map((l) => ({
          productId: l.productId,
          quantity: l.quantity,
          unitReferencePricePyg: l.unitReferencePricePyg,
          unitSoldPricePyg: saleType === 'single' ? l.unitSoldPricePyg : null,
        })),
      });

      setLines([]);
      setTitle('');
      setDirectPygRaw('');
      setDirectBrlRaw('');
      setSingleBrlOverrideRaw('');
      setSingleMixedPygRaw('');
      setSingleMixedBrlRaw('');
      onComplete();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao registrar venda.';
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white rounded-2xl border border-stone-200/90 shadow-xs p-4 space-y-3.5"
    >
      {/* Switch Venda Avulsa vs Kit / Sorteio */}
      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-stone-100">
        <button
          type="button"
          onClick={() => setSaleType('single')}
          className={`h-9 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
            saleType === 'single'
              ? 'bg-white text-[#155E42] shadow-xs'
              : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          <ShoppingCart className="w-3.5 h-3.5" />
          <span>Venda Avulsa</span>
        </button>

        <button
          type="button"
          onClick={() => setSaleType('raffle')}
          className={`h-9 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
            saleType === 'raffle'
              ? 'bg-white text-amber-800 shadow-xs'
              : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          <Ticket className="w-3.5 h-3.5" />
          <span>Kit / Sorteio</span>
        </button>
      </div>

      {/* Data e Título */}
      <div className="grid grid-cols-5 gap-2">
        <div className="col-span-2">
          <label htmlFor="sale-date" className="block text-[11px] font-semibold text-stone-700 mb-1">
            Data
          </label>
          <input
            id="sale-date"
            type="date"
            required
            value={saleDate}
            onChange={(e) => setSaleDate(e.target.value)}
            className="w-full h-10 px-2.5 rounded-xl border border-stone-300 bg-stone-50/70 text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#155E42] focus:bg-white"
          />
        </div>
        <div className="col-span-3">
          <label htmlFor="sale-title" className="block text-[11px] font-semibold text-stone-700 mb-1">
            {saleType === 'raffle' ? 'Nome do Kit / Tapadita' : 'Descrição / Cliente'}
          </label>
          <input
            id="sale-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={saleType === 'raffle' ? 'Ex: Tapadita Kit Tereré #01' : 'Ex: Cliente balcão'}
            className="w-full h-10 px-3 rounded-xl border border-stone-300 bg-stone-50/70 text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#155E42] focus:bg-white"
          />
        </div>
      </div>

      {/* Selecionar itens do estoque */}
      <div className="p-3 rounded-xl bg-stone-50 border border-stone-200/80 space-y-2">
        <label htmlFor="sale-product-select" className="block text-xs font-bold text-stone-800">
          {saleType === 'raffle' ? 'Montar itens do Kit / Sorteio' : 'Selecionar produto do estoque'}
        </label>

        {availableProducts.length === 0 ? (
          <p className="text-xs text-amber-800 bg-amber-50 p-2.5 rounded-lg border border-amber-200">
            Nenhum produto com saldo disponível. Registre uma compra na aba Compras.
          </p>
        ) : (
          <div className="grid grid-cols-12 gap-2">
            <select
              id="sale-product-select"
              value={selectedProductId || availableProducts[0]?.id || ''}
              onChange={(e) => setSelectedProductId(e.target.value)}
              className="col-span-8 h-10 px-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#155E42]"
            >
              {availableProducts.map((p) => {
                const used = usedQtyByProduct.get(p.id) ?? 0;
                const remaining = Math.max(0, p.stockQty - used);
                return (
                  <option key={p.id} value={p.id}>
                    {p.name} (disp: {remaining})
                  </option>
                );
              })}
            </select>

            <input
              type="text"
              inputMode="numeric"
              aria-label="Quantidade"
              value={lineQtyRaw}
              onChange={(e) => setLineQtyRaw(e.target.value)}
              className="col-span-2 h-10 px-2 rounded-xl border border-stone-300 bg-white text-xs text-center font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#155E42]"
            />

            <button
              type="button"
              onClick={handleAddLine}
              aria-label="Adicionar item à venda"
              className="col-span-2 h-10 rounded-xl bg-stone-900 hover:bg-stone-800 text-white flex items-center justify-center transition-colors"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Itens adicionados */}
      {enrichedLines.length > 0 && (
        <div className="space-y-2">
          {enrichedLines.map((line) => (
            <div
              key={line.id}
              className="p-2.5 rounded-xl border border-stone-200 bg-white flex items-center justify-between gap-2"
            >
              <div className="min-w-0 flex-1">
                <p className="text-xs font-extrabold text-stone-900 truncate">
                  {line.quantity}x {line.product.name}
                </p>
                <p className="text-[11px] text-stone-500 tabular-nums">
                  Custo: {formatGs(line.unitCostPyg)} · Sugerido:{' '}
                  {formatGs(line.unitReferencePricePyg)}
                </p>
              </div>

              {saleType === 'single' && (
                <div className="w-28 shrink-0">
                  <label className="block text-[9px] font-bold text-stone-500 uppercase">
                    Preço Un. (Gs.)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={String(line.unitSoldPricePyg)}
                    onChange={(e) => handleUpdateLinePrice(line.id, e.target.value)}
                    className="w-full h-8 px-2 rounded-lg border border-stone-300 text-xs font-bold text-right tabular-nums focus:outline-none focus:ring-2 focus:ring-[#155E42]"
                  />
                </div>
              )}

              <button
                type="button"
                onClick={() => handleRemoveLine(line.id)}
                aria-label={`Remover ${line.product.name}`}
                className="p-1.5 rounded-lg text-stone-400 hover:text-red-600 hover:bg-red-50"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Recebimento Venda Avulsa: Gs., R$ ou Misto + Cotação */}
      {saleType === 'single' && enrichedLines.length > 0 && (
        <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200/80 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-emerald-950">Moeda do Recebimento</span>
          </div>

          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-emerald-100/70">
            {(
              [
                { id: 'PYG', label: 'Em Gs.' },
                { id: 'BRL', label: 'Em R$' },
                { id: 'MIXED', label: 'Gs. + R$' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSingleCurrency(opt.id)}
                className={`h-8 rounded-lg text-[11px] font-bold transition-all ${
                  singleCurrency === opt.id
                    ? 'bg-white text-[#155E42] shadow-xs'
                    : 'text-emerald-900/75'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {singleCurrency !== 'PYG' && (
            <div className="space-y-2">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="sale-exchange-rate"
                    className="text-[11px] font-semibold text-emerald-950"
                  >
                    Cotação R$ → Gs.
                  </label>
                  <button
                    type="button"
                    onClick={() => void handleSuggestRate()}
                    disabled={fetchingRate}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#155E42] hover:underline disabled:opacity-60"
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
                  id="sale-exchange-rate"
                  type="text"
                  inputMode="decimal"
                  value={exchangeRateRaw}
                  onChange={(e) => setExchangeRateRaw(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border border-emerald-300 bg-white text-xs font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#155E42]"
                />
              </div>

              {singleCurrency === 'BRL' ? (
                <div>
                  <label
                    htmlFor="single-brl-amount"
                    className="block text-[11px] font-semibold text-emerald-950 mb-1"
                  >
                    Valor cobrado em Real (R$) — sugerido:{' '}
                    {exchangeRate > 0
                      ? formatBrl(singleSummary.itemsPygTotal / exchangeRate)
                      : 'R$ 0,00'}
                  </label>
                  <input
                    id="single-brl-amount"
                    type="text"
                    inputMode="decimal"
                    value={singleBrlOverrideRaw}
                    onChange={(e) => setSingleBrlOverrideRaw(e.target.value)}
                    placeholder={
                      exchangeRate > 0
                        ? (singleSummary.itemsPygTotal / exchangeRate).toFixed(2)
                        : '0.00'
                    }
                    className="w-full h-10 px-3 rounded-xl border border-emerald-300 bg-white text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#155E42]"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label
                      htmlFor="single-mixed-pyg"
                      className="block text-[11px] font-semibold text-emerald-950 mb-1"
                    >
                      Recebido em Gs.
                    </label>
                    <input
                      id="single-mixed-pyg"
                      type="text"
                      inputMode="numeric"
                      value={singleMixedPygRaw}
                      onChange={(e) => setSingleMixedPygRaw(e.target.value)}
                      placeholder="0"
                      className="w-full h-10 px-3 rounded-xl border border-emerald-300 bg-white text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#155E42]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="single-mixed-brl"
                      className="block text-[11px] font-semibold text-emerald-950 mb-1"
                    >
                      Recebido em R$
                    </label>
                    <input
                      id="single-mixed-brl"
                      type="text"
                      inputMode="decimal"
                      value={singleMixedBrlRaw}
                      onChange={(e) => setSingleMixedBrlRaw(e.target.value)}
                      placeholder="0,00"
                      className="w-full h-10 px-3 rounded-xl border border-emerald-300 bg-white text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#155E42]"
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Arrecadação do Kit / Sorteio (Tapadita em Gs. + R$) */}
      {saleType === 'raffle' && (
        <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/80 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-amber-800" />
              <span className="text-xs font-extrabold text-amber-950">
                Resumo do Kit / Tapadita
              </span>
            </div>
          </div>

          {/* Custo somado vs Valor de referência se vendido avulso */}
          <div className="grid grid-cols-2 gap-2">
            <div className="p-2.5 rounded-xl bg-white border border-amber-200/70">
              <span className="block text-[10px] font-semibold text-stone-500">
                Custo Real Somado
              </span>
              <span className="text-xs font-extrabold text-stone-900 tabular-nums">
                {formatGs(raffleSummary.totalCostPyg)}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-white border border-amber-200/70">
              <span className="block text-[10px] font-semibold text-emerald-700">
                Ref. Vendido Avulso
              </span>
              <span className="text-xs font-extrabold text-[#155E42] tabular-nums">
                {formatGs(raffleSummary.referenceRetailPyg)}
              </span>
            </div>
          </div>

          {/* Modo Por Números (Gs. + R$) vs Valor Direto (Gs. + R$) */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-amber-100/70">
            <button
              type="button"
              onClick={() => setRaffleInputMode('numbers')}
              className={`h-8 rounded-lg text-[11px] font-bold transition-all ${
                raffleInputMode === 'numbers'
                  ? 'bg-white text-amber-950 shadow-xs'
                  : 'text-amber-900/75'
              }`}
            >
              Por Números (Gs. + R$)
            </button>
            <button
              type="button"
              onClick={() => setRaffleInputMode('direct')}
              className={`h-8 rounded-lg text-[11px] font-bold transition-all ${
                raffleInputMode === 'direct'
                  ? 'bg-white text-amber-950 shadow-xs'
                  : 'text-amber-900/75'
              }`}
            >
              Valor Direto
            </button>
          </div>

          {raffleInputMode === 'numbers' ? (
            <div className="space-y-2.5">
              {/* Bloco Números em Guarani */}
              <div className="p-2.5 rounded-xl bg-white border border-amber-200/80 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold text-stone-800">
                    Números em Guarani (Gs.)
                  </span>
                  <span className="text-[11px] font-bold text-[#155E42] tabular-nums">
                    {formatGs(raffleSummary.receivedPyg)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label
                      htmlFor="raffle-qty-pyg"
                      className="block text-[10px] font-semibold text-stone-600 mb-0.5"
                    >
                      Qtd. Números (Gs.)
                    </label>
                    <input
                      id="raffle-qty-pyg"
                      type="text"
                      inputMode="numeric"
                      value={numbersPygQtyRaw}
                      onChange={(e) => setNumbersPygQtyRaw(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg border border-stone-300 bg-stone-50/70 text-xs font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="raffle-price-pyg"
                      className="block text-[10px] font-semibold text-stone-600 mb-0.5"
                    >
                      Preço do Número (Gs.)
                    </label>
                    <input
                      id="raffle-price-pyg"
                      type="text"
                      inputMode="numeric"
                      value={numberPricePygRaw}
                      onChange={(e) => setNumberPricePygRaw(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg border border-stone-300 bg-stone-50/70 text-xs font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* Bloco Números em Real */}
              <div className="p-2.5 rounded-xl bg-white border border-amber-200/80 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold text-stone-800">
                    Números em Real (R$)
                  </span>
                  <span className="text-[11px] font-bold text-amber-800 tabular-nums">
                    {formatBrl(raffleSummary.receivedBrl)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label
                      htmlFor="raffle-qty-brl"
                      className="block text-[10px] font-semibold text-stone-600 mb-0.5"
                    >
                      Qtd. Números (R$)
                    </label>
                    <input
                      id="raffle-qty-brl"
                      type="text"
                      inputMode="numeric"
                      value={numbersBrlQtyRaw}
                      onChange={(e) => setNumbersBrlQtyRaw(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg border border-stone-300 bg-stone-50/70 text-xs font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="raffle-price-brl"
                      className="block text-[10px] font-semibold text-stone-600 mb-0.5"
                    >
                      Preço do Número (R$)
                    </label>
                    <input
                      id="raffle-price-brl"
                      type="text"
                      inputMode="decimal"
                      value={numberPriceBrlRaw}
                      onChange={(e) => setNumberPriceBrlRaw(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg border border-stone-300 bg-stone-50/70 text-xs font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-600 focus:bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* Cotação automática (Preço Gs ÷ Preço R$) ou manual */}
              {raffleSummary.isImpliedRate ? (
                <div className="p-2.5 rounded-xl bg-amber-100/80 border border-amber-300/70 flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-amber-950">
                    Cotação da Tapadita (Gs. ÷ R$):
                  </span>
                  <span className="font-extrabold text-amber-950 tabular-nums">
                    1 R$ = {formatRate(raffleSummary.effectiveExchangeRate)} Gs.
                  </span>
                </div>
              ) : (
                raffleSummary.receivedBrl > 0 && (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label
                        htmlFor="raffle-exchange-rate"
                        className="text-[11px] font-semibold text-amber-950"
                      >
                        Cotação R$ → Gs.
                      </label>
                      <button
                        type="button"
                        onClick={() => void handleSuggestRate()}
                        disabled={fetchingRate}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-900 hover:underline"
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
                      id="raffle-exchange-rate"
                      type="text"
                      inputMode="decimal"
                      value={exchangeRateRaw}
                      onChange={(e) => setExchangeRateRaw(e.target.value)}
                      className="w-full h-9 px-3 rounded-xl border border-amber-300 bg-white text-xs font-bold tabular-nums"
                    />
                  </div>
                )
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="raffle-direct-pyg"
                    className="block text-[11px] font-semibold text-amber-950 mb-1"
                  >
                    Recebido em Gs.
                  </label>
                  <input
                    id="raffle-direct-pyg"
                    type="text"
                    inputMode="numeric"
                    value={directPygRaw}
                    onChange={(e) => setDirectPygRaw(e.target.value)}
                    placeholder="250000"
                    className="w-full h-10 px-3 rounded-xl border border-amber-300 bg-white text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-600"
                  />
                </div>
                <div>
                  <label
                    htmlFor="raffle-direct-brl"
                    className="block text-[11px] font-semibold text-amber-950 mb-1"
                  >
                    Recebido em R$
                  </label>
                  <input
                    id="raffle-direct-brl"
                    type="text"
                    inputMode="decimal"
                    value={directBrlRaw}
                    onChange={(e) => setDirectBrlRaw(e.target.value)}
                    placeholder="0,00"
                    className="w-full h-10 px-3 rounded-xl border border-amber-300 bg-white text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-600"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="raffle-direct-rate"
                    className="text-[11px] font-semibold text-amber-950"
                  >
                    Cotação R$ → Gs. (para parte em R$)
                  </label>
                  <button
                    type="button"
                    onClick={() => void handleSuggestRate()}
                    disabled={fetchingRate}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-900 hover:underline"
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
                  id="raffle-direct-rate"
                  type="text"
                  inputMode="decimal"
                  value={exchangeRateRaw}
                  onChange={(e) => setExchangeRateRaw(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border border-amber-300 bg-white text-xs font-bold tabular-nums"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Resumo Financeiro da Operação */}
      {enrichedLines.length > 0 && (
        <div className="p-3 rounded-xl bg-stone-900 text-white space-y-2">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div>
              <span className="block text-[10px] text-stone-400">Custo Real</span>
              <span className="text-xs font-bold tabular-nums">
                {formatGs(activeSummary.totalCostPyg)}
              </span>
            </div>
            <div>
              <span className="block text-[10px] text-stone-400">Total (eq. Gs.)</span>
              <span className="text-xs font-extrabold text-emerald-300 tabular-nums">
                {formatGs(activeSummary.totalRevenuePyg)}
              </span>
            </div>
            <div>
              <span className="block text-[10px] text-stone-400">Lucro Real</span>
              <span
                className={`text-xs font-extrabold tabular-nums ${
                  activeSummary.realProfitPyg >= 0 ? 'text-amber-300' : 'text-red-400'
                }`}
              >
                {formatGs(activeSummary.realProfitPyg)}
              </span>
            </div>
          </div>

          {(activeSummary.receivedPyg > 0 || activeSummary.receivedBrl > 0) && (
            <div className="pt-2 border-t border-stone-700/80 flex items-center justify-between text-[11px] text-stone-300 tabular-nums">
              <span>Entra no Caixa:</span>
              <span className="font-bold text-white">
                {activeSummary.receivedPyg > 0 ? formatGs(activeSummary.receivedPyg) : ''}
                {activeSummary.receivedPyg > 0 && activeSummary.receivedBrl > 0 ? ' + ' : ''}
                {activeSummary.receivedBrl > 0 ? formatBrl(activeSummary.receivedBrl) : ''}
              </span>
            </div>
          )}
        </div>
      )}

      <button
        type="submit"
        disabled={submitting || enrichedLines.length === 0}
        className="w-full h-12 rounded-xl bg-[#155E42] hover:bg-[#0F4C35] active:scale-[0.99] text-white font-bold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-45 shadow-sm"
      >
        <span>
          {submitting
            ? 'Salvando...'
            : saleType === 'raffle'
              ? 'Registrar Sorteio e Baixar Estoque'
              : 'Registrar Venda e Baixar Estoque'}
        </span>
        <ArrowRight className="w-4 h-4" />
      </button>
    </form>
  );
}
