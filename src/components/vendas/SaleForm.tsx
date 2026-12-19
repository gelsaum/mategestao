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
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useApp } from '../../context/AppContext';
import { useConfirm } from '../../context/ConfirmContext';
import { addDaysIso, formatMoneyByCurrency, generateInstallmentSchedule } from '../../domain/credit';
import {
  calculateProductPricing,
  calculateRaffleSummary,
  formatBrl,
  formatGs,
  formatRate,
  getLocalTodayIso,
  getProductEffectiveProfitPercent,
  getProductPricingCost,
  parseDecimalInput,
  parseExchangeRateInput,
  parseIntegerInput,
} from '../../domain/pricing';
import { fetchBrlToPygRate } from '../../services/exchangeRate';
import type { CashCurrency, RaffleInputMode, Sale, SaleType } from '../../types/domain';
import { ProductPhotoModal } from '../common/ProductPhotoModal';
import { ProductSearchSelect } from '../common/ProductSearchSelect';
import { ProductThumb } from '../common/ProductThumb';
import type { QuotePrefillPayload } from '../orcamento/OrcamentoView';
import { InstallmentSection } from './InstallmentSection';

interface DraftSaleLine {
  id: string;
  productId: string;
  quantity: number;
  unitSoldPricePyg: number;
}

type SinglePaymentCurrency = 'PYG' | 'BRL' | 'MIXED';
type PaymentTerm = 'cash' | 'credit';

interface SaleFormProps {
  onComplete: () => void;
  creditPrefill?: QuotePrefillPayload | null;
  onConsumeCreditPrefill?: () => void;
  editingSale?: Sale | null;
  onCancelEdit?: () => void;
}

export function SaleForm({
  onComplete,
  creditPrefill,
  onConsumeCreditPrefill,
  editingSale,
  onCancelEdit,
}: SaleFormProps) {
  const { products, settings, submitSale, editSale, submitCreditAccount, showToast } = useApp();
  const confirm = useConfirm();

  const reservedEditQtyByProduct = useMemo(() => {
    const map = new Map<string, number>();
    if (!editingSale) return map;
    for (const item of editingSale.items) {
      map.set(item.productId, (map.get(item.productId) ?? 0) + item.quantity);
    }
    return map;
  }, [editingSale]);

  const availableProducts = useMemo(
    () =>
      products.filter(
        (p) => p.stockQty + (reservedEditQtyByProduct.get(p.id) ?? 0) > 0
      ),
    [products, reservedEditQtyByProduct]
  );

  const today = getLocalTodayIso();

  const [saleType, setSaleType] = useState<SaleType>('single');
  const [paymentTerm, setPaymentTerm] = useState<PaymentTerm>('cash');
  const [saleDate, setSaleDate] = useState(today);
  const [title, setTitle] = useState('');

  // Cotação para vendas / kits em R$
  const [exchangeRateRaw, setExchangeRateRaw] = useState('1400');
  const [fetchingRate, setFetchingRate] = useState(false);

  // Venda Avulsa À Vista payment currency
  const [singleCurrency, setSingleCurrency] = useState<SinglePaymentCurrency>('PYG');
  const [singleBrlOverrideRaw, setSingleBrlOverrideRaw] = useState('');
  const [singleMixedPygRaw, setSingleMixedPygRaw] = useState('');
  const [singleMixedBrlRaw, setSingleMixedBrlRaw] = useState('');

  // Venda Avulsa Prestação / Crédito state
  const [creditCustomerName, setCreditCustomerName] = useState('');
  const [creditCustomerPhone, setCreditCustomerPhone] = useState('');
  const [creditCurrency, setCreditCurrency] = useState<CashCurrency>('PYG');
  const [creditTotalOverrideRaw, setCreditTotalOverrideRaw] = useState('');
  const [creditSurchargeRaw, setCreditSurchargeRaw] = useState('0');
  const [creditDownPaymentRaw, setCreditDownPaymentRaw] = useState('0');
  const [creditCountRaw, setCreditCountRaw] = useState('2');
  const [creditFirstDueDate, setCreditFirstDueDate] = useState(() => addDaysIso(today, 30));
  const [creditIntervalDaysRaw, setCreditIntervalDaysRaw] = useState('30');
  const [creditAlertDaysRaw, setCreditAlertDaysRaw] = useState('3');
  const [creditDeductStock, setCreditDeductStock] = useState(true);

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
  const [photoModalProductId, setPhotoModalProductId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const exchangeRate = parseExchangeRateInput(exchangeRateRaw);

  const productMap = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  const photoModalProduct = productMap.get(photoModalProductId ?? '') ?? null;

  // Apply quote handoff from Orçamento -> Enviar para Venda / Parcelar no Crédito
  useEffect(() => {
    if (!creditPrefill) return;
    setSaleType('single');
    setPaymentTerm(creditPrefill.paymentTerm);
    setTitle(
      creditPrefill.paymentTerm === 'cash'
        ? creditPrefill.customerName || creditPrefill.description
        : creditPrefill.description
    );
    setCreditSurchargeRaw('0');

    const lowStockNames: string[] = [];
    const mappedLines: DraftSaleLine[] = creditPrefill.items
      .map((item, idx) => {
        const prod = productMap.get(item.productId);
        if (!prod) return null;
        if (item.quantity > prod.stockQty) {
          lowStockNames.push(prod.name);
        }
        const pricingCost = getProductPricingCost(prod, settings.costBasis ?? 'replacement');
        const effectiveProfit = getProductEffectiveProfitPercent(prod, settings.profitPercent);
        const pricing = calculateProductPricing(pricingCost, {
          ...settings,
          profitPercent: effectiveProfit,
        });
        return {
          id: `prefill-${idx}-${Date.now()}`,
          productId: prod.id,
          quantity: item.quantity,
          unitSoldPricePyg: item.unitPricePyg ?? pricing.suggestedPricePyg,
        };
      })
      .filter((l): l is DraftSaleLine => l !== null);

    if (creditPrefill.paymentTerm === 'cash') {
      setSingleCurrency('PYG');
    } else {
      setCreditCustomerName(creditPrefill.customerName ?? '');
      setCreditCurrency('PYG');
      setCreditTotalOverrideRaw(
        mappedLines.length > 0 ? '' : String(creditPrefill.totalAmountPyg)
      );
      setCreditDeductStock(lowStockNames.length === 0);
    }

    if (creditPrefill.exchangeRate && creditPrefill.exchangeRate > 0) {
      setExchangeRateRaw(String(creditPrefill.exchangeRate));
    }

    setLines(mappedLines);
    if (lowStockNames.length > 0) {
      showToast(
        creditPrefill.paymentTerm === 'credit'
          ? `Atenção: ${lowStockNames.join(', ')} sem saldo em estoque (baixa automática desmarcada).`
          : `Atenção: ${lowStockNames.join(', ')} sem saldo suficiente no estoque.`,
        'info'
      );
    }
    onConsumeCreditPrefill?.();
  }, [creditPrefill, productMap, settings, showToast, onConsumeCreditPrefill]);

  // Populate form when editing an existing sale from history
  useEffect(() => {
    if (!editingSale) return;
    setSaleType(editingSale.saleType);
    setPaymentTerm('cash');
    setSaleDate(editingSale.saleDate);
    setTitle(editingSale.title ?? '');
    setExchangeRateRaw(
      editingSale.exchangeRate && editingSale.exchangeRate >= 100
        ? String(editingSale.exchangeRate)
        : '1400'
    );

    if (editingSale.saleType === 'single') {
      if (editingSale.receivedPyg > 0 && editingSale.receivedBrl > 0) {
        setSingleCurrency('MIXED');
        setSingleMixedPygRaw(String(Math.round(editingSale.receivedPyg)));
        setSingleMixedBrlRaw(String(editingSale.receivedBrl));
        setSingleBrlOverrideRaw('');
      } else if (editingSale.receivedBrl > 0) {
        setSingleCurrency('BRL');
        setSingleBrlOverrideRaw(String(editingSale.receivedBrl));
        setSingleMixedPygRaw('');
        setSingleMixedBrlRaw('');
      } else {
        setSingleCurrency('PYG');
        setSingleBrlOverrideRaw('');
        setSingleMixedPygRaw('');
        setSingleMixedBrlRaw('');
      }
    } else {
      setRaffleInputMode(editingSale.raffleInputMode ?? 'direct');
      setDirectPygRaw(
        editingSale.receivedPyg > 0 ? String(Math.round(editingSale.receivedPyg)) : ''
      );
      setDirectBrlRaw(editingSale.receivedBrl > 0 ? String(editingSale.receivedBrl) : '');
      setNumbersPygQtyRaw(String(editingSale.raffleNumbersQty ?? 0));
      setNumberPricePygRaw(String(editingSale.raffleNumberPricePyg ?? 0));
      setNumbersBrlQtyRaw(String(editingSale.raffleNumbersBrlQty ?? 0));
      setNumberPriceBrlRaw(String(editingSale.raffleNumberPriceBrl ?? 0));
    }

    setLines(
      editingSale.items.map((item, idx) => ({
        id: `edit-line-${idx}-${item.id}`,
        productId: item.productId,
        quantity: item.quantity,
        unitSoldPricePyg: item.unitSoldPricePyg ?? item.unitReferencePricePyg,
      }))
    );
  }, [editingSale]);

  const usedQtyByProduct = useMemo(() => {
    const map = new Map<string, number>();
    for (const line of lines) {
      map.set(line.productId, (map.get(line.productId) ?? 0) + line.quantity);
    }
    return map;
  }, [lines]);

  const saleProductOptions = useMemo(
    () =>
      availableProducts.map((p) => {
        const used = usedQtyByProduct.get(p.id) ?? 0;
        const maxAvailable = p.stockQty + (reservedEditQtyByProduct.get(p.id) ?? 0);
        const remaining = Math.max(0, maxAvailable - used);
        return {
          id: p.id,
          name: p.name,
          metaText: `Disp: ${remaining}`,
          thumbnailUrl: p.images[0]?.url ?? null,
        };
      }),
    [availableProducts, usedQtyByProduct, reservedEditQtyByProduct]
  );

  async function handleSuggestRate() {
    setFetchingRate(true);
    try {
      const quote = await fetchBrlToPygRate({ side: 'buy' });
      setExchangeRateRaw(String(quote.rate));
      const suffix =
        quote.sellRate != null ? ` (Venda: ${quote.sellRate.toLocaleString('pt-BR')} Gs.)` : '';
      showToast(
        `${quote.source} · Compra: ${quote.rate.toLocaleString('pt-BR')} Gs.${suffix}`,
        'info'
      );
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
    const maxAvailable = product.stockQty + (reservedEditQtyByProduct.get(product.id) ?? 0);
    if (alreadyUsed + qty > maxAvailable) {
      showToast(
        `Saldo insuficiente para "${product.name}". Disponível restante: ${maxAvailable - alreadyUsed} un.`,
        'error'
      );
      return;
    }

    const pricingCost = getProductPricingCost(product, settings.costBasis ?? 'replacement');
    const effectiveProfit = getProductEffectiveProfitPercent(product, settings.profitPercent);
    const pricing = calculateProductPricing(pricingCost, {
      ...settings,
      profitPercent: effectiveProfit,
    });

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

  async function handleRemoveLine(lineId: string, productName: string) {
    const ok = await confirm({
      title: 'Remover item?',
      message: `Tem certeza que deseja remover "${productName}" do pedido?`,
      confirmLabel: 'Sim, remover',
      variant: 'danger',
    });
    if (!ok) return;
    setLines((prev) => prev.filter((l) => l.id !== lineId));
  }

  const enrichedLines = useMemo(() => {
    return lines
      .map((line) => {
        const product = productMap.get(line.productId);
        if (!product) return null;
        const pricingCost = getProductPricingCost(product, settings.costBasis ?? 'replacement');
        const effectiveProfit = getProductEffectiveProfitPercent(product, settings.profitPercent);
        const pricing = calculateProductPricing(pricingCost, {
          ...settings,
          profitPercent: effectiveProfit,
        });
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

  // Installment calculations for Venda Avulsa -> Prestação
  const suggestedCreditTotal =
    creditCurrency === 'BRL'
      ? exchangeRate > 0
        ? Number((singleSummary.itemsPygTotal / exchangeRate).toFixed(2))
        : 0
      : singleSummary.itemsPygTotal;

  const creditBaseTotal = creditTotalOverrideRaw.trim()
    ? creditCurrency === 'BRL'
      ? parseDecimalInput(creditTotalOverrideRaw)
      : parseIntegerInput(creditTotalOverrideRaw)
    : suggestedCreditTotal;

  const creditSurchargePercent = Math.max(0, parseDecimalInput(creditSurchargeRaw));
  const creditSurchargeAmount =
    creditCurrency === 'BRL'
      ? Number((creditBaseTotal * (creditSurchargePercent / 100)).toFixed(2))
      : Math.round(creditBaseTotal * (creditSurchargePercent / 100));

  const creditEffectiveTotal =
    creditCurrency === 'BRL'
      ? Number((creditBaseTotal + creditSurchargeAmount).toFixed(2))
      : creditBaseTotal + creditSurchargeAmount;

  const creditDownPayment =
    creditCurrency === 'BRL'
      ? parseDecimalInput(creditDownPaymentRaw)
      : parseIntegerInput(creditDownPaymentRaw);

  const creditInstallmentsCount = Math.max(1, parseIntegerInput(creditCountRaw));
  const creditIntervalDays = Math.max(1, parseIntegerInput(creditIntervalDaysRaw));
  const creditAlertDays = Math.max(0, parseIntegerInput(creditAlertDaysRaw));

  const creditSchedule = useMemo(() => {
    try {
      if (creditEffectiveTotal <= 0 || creditDownPayment >= creditEffectiveTotal) {
        return [];
      }
      return generateInstallmentSchedule({
        totalAmount: creditEffectiveTotal,
        downPayment: creditDownPayment,
        installmentsCount: creditInstallmentsCount,
        firstDueDate: creditFirstDueDate,
        intervalDays: creditIntervalDays,
        currency: creditCurrency,
      });
    } catch {
      return [];
    }
  }, [
    creditEffectiveTotal,
    creditDownPayment,
    creditInstallmentsCount,
    creditFirstDueDate,
    creditIntervalDays,
    creditCurrency,
  ]);

  const isCreditMode = saleType === 'single' && paymentTerm === 'credit';
  const activeSummary = saleType === 'raffle' ? raffleSummary : singleSummary;
  const needsManualRate =
    (saleType === 'single' && paymentTerm === 'cash' && singleCurrency !== 'PYG') ||
    (saleType === 'raffle' && !raffleSummary.isImpliedRate && raffleSummary.receivedBrl > 0);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();

    if (isCreditMode) {
      if (!creditCustomerName.trim()) {
        showToast('Informe o nome do cliente para o parcelamento.', 'error');
        return;
      }
      if (creditEffectiveTotal <= 0) {
        showToast('Adicione itens ou informe o valor total do pedido.', 'error');
        return;
      }
      if (creditDownPayment >= creditEffectiveTotal) {
        showToast('A entrega deve ser menor que o valor total para parcelar o restante.', 'error');
        return;
      }

      if (enrichedLines.length > 0 && creditDeductStock) {
        const missing = enrichedLines.find((l) => l.quantity > l.product.stockQty);
        if (missing) {
          showToast(
            `Saldo insuficiente para "${missing.product.name}" (disp: ${missing.product.stockQty}). Desmarque "Dar baixa no estoque" se for encomenda ou ajuste o pedido.`,
            'error'
          );
          return;
        }
      }

      const autoDescription =
        title.trim() ||
        (enrichedLines.length > 0
          ? enrichedLines.map((l) => `${l.quantity}x ${l.product.name}`).join(', ')
          : `Venda ${creditInstallmentsCount}x`);

      const surchargeNote =
        creditSurchargePercent > 0
          ? `Acréscimo parcelamento: +${creditSurchargePercent}% (+${formatMoneyByCurrency(
              creditSurchargeAmount,
              creditCurrency
            )})`
          : undefined;

      const okCredit = await confirm({
        title: 'Salvar venda parcelada?',
        message: `Tem certeza que deseja salvar o parcelamento de ${creditCustomerName.trim()}?`,
        confirmLabel: 'Sim, salvar',
        variant: 'primary',
      });
      if (!okCredit) return;

      setSubmitting(true);
      try {
        await submitCreditAccount({
          customerName: creditCustomerName.trim(),
          customerPhone: creditCustomerPhone.trim() || undefined,
          description: autoDescription,
          saleDate,
          currency: creditCurrency,
          exchangeRate: creditCurrency === 'BRL' && exchangeRate > 0 ? exchangeRate : null,
          totalAmount: creditEffectiveTotal,
          downPayment: creditDownPayment,
          installmentsCount: creditInstallmentsCount,
          firstDueDate: creditFirstDueDate,
          intervalDays: creditIntervalDays,
          alertDaysBefore: creditAlertDays,
          notes: surchargeNote,
          items: enrichedLines.map((l) => ({
            productId: l.productId,
            quantity: l.quantity,
          })),
          deductStock: enrichedLines.length > 0 && creditDeductStock,
        });

        setLines([]);
        setTitle('');
        setCreditCustomerName('');
        setCreditCustomerPhone('');
        setCreditTotalOverrideRaw('');
        setCreditSurchargeRaw('0');
        setCreditDownPaymentRaw('0');
        onComplete();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Erro ao salvar prestação.', 'error');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (enrichedLines.length === 0) {
      showToast('Adicione pelo menos um item do estoque.', 'error');
      return;
    }

    const outOfStockLine = enrichedLines.find(
      (l) => l.quantity > l.product.stockQty + (reservedEditQtyByProduct.get(l.productId) ?? 0)
    );
    if (outOfStockLine) {
      const maxAvailable =
        outOfStockLine.product.stockQty + (reservedEditQtyByProduct.get(outOfStockLine.productId) ?? 0);
      showToast(
        `Saldo insuficiente para "${outOfStockLine.product.name}" (disp: ${maxAvailable}). Registre a compra primeiro ou remova o item.`,
        'error'
      );
      return;
    }

    if (needsManualRate && exchangeRate <= 0) {
      showToast('Informe a cotação R$ → Gs. para converter o valor em Real.', 'error');
      return;
    }

    if (needsManualRate && exchangeRate < 100) {
      showToast('Cotação inválida. Informe quantos Guaranis vale R$ 1 (ex: 1400).', 'error');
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

    const okSale = await confirm(
      editingSale
        ? {
            title: 'Salvar alterações da venda?',
            message:
              'Tem certeza que deseja salvar as alterações? O estoque e o Caixa serão recalculados.',
            confirmLabel: 'Sim, salvar',
            variant: 'primary',
          }
        : saleType === 'raffle'
          ? {
              title: 'Registrar sorteio?',
              message:
                'Tem certeza que deseja registrar este kit/sorteio e dar baixa no estoque?',
              confirmLabel: 'Sim, registrar',
              variant: 'primary',
            }
          : {
              title: 'Registrar venda?',
              message: 'Tem certeza que deseja registrar esta venda e dar baixa no estoque?',
              confirmLabel: 'Sim, registrar',
              variant: 'primary',
            }
    );
    if (!okSale) return;

    setSubmitting(true);
    const salePayload = {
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
    };

    try {
      if (editingSale) {
        await editSale(editingSale.id, salePayload);
      } else {
        await submitSale(salePayload);
      }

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
      {editingSale && (
        <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold text-amber-950 truncate">
              Editando: {editingSale.title || 'Venda'}
            </p>
            <p className="text-[10px] text-amber-800">
              Ao salvar, estoque e Caixa serão recalculados automaticamente.
            </p>
          </div>
          {onCancelEdit && (
            <button
              type="button"
              onClick={async () => {
                const ok = await confirm({
                  title: 'Cancelar edição?',
                  message:
                    'Tem certeza que deseja cancelar a edição desta venda? As alterações não salvas serão perdidas.',
                  confirmLabel: 'Sim, cancelar',
                  variant: 'danger',
                });
                if (!ok) return;
                setLines([]);
                setTitle('');
                setDirectPygRaw('');
                setDirectBrlRaw('');
                setSingleBrlOverrideRaw('');
                setSingleMixedPygRaw('');
                setSingleMixedBrlRaw('');
                onCancelEdit();
              }}
              className="shrink-0 px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-[11px] font-bold text-amber-900 hover:bg-amber-100"
            >
              Cancelar edição
            </button>
          )}
        </div>
      )}

      {/* Switch Venda Avulsa vs Kit / Sorteio */}
      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-stone-100">
        <button
          type="button"
          onClick={() => setSaleType('single')}
          className={`h-9 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
            saleType === 'single'
              ? 'bg-white text-[#4A6128] shadow-xs'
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

      {/* Forma de pagamento dentro da Venda Avulsa: À vista vs Prestação / Crédito */}
      {saleType === 'single' && !editingSale && (
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-stone-100/80 border border-stone-200/70">
          <button
            type="button"
            onClick={() => setPaymentTerm('cash')}
            className={`h-8 rounded-lg text-[11px] font-bold transition-all ${
              paymentTerm === 'cash'
                ? 'bg-[#4A6128] text-white shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            À vista
          </button>
          <button
            type="button"
            onClick={() => setPaymentTerm('credit')}
            className={`h-8 rounded-lg text-[11px] font-bold transition-all ${
              paymentTerm === 'credit'
                ? 'bg-lilac-600 text-white shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            Prestação / Crédito
          </button>
        </div>
      )}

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
            className="w-full h-10 px-2.5 rounded-xl border border-stone-300 bg-stone-50/70 text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#4A6128] focus:bg-white"
          />
        </div>
        <div className="col-span-3">
          <label htmlFor="sale-title" className="block text-[11px] font-semibold text-stone-700 mb-1">
            {saleType === 'raffle'
              ? 'Nome do Kit / Tapadita'
              : isCreditMode
                ? 'Descrição do pedido (opc.)'
                : 'Descrição / Cliente'}
          </label>
          <input
            id="sale-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={
              saleType === 'raffle'
                ? 'Ex: Tapadita Kit Tereré #01'
                : isCreditMode
                  ? 'Ex: Kit Chimarrão 2x'
                  : 'Ex: Cliente balcão'
            }
            className="w-full h-10 px-3 rounded-xl border border-stone-300 bg-stone-50/70 text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#4A6128] focus:bg-white"
          />
        </div>
      </div>

      {/* Selecionar itens do estoque */}
      <div className="p-3 rounded-xl bg-stone-50 border border-stone-200/80 space-y-2">
        {availableProducts.length === 0 ? (
          <>
            <p className="text-xs font-bold text-stone-800">
              {saleType === 'raffle'
                ? 'Montar itens do Kit / Sorteio'
                : 'Montar pedido (itens do estoque)'}
            </p>
            <p className="text-xs text-amber-800 bg-amber-50 p-2.5 rounded-lg border border-amber-200">
              Nenhum produto com saldo disponível. Registre uma compra na aba Compras.
            </p>
          </>
        ) : (
          <div className="space-y-2">
            <ProductSearchSelect
              id="sale-product-select"
              label={
                saleType === 'raffle'
                  ? 'Montar itens do Kit / Sorteio'
                  : 'Montar pedido (itens do estoque)'
              }
              options={saleProductOptions}
              selectedId={selectedProductId || availableProducts[0]?.id || ''}
              onSelect={setSelectedProductId}
              placeholder="Buscar produto por nome, cor, marca ou tamanho..."
            />

            <div className="grid grid-cols-12 gap-2">
              <div className="col-span-4 flex items-center gap-1.5">
                <label
                  htmlFor="sale-item-qty"
                  className="text-[11px] font-bold text-stone-600 shrink-0"
                >
                  Qtd:
                </label>
                <input
                  id="sale-item-qty"
                  type="text"
                  inputMode="numeric"
                  aria-label="Quantidade"
                  value={lineQtyRaw}
                  onChange={(e) => setLineQtyRaw(e.target.value)}
                  className="w-full h-10 px-2 rounded-xl border border-stone-300 bg-white text-xs text-center font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#4A6128]"
                />
              </div>

              <button
                type="button"
                onClick={handleAddLine}
                aria-label="Adicionar item à venda"
                className="col-span-8 h-10 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Adicionar ao pedido</span>
              </button>
            </div>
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
              <ProductThumb
                product={line.product}
                size="xs"
                onClick={() => setPhotoModalProductId(line.product.id)}
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-extrabold text-stone-900 truncate">
                  {line.quantity}x {line.product.name}
                </p>
                <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                  <span className="text-[11px] text-stone-500 tabular-nums">
                    Custo: {formatGs(line.unitCostPyg)}
                  </span>
                  {line.product.defaultProfitPercent != null ? (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-lilac-100 text-lilac-900 border border-lilac-200 tabular-nums">
                      +{line.product.defaultProfitPercent}% fixa
                    </span>
                  ) : (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-stone-100 text-stone-600 border border-stone-200 tabular-nums">
                      +{settings.profitPercent}% padrão
                    </span>
                  )}
                </div>
                {line.quantity >
                  line.product.stockQty + (reservedEditQtyByProduct.get(line.productId) ?? 0) && (
                  <p className="text-[10.5px] font-bold text-red-700 mt-0.5">
                    Sem saldo no estoque (disp:{' '}
                    {line.product.stockQty + (reservedEditQtyByProduct.get(line.productId) ?? 0)}{' '}
                    un.)
                  </p>
                )}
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
                    className="w-full h-8 px-2 rounded-lg border border-stone-300 text-xs font-bold text-right tabular-nums focus:outline-none focus:ring-2 focus:ring-[#4A6128]"
                  />
                </div>
              )}

              <button
                type="button"
                onClick={() => void handleRemoveLine(line.id, line.product.name)}
                aria-label={`Remover ${line.product.name}`}
                className="p-1.5 rounded-lg text-stone-400 hover:text-red-600 hover:bg-red-50"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Venda Avulsa -> Prestação / Crédito */}
      {isCreditMode && (
        <InstallmentSection
          customerName={creditCustomerName}
          onCustomerNameChange={setCreditCustomerName}
          customerPhone={creditCustomerPhone}
          onCustomerPhoneChange={setCreditCustomerPhone}
          currency={creditCurrency}
          onCurrencyChange={(c) => {
            setCreditCurrency(c);
            setCreditTotalOverrideRaw('');
          }}
          exchangeRateRaw={exchangeRateRaw}
          onExchangeRateChange={setExchangeRateRaw}
          onSuggestRate={() => void handleSuggestRate()}
          fetchingRate={fetchingRate}
          totalOverrideRaw={creditTotalOverrideRaw}
          onTotalOverrideChange={setCreditTotalOverrideRaw}
          suggestedTotalLabel={
            suggestedCreditTotal > 0 ? String(suggestedCreditTotal) : '0'
          }
          surchargePercentRaw={creditSurchargeRaw}
          onSurchargePercentChange={setCreditSurchargeRaw}
          baseTotal={creditBaseTotal}
          surchargePercent={creditSurchargePercent}
          surchargeAmount={creditSurchargeAmount}
          downPaymentRaw={creditDownPaymentRaw}
          onDownPaymentChange={setCreditDownPaymentRaw}
          installmentsCountRaw={creditCountRaw}
          onInstallmentsCountChange={setCreditCountRaw}
          firstDueDate={creditFirstDueDate}
          onFirstDueDateChange={setCreditFirstDueDate}
          intervalDaysRaw={creditIntervalDaysRaw}
          onIntervalDaysChange={setCreditIntervalDaysRaw}
          alertDaysRaw={creditAlertDaysRaw}
          onAlertDaysChange={setCreditAlertDaysRaw}
          deductStock={creditDeductStock}
          onDeductStockChange={setCreditDeductStock}
          effectiveTotal={creditEffectiveTotal}
          downPayment={creditDownPayment}
          schedule={creditSchedule}
        />
      )}

      {/* Recebimento Venda Avulsa À Vista: Gs., R$ ou Misto + Cotação */}
      {saleType === 'single' && paymentTerm === 'cash' && enrichedLines.length > 0 && (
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
                    ? 'bg-white text-[#4A6128] shadow-xs'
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
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#4A6128] hover:underline disabled:opacity-60"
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
                  className="w-full h-9 px-3 rounded-xl border border-emerald-300 bg-white text-xs font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#4A6128]"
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
                    className="w-full h-10 px-3 rounded-xl border border-emerald-300 bg-white text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#4A6128]"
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
                      className="w-full h-10 px-3 rounded-xl border border-emerald-300 bg-white text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#4A6128]"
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
                      className="w-full h-10 px-3 rounded-xl border border-emerald-300 bg-white text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#4A6128]"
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
              <span className="text-xs font-extrabold text-[#4A6128] tabular-nums">
                {formatGs(raffleSummary.referenceRetailPyg)}
              </span>
            </div>
          </div>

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
              <div className="p-2.5 rounded-xl bg-white border border-amber-200/80 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold text-stone-800">
                    Números em Guarani (Gs.)
                  </span>
                  <span className="text-[11px] font-bold text-[#4A6128] tabular-nums">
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

      {/* Resumo Financeiro da Operação (À Vista ou Sorteio) */}
      {!isCreditMode && enrichedLines.length > 0 && (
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
        disabled={
          submitting ||
          (isCreditMode ? creditSchedule.length === 0 : enrichedLines.length === 0)
        }
        className={`w-full h-12 rounded-xl text-white font-bold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-45 shadow-sm active:scale-[0.99] ${
          isCreditMode
            ? 'bg-lilac-600 hover:bg-lilac-700'
            : 'bg-[#4A6128] hover:bg-[#3B4E20]'
        }`}
      >
        <span>
          {submitting
            ? 'Salvando...'
            : editingSale
              ? 'Salvar Alterações da Venda'
              : isCreditMode
                ? 'Salvar Venda Parcelada (Crédito)'
                : saleType === 'raffle'
                  ? 'Registrar Sorteio e Baixar Estoque'
                  : 'Registrar Venda e Baixar Estoque'}
        </span>
        <ArrowRight className="w-4 h-4" />
      </button>

      <ProductPhotoModal
        product={photoModalProduct}
        onClose={() => setPhotoModalProductId(null)}
      />
    </form>
  );
}
