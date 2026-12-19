import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useApp } from '../../context/AppContext';
import { useConfirm } from '../../context/ConfirmContext';
import {
  addDaysIso,
  buildWhatsappReminderText,
  formatMoneyByCurrency,
  generateInstallmentSchedule,
  getInstallmentAlertStatus,
} from '../../domain/credit';
import {
  formatBrl,
  formatGs,
  getLocalTodayIso,
  parseDecimalInput,
  parseIntegerInput,
} from '../../domain/pricing';
import type { CashCurrency } from '../../types/domain';
import type { QuotePrefillPayload } from './OrcamentoView';

type AccountFilter = 'open' | 'alerts' | 'paid' | 'all';

function formatDatePt(iso: string): string {
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

interface CreditoViewProps {
  prefill?: QuotePrefillPayload | null;
  onConsumePrefill?: () => void;
}

export function CreditoView({ prefill, onConsumePrefill }: CreditoViewProps) {
  const {
    creditAccounts,
    creditSummary,
    submitCreditAccount,
    markInstallmentPaid,
    revertInstallmentPaid,
    removeCreditAccount,
    showToast,
  } = useApp();
  const confirm = useConfirm();

  const today = getLocalTodayIso();

  const [showForm, setShowForm] = useState(Boolean(prefill));
  const [filter, setFilter] = useState<AccountFilter>('open');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Form fields
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [description, setDescription] = useState('');
  const [saleDate, setSaleDate] = useState(today);
  const [currency, setCurrency] = useState<CashCurrency>('PYG');
  const [totalAmountRaw, setTotalAmountRaw] = useState('');
  const [downPaymentRaw, setDownPaymentRaw] = useState('0');
  const [installmentsCountRaw, setInstallmentsCountRaw] = useState('2');
  const [firstDueDate, setFirstDueDate] = useState(() => addDaysIso(today, 30));
  const [intervalDaysRaw, setIntervalDaysRaw] = useState('30');
  const [alertDaysRaw, setAlertDaysRaw] = useState('3');
  const [notes, setNotes] = useState('');
  const [linkedItems, setLinkedItems] = useState<Array<{ productId: string; quantity: number }>>([]);
  const [deductStock, setDeductStock] = useState(true);
  const [exchangeRate, setExchangeRate] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!prefill) return;
    setShowForm(true);
    setDescription(prefill.description);
    setCurrency('PYG');
    setTotalAmountRaw(String(prefill.totalAmountPyg));
    setDownPaymentRaw('0');
    setInstallmentsCountRaw('2');
    setLinkedItems(prefill.items);
    setExchangeRate(prefill.exchangeRate);
    onConsumePrefill?.();
  }, [prefill, onConsumePrefill]);

  const parsedTotal =
    currency === 'PYG' ? parseIntegerInput(totalAmountRaw) : parseDecimalInput(totalAmountRaw);
  const parsedDown =
    currency === 'PYG' ? parseIntegerInput(downPaymentRaw) : parseDecimalInput(downPaymentRaw);
  const parsedCount = Math.max(1, parseIntegerInput(installmentsCountRaw));
  const parsedInterval = Math.max(1, parseIntegerInput(intervalDaysRaw));
  const parsedAlertDays = Math.max(0, parseIntegerInput(alertDaysRaw));

  const schedulePreview = useMemo(() => {
    try {
      if (parsedTotal <= 0 || parsedDown >= parsedTotal) {
        return { items: [], error: null };
      }
      const items = generateInstallmentSchedule({
        totalAmount: parsedTotal,
        downPayment: parsedDown,
        installmentsCount: parsedCount,
        firstDueDate,
        intervalDays: parsedInterval,
        currency,
      });
      return { items, error: null };
    } catch (err) {
      return { items: [], error: err instanceof Error ? err.message : null };
    }
  }, [parsedTotal, parsedDown, parsedCount, firstDueDate, parsedInterval, currency]);

  const filteredAccounts = useMemo(() => {
    return creditAccounts.filter((account) => {
      const hasPending = account.installments.some((i) => i.status === 'pending');
      const hasAlert = account.installments.some((i) => {
        const st = getInstallmentAlertStatus(i, account.alertDaysBefore, today).state;
        return st === 'overdue' || st === 'due_today' || st === 'due_soon';
      });

      if (filter === 'open') return hasPending;
      if (filter === 'alerts') return hasAlert;
      if (filter === 'paid') return !hasPending;
      return true;
    });
  }, [creditAccounts, filter, today]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!customerName.trim()) {
      showToast('Informe o nome do cliente.', 'error');
      return;
    }
    if (parsedTotal <= 0) {
      showToast('Informe o valor total maior que zero.', 'error');
      return;
    }
    if (parsedDown >= parsedTotal) {
      showToast('A entrada deve ser menor que o valor total.', 'error');
      return;
    }

    const ok = await confirm({
      title: 'Salvar parcelamento?',
      message: `Tem certeza que deseja salvar este parcelamento para ${customerName.trim()}?`,
      confirmLabel: 'Sim, salvar',
      variant: 'primary',
    });
    if (!ok) return;

    setSubmitting(true);
    try {
      await submitCreditAccount({
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim() || undefined,
        description: description.trim() || `Venda ${parsedCount}x`,
        saleDate,
        currency,
        exchangeRate,
        totalAmount: parsedTotal,
        downPayment: parsedDown,
        installmentsCount: parsedCount,
        firstDueDate,
        intervalDays: parsedInterval,
        alertDaysBefore: parsedAlertDays,
        notes: notes.trim() || undefined,
        items: linkedItems.length > 0 ? linkedItems : undefined,
        deductStock: linkedItems.length > 0 && deductStock,
      });

      setCustomerName('');
      setCustomerPhone('');
      setDescription('');
      setTotalAmountRaw('');
      setDownPaymentRaw('0');
      setNotes('');
      setLinkedItems([]);
      setShowForm(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao salvar parcelamento.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopyReminder(params: {
    customerName: string;
    description: string;
    installmentNumber: number;
    installmentsCount: number;
    dueDate: string;
    amount: number;
    currency: CashCurrency;
  }) {
    const text = buildWhatsappReminderText(params);
    try {
      await navigator.clipboard.writeText(text);
      showToast('Lembrete copiado para enviar ao cliente!');
    } catch {
      showToast('Não foi possível copiar automaticamente.', 'info');
    }
  }

  return (
    <div className="space-y-4">
      {/* KPIs A Receber e Alertas */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="bg-white rounded-2xl border border-stone-200/90 shadow-xs p-3.5">
          <span className="block text-[10.5px] font-bold uppercase tracking-wide text-stone-500">
            Total a Receber
          </span>
          <p className="text-base font-extrabold text-stone-900 tabular-nums mt-0.5">
            {formatGs(creditSummary.pendingTotalPyg)}
          </p>
          {creditSummary.pendingTotalBrl > 0 && (
            <p className="text-[11px] font-bold text-[#4A6128] tabular-nums">
              + {formatBrl(creditSummary.pendingTotalBrl)}
            </p>
          )}
        </div>

        <div
          className={`rounded-2xl border shadow-xs p-3.5 ${
            creditSummary.overdueCount > 0
              ? 'bg-red-50 border-red-200 text-red-950'
              : creditSummary.activeAlertCount > 0
                ? 'bg-lilac-50 border-lilac-200 text-lilac-950'
                : 'bg-emerald-50 border-emerald-200 text-emerald-950'
          }`}
        >
          <div className="flex items-center gap-1.5">
            <BellRing className="w-3.5 h-3.5" />
            <span className="text-[10.5px] font-bold uppercase tracking-wide">
              Vencimentos em Alerta
            </span>
          </div>
          <p className="text-base font-extrabold tabular-nums mt-0.5">
            {creditSummary.activeAlertCount}{' '}
            {creditSummary.activeAlertCount === 1 ? 'parcela' : 'parcelas'}
          </p>
          <span className="text-[10px] font-semibold opacity-80">
            {creditSummary.overdueCount > 0
              ? `${creditSummary.overdueCount} vencida(s)`
              : 'Dentro da janela de aviso'}
          </span>
        </div>
      </div>

      {/* Painel de Alertas Próximos / Vencidos */}
      {creditSummary.urgentItems.length > 0 && (
        <section className="bg-lilac-50/80 rounded-2xl border border-lilac-200 p-3.5 space-y-2.5">
          <div className="flex items-center gap-1.5 text-lilac-950">
            <AlertTriangle className="w-4 h-4 text-lilac-600 shrink-0" />
            <h2 className="text-xs font-extrabold uppercase tracking-wider">
              Avisos de Vencimento
            </h2>
          </div>

          <div className="space-y-2">
            {creditSummary.urgentItems.map(({ account, installment, status }) => {
              const isOverdue = status.state === 'overdue';
              const statusText =
                status.state === 'overdue'
                  ? `Vencida há ${Math.abs(status.daysDiff)}d`
                  : status.state === 'due_today'
                    ? 'Vence hoje!'
                    : `Vence em ${status.daysDiff}d`;

              return (
                <div
                  key={installment.id}
                  className="p-2.5 rounded-xl bg-white border border-lilac-200/80 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          isOverdue
                            ? 'bg-red-100 text-red-800'
                            : 'bg-lilac-100 text-lilac-900'
                        }`}
                      >
                        {statusText}
                      </span>
                      <span className="text-[11px] font-semibold text-stone-500">
                        {formatDatePt(installment.dueDate)}
                      </span>
                    </div>
                    <p className="text-xs font-extrabold text-stone-900 truncate mt-0.5">
                      {account.customerName} — {installment.installmentNumber}/
                      {account.installmentsCount}
                    </p>
                    <p className="text-[11px] font-bold text-[#4A6128] tabular-nums">
                      {formatMoneyByCurrency(installment.amount, account.currency)}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopyReminder({
                          customerName: account.customerName,
                          description: account.description,
                          installmentNumber: installment.installmentNumber,
                          installmentsCount: account.installmentsCount,
                          dueDate: installment.dueDate,
                          amount: installment.amount,
                          currency: account.currency,
                        })
                      }
                      aria-label={`Copiar lembrete para ${account.customerName}`}
                      className="p-2 rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-100"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        const amountText = formatMoneyByCurrency(
                          installment.amount,
                          account.currency
                        );
                        const ok = await confirm({
                          title: 'Confirmar recebimento?',
                          message: `Tem certeza que deseja receber a parcela ${installment.installmentNumber}/${account.installmentsCount} de ${account.customerName} (${amountText}) e lançar no Caixa?`,
                          confirmLabel: 'Sim, receber',
                          variant: 'primary',
                        });
                        if (ok) void markInstallmentPaid(installment.id, today, true);
                      }}
                      className="px-2.5 h-8 rounded-lg bg-[#4A6128] hover:bg-[#3B4E20] text-white text-[11px] font-bold"
                    >
                      Receber
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Botão Novo Parcelamento */}
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-stone-600 px-1">
          Parcelamentos ({creditAccounts.length})
        </h2>
        <button
          type="button"
          onClick={() => setShowForm((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-[#4A6128] text-white hover:bg-[#3B4E20] shadow-2xs"
        >
          {showForm ? (
            <>
              <X className="w-3.5 h-3.5" />
              <span>Fechar</span>
            </>
          ) : (
            <>
              <Plus className="w-3.5 h-3.5" />
              <span>Crédito Manual</span>
            </>
          )}
        </button>
      </div>

      {/* Formulário Novo Crédito */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-2xl border border-stone-200/90 shadow-xs p-4 space-y-3"
        >
          <h3 className="text-sm font-extrabold text-stone-900">Novo Crédito / Parcelamento</h3>

          <div className="grid grid-cols-5 gap-2">
            <div className="col-span-3">
              <label
                htmlFor="credit-customer-name"
                className="block text-[11px] font-semibold text-stone-700 mb-1"
              >
                Nome do cliente
              </label>
              <input
                id="credit-customer-name"
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Ex: Maria Souza"
                className="w-full h-10 px-3 rounded-xl border border-stone-300 bg-stone-50/70 text-xs font-semibold text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#4A6128] focus:bg-white"
              />
            </div>

            <div className="col-span-2">
              <label
                htmlFor="credit-customer-phone"
                className="block text-[11px] font-semibold text-stone-700 mb-1"
              >
                WhatsApp (opc.)
              </label>
              <input
                id="credit-customer-phone"
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="0981..."
                className="w-full h-10 px-2.5 rounded-xl border border-stone-300 bg-stone-50/70 text-xs text-stone-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-5 gap-2">
            <div className="col-span-3">
              <label
                htmlFor="credit-description"
                className="block text-[11px] font-semibold text-stone-700 mb-1"
              >
                Descrição / Itens
              </label>
              <input
                id="credit-description"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ex: Kit Chimarrão Completo"
                className="w-full h-10 px-3 rounded-xl border border-stone-300 bg-stone-50/70 text-xs text-stone-900"
              />
            </div>

            <div className="col-span-2">
              <label
                htmlFor="credit-currency"
                className="block text-[11px] font-semibold text-stone-700 mb-1"
              >
                Moeda
              </label>
              <select
                id="credit-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CashCurrency)}
                className="w-full h-10 px-2.5 rounded-xl border border-stone-300 bg-stone-50/70 text-xs font-bold text-stone-900"
              >
                <option value="PYG">Guarani (Gs.)</option>
                <option value="BRL">Real (R$)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label
                htmlFor="credit-total-amount"
                className="block text-[11px] font-semibold text-stone-700 mb-1"
              >
                Valor Total ({currency === 'BRL' ? 'R$' : 'Gs.'})
              </label>
              <input
                id="credit-total-amount"
                type="text"
                inputMode={currency === 'BRL' ? 'decimal' : 'numeric'}
                required
                value={totalAmountRaw}
                onChange={(e) => setTotalAmountRaw(e.target.value)}
                placeholder={currency === 'BRL' ? '200,00' : '250000'}
                className="w-full h-10 px-3 rounded-xl border border-stone-300 bg-stone-50/70 text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#4A6128] focus:bg-white"
              />
            </div>

            <div>
              <label
                htmlFor="credit-down-payment"
                className="block text-[11px] font-semibold text-stone-700 mb-1"
              >
                Entrada ({currency === 'BRL' ? 'R$' : 'Gs.'})
              </label>
              <input
                id="credit-down-payment"
                type="text"
                inputMode={currency === 'BRL' ? 'decimal' : 'numeric'}
                value={downPaymentRaw}
                onChange={(e) => setDownPaymentRaw(e.target.value)}
                placeholder="0"
                className="w-full h-10 px-3 rounded-xl border border-stone-300 bg-stone-50/70 text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#4A6128] focus:bg-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label
                htmlFor="credit-installments"
                className="block text-[11px] font-semibold text-stone-700 mb-1"
              >
                Parcelas
              </label>
              <input
                id="credit-installments"
                type="text"
                inputMode="numeric"
                value={installmentsCountRaw}
                onChange={(e) => setInstallmentsCountRaw(e.target.value)}
                className="w-full h-10 px-2.5 rounded-xl border border-stone-300 bg-stone-50/70 text-xs font-bold tabular-nums text-center"
              />
            </div>

            <div>
              <label
                htmlFor="credit-interval"
                className="block text-[11px] font-semibold text-stone-700 mb-1"
              >
                Intervalo (dias)
              </label>
              <input
                id="credit-interval"
                type="text"
                inputMode="numeric"
                value={intervalDaysRaw}
                onChange={(e) => setIntervalDaysRaw(e.target.value)}
                className="w-full h-10 px-2.5 rounded-xl border border-stone-300 bg-stone-50/70 text-xs font-bold tabular-nums text-center"
              />
            </div>

            <div>
              <label
                htmlFor="credit-alert-days"
                className="block text-[11px] font-semibold text-stone-700 mb-1"
              >
                Avisar antes (d)
              </label>
              <input
                id="credit-alert-days"
                type="text"
                inputMode="numeric"
                value={alertDaysRaw}
                onChange={(e) => setAlertDaysRaw(e.target.value)}
                className="w-full h-10 px-2.5 rounded-xl border border-stone-300 bg-stone-50/70 text-xs font-bold tabular-nums text-center"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label
                htmlFor="credit-sale-date"
                className="block text-[11px] font-semibold text-stone-700 mb-1"
              >
                Data da venda
              </label>
              <input
                id="credit-sale-date"
                type="date"
                required
                value={saleDate}
                onChange={(e) => setSaleDate(e.target.value)}
                className="w-full h-10 px-2.5 rounded-xl border border-stone-300 bg-stone-50/70 text-xs text-stone-900"
              />
            </div>

            <div>
              <label
                htmlFor="credit-first-due"
                className="block text-[11px] font-semibold text-stone-700 mb-1"
              >
                1º Vencimento
              </label>
              <input
                id="credit-first-due"
                type="date"
                required
                value={firstDueDate}
                onChange={(e) => setFirstDueDate(e.target.value)}
                className="w-full h-10 px-2.5 rounded-xl border border-stone-300 bg-stone-50/70 text-xs text-stone-900"
              />
            </div>
          </div>

          {linkedItems.length > 0 && (
            <label className="flex items-center gap-2 text-xs font-semibold text-stone-700 bg-emerald-50/70 p-2.5 rounded-xl border border-emerald-200 cursor-pointer">
              <input
                type="checkbox"
                checked={deductStock}
                onChange={(e) => setDeductStock(e.target.checked)}
                className="w-4 h-4 accent-[#4A6128]"
              />
              <span>
                Dar baixa automática no estoque ({linkedItems.length}{' '}
                {linkedItems.length === 1 ? 'item' : 'itens'} do orçamento)
              </span>
            </label>
          )}

          {/* Prévia das parcelas */}
          {schedulePreview.items.length > 0 && (
            <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-200 space-y-1.5">
              <p className="text-[10.5px] font-bold uppercase tracking-wider text-stone-500">
                Prévia das Parcelas
              </p>
              <div className="space-y-1 max-h-36 overflow-y-auto">
                {schedulePreview.items.map((item) => (
                  <div
                    key={item.installmentNumber}
                    className="flex items-center justify-between text-xs bg-white px-2.5 py-1.5 rounded-lg border border-stone-200/70 tabular-nums"
                  >
                    <span className="font-semibold text-stone-700">
                      {item.installmentNumber}/{schedulePreview.items.length} ·{' '}
                      {formatDatePt(item.dueDate)}
                    </span>
                    <span className="font-extrabold text-[#4A6128]">
                      {formatMoneyByCurrency(item.amount, currency)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || schedulePreview.items.length === 0}
            className="w-full h-11 rounded-xl bg-[#4A6128] hover:bg-[#3B4E20] text-white font-bold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-45 shadow-sm"
          >
            <span>{submitting ? 'Salvando...' : 'Salvar Parcelamento'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      )}

      {/* Filtros dos Parcelamentos */}
      <div className="flex items-center gap-1.5 overflow-x-auto">
        {(
          [
            { id: 'open', label: 'Em aberto' },
            { id: 'alerts', label: 'Em alerta' },
            { id: 'paid', label: 'Quitados' },
            { id: 'all', label: 'Todos' },
          ] as const
        ).map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setFilter(opt.id)}
            className={`px-3 py-1 rounded-full text-[11px] font-bold shrink-0 transition-colors ${
              filter === opt.id
                ? 'bg-[#4A6128] text-white'
                : 'bg-white text-stone-600 border border-stone-200'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Lista de Parcelamentos */}
      {filteredAccounts.length === 0 ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-6 text-center text-xs text-stone-500">
          Nenhum parcelamento encontrado neste filtro.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredAccounts.map((account) => {
            const paidCount = account.installments.filter((i) => i.status === 'paid').length;
            const pendingSum = account.installments
              .filter((i) => i.status === 'pending')
              .reduce((sum, i) => sum + i.amount, 0);
            const isExpanded = expandedId === account.id;

            return (
              <article
                key={account.id}
                className="bg-white rounded-2xl border border-stone-200/90 shadow-xs overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setExpandedId(isExpanded ? null : account.id)}
                  className="w-full p-3.5 text-left flex items-center justify-between gap-2 hover:bg-stone-50/60"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          pendingSum === 0
                            ? 'bg-emerald-100 text-emerald-900'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {paidCount}/{account.installmentsCount} pagas
                      </span>
                      <span className="text-[11px] text-stone-500 font-semibold">
                        Avisar {account.alertDaysBefore}d antes
                      </span>
                    </div>
                    <h3 className="text-xs font-extrabold text-stone-900 truncate mt-1">
                      {account.customerName}
                    </h3>
                    <p className="text-[11px] text-stone-500 truncate">{account.description}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right tabular-nums">
                      <span className="block text-[10px] text-stone-500">
                        {pendingSum > 0 ? 'Falta' : 'Quitado'}
                      </span>
                      <span className="text-xs font-extrabold text-stone-900">
                        {formatMoneyByCurrency(
                          pendingSum > 0 ? pendingSum : account.totalAmount,
                          account.currency
                        )}
                      </span>
                    </div>
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4 text-stone-400" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-stone-400" />
                    )}
                  </div>
                </button>

                {isExpanded && (
                  <div className="px-3.5 pb-3.5 pt-2 border-t border-stone-100 bg-stone-50/50 space-y-2">
                    {account.installments.map((inst) => {
                      const st = getInstallmentAlertStatus(inst, account.alertDaysBefore, today);
                      return (
                        <div
                          key={inst.id}
                          className="p-2.5 rounded-xl bg-white border border-stone-200/80 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-bold text-stone-900">
                                Parcela {inst.installmentNumber}/{account.installmentsCount}
                              </span>
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                  st.state === 'paid'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : st.state === 'overdue'
                                      ? 'bg-red-100 text-red-800'
                                      : st.state === 'due_today' || st.state === 'due_soon'
                                        ? 'bg-lilac-100 text-lilac-900'
                                        : 'bg-stone-100 text-stone-600'
                                }`}
                              >
                                {st.state === 'paid'
                                  ? 'Paga'
                                  : st.state === 'overdue'
                                    ? `Vencida ${Math.abs(st.daysDiff)}d`
                                    : st.state === 'due_today'
                                      ? 'Hoje'
                                      : st.state === 'due_soon'
                                        ? `Em ${st.daysDiff}d`
                                        : formatDatePt(inst.dueDate)}
                              </span>
                            </div>
                            <p className="text-[11px] font-bold text-stone-700 tabular-nums mt-0.5">
                              {formatMoneyByCurrency(inst.amount, account.currency)} · Venc.{' '}
                              {formatDatePt(inst.dueDate)}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {inst.status === 'pending' ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleCopyReminder({
                                      customerName: account.customerName,
                                      description: account.description,
                                      installmentNumber: inst.installmentNumber,
                                      installmentsCount: account.installmentsCount,
                                      dueDate: inst.dueDate,
                                      amount: inst.amount,
                                      currency: account.currency,
                                    })
                                  }
                                  aria-label="Copiar aviso"
                                  className="p-1.5 rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-100"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const amountText = formatMoneyByCurrency(
                                      inst.amount,
                                      account.currency
                                    );
                                    const ok = await confirm({
                                      title: 'Confirmar recebimento?',
                                      message: `Tem certeza que deseja receber a parcela ${inst.installmentNumber}/${account.installmentsCount} de ${account.customerName} (${amountText}) e lançar no Caixa?`,
                                      confirmLabel: 'Sim, receber',
                                      variant: 'primary',
                                    });
                                    if (ok) void markInstallmentPaid(inst.id, today, true);
                                  }}
                                  className="px-2.5 h-8 rounded-lg bg-[#4A6128] hover:bg-[#3B4E20] text-white text-[11px] font-bold inline-flex items-center gap-1"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Receber</span>
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={async () => {
                                  const ok = await confirm({
                                    title: 'Desfazer recebimento?',
                                    message: `Tem certeza que deseja desfazer o recebimento da parcela ${inst.installmentNumber}/${account.installmentsCount} de ${account.customerName}?`,
                                    confirmLabel: 'Sim, desfazer',
                                    variant: 'danger',
                                  });
                                  if (ok) void revertInstallmentPaid(inst.id);
                                }}
                                className="px-2 py-1 rounded-lg border border-stone-200 text-[10.5px] font-semibold text-stone-600 hover:bg-stone-100 inline-flex items-center gap-1"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Desfazer</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await confirm({
                            title: 'Excluir parcelamento?',
                            message: `Tem certeza que deseja excluir o parcelamento de ${account.customerName}?`,
                            confirmLabel: 'Sim, excluir',
                            variant: 'danger',
                          });
                          if (ok) void removeCreditAccount(account.id);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700 hover:text-red-900"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Excluir parcelamento</span>
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
