import { ArrowRight, Layers, Plus, ShoppingCart, Ticket, Trash2 } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { useApp } from '../../context/AppContext';
import {
  calculateProductPricing,
  calculateRaffleSummary,
  formatGs,
  parseIntegerInput,
} from '../../domain/pricing';
import type { RaffleInputMode, SaleType } from '../../types/domain';

interface DraftSaleLine {
  id: string;
  productId: string;
  quantity: number;
  unitSoldPricePyg: number;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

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
  const [saleDate, setSaleDate] = useState(todayIso);
  const [title, setTitle] = useState('');

  // Kit/Raffle revenue mode
  const [raffleInputMode, setRaffleInputMode] = useState<RaffleInputMode>('numbers');
  const [directRevenueRaw, setDirectRevenueRaw] = useState('');
  const [numbersQtyRaw, setNumbersQtyRaw] = useState('50');
  const [numberPriceRaw, setNumberPriceRaw] = useState('5000');

  // Line builder
  const [selectedProductId, setSelectedProductId] = useState('');
  const [lineQtyRaw, setLineQtyRaw] = useState('1');
  const [lines, setLines] = useState<DraftSaleLine[]>([]);
  const [submitting, setSubmitting] = useState(false);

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

    const pricing = calculateProductPricing(product.realUnitCostPyg, settings);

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
        const pricing = calculateProductPricing(product.realUnitCostPyg, settings);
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
    const totalRevenuePyg = enrichedLines.reduce(
      (sum, l) => sum + l.quantity * l.unitSoldPricePyg,
      0
    );
    return {
      totalCostPyg,
      referenceRetailPyg,
      totalRevenuePyg,
      realProfitPyg: totalRevenuePyg - totalCostPyg,
    };
  }, [enrichedLines]);

  const raffleSummary = useMemo(() => {
    return calculateRaffleSummary({
      items: enrichedLines.map((l) => ({
        quantity: l.quantity,
        unitCostPyg: l.unitCostPyg,
        unitReferencePricePyg: l.unitReferencePricePyg,
      })),
      inputMode: raffleInputMode,
      directRevenuePyg: parseIntegerInput(directRevenueRaw),
      numbersQty: parseIntegerInput(numbersQtyRaw),
      numberPricePyg: parseIntegerInput(numberPriceRaw),
    });
  }, [enrichedLines, raffleInputMode, directRevenueRaw, numbersQtyRaw, numberPriceRaw]);

  const activeSummary = saleType === 'raffle' ? raffleSummary : singleSummary;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (enrichedLines.length === 0) {
      showToast('Adicione pelo menos um item do estoque.', 'error');
      return;
    }

    if (saleType === 'raffle' && raffleSummary.totalRevenuePyg <= 0) {
      showToast('Informe o valor arrecadado ou os números do sorteio.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await submitSale({
        saleDate,
        saleType,
        title:
          title.trim() ||
          (saleType === 'raffle' ? 'Sorteio de Kit Chimarrão / Tereré' : 'Venda avulsa'),
        raffleInputMode: saleType === 'raffle' ? raffleInputMode : null,
        raffleNumbersQty:
          saleType === 'raffle' && raffleInputMode === 'numbers'
            ? parseIntegerInput(numbersQtyRaw)
            : null,
        raffleNumberPricePyg:
          saleType === 'raffle' && raffleInputMode === 'numbers'
            ? parseIntegerInput(numberPriceRaw)
            : null,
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
      setDirectRevenueRaw('');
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
            {saleType === 'raffle' ? 'Nome do Kit / Sorteio' : 'Descrição / Cliente'}
          </label>
          <input
            id="sale-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={saleType === 'raffle' ? 'Ex: Kit Tereré #01' : 'Ex: Cliente balcão'}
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

      {/* Arrecadação do Kit / Sorteio */}
      {saleType === 'raffle' && (
        <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/80 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-amber-800" />
              <span className="text-xs font-extrabold text-amber-950">Resumo do Kit & Sorteio</span>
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

          {/* Modo Direto vs Qtd. de Números x Valor do Número */}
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
              Por Números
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
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor="raffle-qty"
                  className="block text-[11px] font-semibold text-amber-950 mb-1"
                >
                  Qtd. de Números
                </label>
                <input
                  id="raffle-qty"
                  type="text"
                  inputMode="numeric"
                  value={numbersQtyRaw}
                  onChange={(e) => setNumbersQtyRaw(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-amber-300 bg-white text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
              </div>
              <div>
                <label
                  htmlFor="raffle-price"
                  className="block text-[11px] font-semibold text-amber-950 mb-1"
                >
                  Valor do Número (Gs.)
                </label>
                <input
                  id="raffle-price"
                  type="text"
                  inputMode="numeric"
                  value={numberPriceRaw}
                  onChange={(e) => setNumberPriceRaw(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-amber-300 bg-white text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
              </div>
            </div>
          ) : (
            <div>
              <label
                htmlFor="raffle-direct-revenue"
                className="block text-[11px] font-semibold text-amber-950 mb-1"
              >
                Total Arrecadado (Gs.)
              </label>
              <input
                id="raffle-direct-revenue"
                type="text"
                inputMode="numeric"
                value={directRevenueRaw}
                onChange={(e) => setDirectRevenueRaw(e.target.value)}
                placeholder="250000"
                className="w-full h-10 px-3 rounded-xl border border-amber-300 bg-white text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-600"
              />
            </div>
          )}
        </div>
      )}

      {/* Resumo Financeiro da Operação */}
      {enrichedLines.length > 0 && (
        <div className="p-3 rounded-xl bg-stone-900 text-white grid grid-cols-3 gap-2 text-center">
          <div>
            <span className="block text-[10px] text-stone-400">Custo Real</span>
            <span className="text-xs font-bold tabular-nums">
              {formatGs(activeSummary.totalCostPyg)}
            </span>
          </div>
          <div>
            <span className="block text-[10px] text-stone-400">
              {saleType === 'raffle' ? 'Arrecadado' : 'Total Venda'}
            </span>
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
