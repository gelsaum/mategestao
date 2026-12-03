import { Globe, Loader2 } from 'lucide-react';
import {
  formatMoneyByCurrency,
  type ScheduledInstallment,
} from '../../domain/credit';
import type { CashCurrency } from '../../types/domain';

const INSTALLMENT_PRESETS = [1, 2, 3, 4, 6];

function formatDatePt(iso: string): string {
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

interface InstallmentSectionProps {
  customerName: string;
  onCustomerNameChange: (v: string) => void;
  customerPhone: string;
  onCustomerPhoneChange: (v: string) => void;
  currency: CashCurrency;
  onCurrencyChange: (c: CashCurrency) => void;
  exchangeRateRaw: string;
  onExchangeRateChange: (v: string) => void;
  onSuggestRate: () => void;
  fetchingRate: boolean;
  totalOverrideRaw: string;
  onTotalOverrideChange: (v: string) => void;
  suggestedTotalLabel: string;
  downPaymentRaw: string;
  onDownPaymentChange: (v: string) => void;
  installmentsCountRaw: string;
  onInstallmentsCountChange: (v: string) => void;
  firstDueDate: string;
  onFirstDueDateChange: (v: string) => void;
  intervalDaysRaw: string;
  onIntervalDaysChange: (v: string) => void;
  alertDaysRaw: string;
  onAlertDaysChange: (v: string) => void;
  deductStock: boolean;
  onDeductStockChange: (v: boolean) => void;
  effectiveTotal: number;
  downPayment: number;
  schedule: ScheduledInstallment[];
}

export function InstallmentSection(props: InstallmentSectionProps) {
  const {
    customerName,
    onCustomerNameChange,
    customerPhone,
    onCustomerPhoneChange,
    currency,
    onCurrencyChange,
    exchangeRateRaw,
    onExchangeRateChange,
    onSuggestRate,
    fetchingRate,
    totalOverrideRaw,
    onTotalOverrideChange,
    suggestedTotalLabel,
    downPaymentRaw,
    onDownPaymentChange,
    installmentsCountRaw,
    onInstallmentsCountChange,
    firstDueDate,
    onFirstDueDateChange,
    intervalDaysRaw,
    onIntervalDaysChange,
    alertDaysRaw,
    onAlertDaysChange,
    deductStock,
    onDeductStockChange,
    effectiveTotal,
    downPayment,
    schedule,
  } = props;

  const remaining = Math.max(0, effectiveTotal - downPayment);
  const currentCount = Number.parseInt(installmentsCountRaw, 10) || 0;

  return (
    <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/90 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-extrabold text-amber-950">
          Dados do Cliente &amp; Prestação
        </span>
        <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-amber-100/80">
          <button
            type="button"
            onClick={() => onCurrencyChange('PYG')}
            className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold ${
              currency === 'PYG' ? 'bg-white text-amber-950 shadow-2xs' : 'text-amber-900'
            }`}
          >
            Gs.
          </button>
          <button
            type="button"
            onClick={() => onCurrencyChange('BRL')}
            className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold ${
              currency === 'BRL' ? 'bg-white text-amber-950 shadow-2xs' : 'text-amber-900'
            }`}
          >
            R$
          </button>
        </div>
      </div>

      {/* Nome do cliente e WhatsApp */}
      <div className="grid grid-cols-5 gap-2">
        <div className="col-span-3">
          <label
            htmlFor="sale-credit-customer"
            className="block text-[11px] font-semibold text-amber-950 mb-1"
          >
            Nome do cliente
          </label>
          <input
            id="sale-credit-customer"
            type="text"
            required
            value={customerName}
            onChange={(e) => onCustomerNameChange(e.target.value)}
            placeholder="Ex: Maria Souza"
            className="w-full h-10 px-3 rounded-xl border border-amber-300 bg-white text-xs font-semibold text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-600"
          />
        </div>
        <div className="col-span-2">
          <label
            htmlFor="sale-credit-phone"
            className="block text-[11px] font-semibold text-amber-950 mb-1"
          >
            WhatsApp (opc.)
          </label>
          <input
            id="sale-credit-phone"
            type="tel"
            value={customerPhone}
            onChange={(e) => onCustomerPhoneChange(e.target.value)}
            placeholder="0981..."
            className="w-full h-10 px-2.5 rounded-xl border border-amber-300 bg-white text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-600"
          />
        </div>
      </div>

      {currency === 'BRL' && (
        <div>
          <div className="flex items-center justify-between mb-1">
            <label
              htmlFor="sale-credit-rate"
              className="text-[11px] font-semibold text-amber-950"
            >
              Cotação R$ → Gs.
            </label>
            <button
              type="button"
              onClick={onSuggestRate}
              disabled={fetchingRate}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-900 hover:underline disabled:opacity-60"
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
            id="sale-credit-rate"
            type="text"
            inputMode="decimal"
            value={exchangeRateRaw}
            onChange={(e) => onExchangeRateChange(e.target.value)}
            className="w-full h-9 px-3 rounded-xl border border-amber-300 bg-white text-xs font-bold tabular-nums"
          />
        </div>
      )}

      {/* Total negociado + Entrega */}
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label
            htmlFor="sale-credit-total"
            className="block text-[11px] font-semibold text-amber-950 mb-1"
          >
            Total ({currency === 'BRL' ? 'R$' : 'Gs.'})
          </label>
          <input
            id="sale-credit-total"
            type="text"
            inputMode={currency === 'BRL' ? 'decimal' : 'numeric'}
            value={totalOverrideRaw}
            onChange={(e) => onTotalOverrideChange(e.target.value)}
            placeholder={suggestedTotalLabel}
            className="w-full h-10 px-3 rounded-xl border border-amber-300 bg-white text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-600"
          />
        </div>

        <div>
          <label
            htmlFor="sale-credit-down"
            className="block text-[11px] font-semibold text-amber-950 mb-1"
          >
            Entrega / Entrada ({currency === 'BRL' ? 'R$' : 'Gs.'})
          </label>
          <input
            id="sale-credit-down"
            type="text"
            inputMode={currency === 'BRL' ? 'decimal' : 'numeric'}
            value={downPaymentRaw}
            onChange={(e) => onDownPaymentChange(e.target.value)}
            placeholder="0"
            className="w-full h-10 px-3 rounded-xl border border-amber-300 bg-white text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-600"
          />
        </div>
      </div>

      {/* Restante a parcelar + Quantas vezes */}
      <div className="p-2.5 rounded-xl bg-white border border-amber-200/80 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-stone-600">Restante após entrega:</span>
          <span className="font-extrabold text-[#155E42] tabular-nums">
            {formatMoneyByCurrency(remaining, currency)}
          </span>
        </div>

        <div>
          <label
            htmlFor="sale-credit-count"
            className="block text-[11px] font-semibold text-stone-700 mb-1"
          >
            Parcelar restante em quantas vezes?
          </label>
          <div className="grid grid-cols-6 gap-1.5">
            {INSTALLMENT_PRESETS.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => onInstallmentsCountChange(String(n))}
                className={`h-8 rounded-lg text-xs font-bold border transition-colors ${
                  currentCount === n
                    ? 'bg-amber-700 text-white border-amber-700'
                    : 'bg-stone-50 text-stone-700 border-stone-200'
                }`}
              >
                {n}x
              </button>
            ))}
            <input
              id="sale-credit-count"
              type="text"
              inputMode="numeric"
              aria-label="Parcelas no restante"
              value={installmentsCountRaw}
              onChange={(e) => onInstallmentsCountChange(e.target.value)}
              className="h-8 px-1.5 rounded-lg border border-stone-300 bg-white text-xs font-extrabold text-center tabular-nums"
            />
          </div>
        </div>
      </div>

      {/* Datas e aviso */}
      <div className="grid grid-cols-12 gap-2">
        <div className="col-span-6">
          <label
            htmlFor="sale-credit-first-due"
            className="block text-[10.5px] font-semibold text-amber-950 mb-1"
          >
            1º Vencimento
          </label>
          <input
            id="sale-credit-first-due"
            type="date"
            required
            value={firstDueDate}
            onChange={(e) => onFirstDueDateChange(e.target.value)}
            className="w-full h-9 px-2 rounded-xl border border-amber-300 bg-white text-xs font-semibold text-stone-900"
          />
        </div>
        <div className="col-span-3">
          <label
            htmlFor="sale-credit-interval"
            className="block text-[10.5px] font-semibold text-amber-950 mb-1"
          >
            Intervalo
          </label>
          <input
            id="sale-credit-interval"
            type="text"
            inputMode="numeric"
            value={intervalDaysRaw}
            onChange={(e) => onIntervalDaysChange(e.target.value)}
            className="w-full h-9 px-2 rounded-xl border border-amber-300 bg-white text-xs font-bold text-center tabular-nums"
          />
        </div>
        <div className="col-span-3">
          <label
            htmlFor="sale-credit-alert"
            className="block text-[10.5px] font-semibold text-amber-950 mb-1"
          >
            Avisar (d)
          </label>
          <input
            id="sale-credit-alert"
            type="text"
            inputMode="numeric"
            value={alertDaysRaw}
            onChange={(e) => onAlertDaysChange(e.target.value)}
            className="w-full h-9 px-2 rounded-xl border border-amber-300 bg-white text-xs font-bold text-center tabular-nums"
          />
        </div>
      </div>

      {/* Prévia clara do pagamento */}
      {(downPayment > 0 || schedule.length > 0) && (
        <div className="p-2.5 rounded-xl bg-white border border-amber-200/80 space-y-1">
          <p className="text-[10.5px] font-bold uppercase tracking-wider text-stone-500">
            Resumo do Pagamento
          </p>
          {downPayment > 0 && (
            <div className="flex items-center justify-between text-xs bg-emerald-50 px-2.5 py-1.5 rounded-lg text-emerald-950 font-bold tabular-nums">
              <span>Entrega hoje (entra no Caixa)</span>
              <span>{formatMoneyByCurrency(downPayment, currency)}</span>
            </div>
          )}
          <div className="space-y-1 max-h-32 overflow-y-auto">
            {schedule.map((inst) => (
              <div
                key={inst.installmentNumber}
                className="flex items-center justify-between text-xs bg-stone-50 px-2.5 py-1.5 rounded-lg tabular-nums"
              >
                <span className="font-semibold text-stone-700">
                  {inst.installmentNumber}ª parcela ({formatDatePt(inst.dueDate)})
                </span>
                <span className="font-extrabold text-amber-950">
                  {formatMoneyByCurrency(inst.amount, currency)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <label className="flex items-center gap-2 text-xs font-semibold text-amber-950 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={deductStock}
          onChange={(e) => onDeductStockChange(e.target.checked)}
          className="w-4 h-4 accent-[#155E42]"
        />
        <span>Dar baixa nos itens do estoque agora</span>
      </label>
    </div>
  );
}
