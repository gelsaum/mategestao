import type {
  CashCurrency,
  CreditAccount,
  CreditInstallment,
} from '../types/domain';
import { formatBrl, formatGs, getLocalTodayIso } from './pricing';

export interface ScheduledInstallment {
  installmentNumber: number;
  dueDate: string;
  amount: number;
}

export type InstallmentAlertState =
  | 'paid'
  | 'overdue'
  | 'due_today'
  | 'due_soon'
  | 'upcoming';

export interface InstallmentAlertStatus {
  state: InstallmentAlertState;
  daysDiff: number;
}

export interface CreditUrgentItem {
  account: CreditAccount;
  installment: CreditInstallment;
  status: InstallmentAlertStatus;
}

export interface CreditAlertSummary {
  overdueCount: number;
  dueTodayCount: number;
  dueSoonCount: number;
  activeAlertCount: number;
  pendingTotalPyg: number;
  pendingTotalBrl: number;
  paidTotalPyg: number;
  paidTotalBrl: number;
  urgentItems: CreditUrgentItem[];
}

function parseLocalIso(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map((n) => Number.parseInt(n, 10));
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDaysIso(isoDate: string, days: number): string {
  const date = parseLocalIso(isoDate);
  date.setDate(date.getDate() + Math.round(days));
  return getLocalTodayIso(date);
}

export function diffDaysIso(fromIso: string, toIso: string): number {
  const from = parseLocalIso(fromIso);
  const to = parseLocalIso(toIso);
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((to.getTime() - from.getTime()) / msPerDay);
}

export function generateInstallmentSchedule(params: {
  totalAmount: number;
  downPayment: number;
  installmentsCount: number;
  firstDueDate: string;
  intervalDays: number;
  currency: CashCurrency;
}): ScheduledInstallment[] {
  const { totalAmount, downPayment, installmentsCount, firstDueDate, intervalDays, currency } =
    params;

  if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
    throw new Error('Valor total deve ser maior que zero.');
  }
  if (!Number.isFinite(downPayment) || downPayment < 0) {
    throw new Error('Entrada não pode ser negativa.');
  }
  if (downPayment >= totalAmount) {
    throw new Error('A entrada deve ser menor que o valor total para parcelar.');
  }
  if (!Number.isInteger(installmentsCount) || installmentsCount < 1) {
    throw new Error('Informe pelo menos 1 parcela.');
  }
  if (!firstDueDate) {
    throw new Error('Informe a data do 1º vencimento.');
  }

  const safeInterval = Number.isFinite(intervalDays) && intervalDays > 0 ? Math.round(intervalDays) : 30;
  const financed = totalAmount - downPayment;
  const schedule: ScheduledInstallment[] = [];

  if (currency === 'PYG') {
    const financedInt = Math.round(financed);
    const base = Math.floor(financedInt / installmentsCount);
    const remainder = financedInt - base * installmentsCount;

    for (let i = 0; i < installmentsCount; i++) {
      const isLast = i === installmentsCount - 1;
      schedule.push({
        installmentNumber: i + 1,
        dueDate: addDaysIso(firstDueDate, i * safeInterval),
        amount: isLast ? base + remainder : base,
      });
    }
    return schedule;
  }

  const totalCents = Math.round(financed * 100);
  const baseCents = Math.floor(totalCents / installmentsCount);
  const remainderCents = totalCents - baseCents * installmentsCount;

  for (let i = 0; i < installmentsCount; i++) {
    const isLast = i === installmentsCount - 1;
    const cents = isLast ? baseCents + remainderCents : baseCents;
    schedule.push({
      installmentNumber: i + 1,
      dueDate: addDaysIso(firstDueDate, i * safeInterval),
      amount: Number((cents / 100).toFixed(2)),
    });
  }

  return schedule;
}

export function getInstallmentAlertStatus(
  installment: Pick<CreditInstallment, 'status' | 'dueDate'>,
  alertDaysBefore: number,
  todayIso: string = getLocalTodayIso()
): InstallmentAlertStatus {
  const daysDiff = diffDaysIso(todayIso, installment.dueDate);

  if (installment.status === 'paid') {
    return { state: 'paid', daysDiff };
  }
  if (daysDiff < 0) {
    return { state: 'overdue', daysDiff };
  }
  if (daysDiff === 0) {
    return { state: 'due_today', daysDiff };
  }
  if (daysDiff <= Math.max(0, alertDaysBefore)) {
    return { state: 'due_soon', daysDiff };
  }
  return { state: 'upcoming', daysDiff };
}

export function summarizeCreditAlerts(
  accounts: CreditAccount[],
  todayIso: string = getLocalTodayIso()
): CreditAlertSummary {
  let overdueCount = 0;
  let dueTodayCount = 0;
  let dueSoonCount = 0;
  let pendingTotalPyg = 0;
  let pendingTotalBrl = 0;
  let paidTotalPyg = 0;
  let paidTotalBrl = 0;
  const urgentItems: CreditUrgentItem[] = [];

  for (const account of accounts) {
    if (account.currency === 'PYG') {
      paidTotalPyg += account.downPayment;
    } else {
      paidTotalBrl += account.downPayment;
    }

    for (const installment of account.installments) {
      const status = getInstallmentAlertStatus(installment, account.alertDaysBefore, todayIso);

      if (status.state === 'paid') {
        if (account.currency === 'PYG') {
          paidTotalPyg += installment.amount;
        } else {
          paidTotalBrl += installment.amount;
        }
        continue;
      }

      if (account.currency === 'PYG') {
        pendingTotalPyg += installment.amount;
      } else {
        pendingTotalBrl += installment.amount;
      }

      if (status.state === 'overdue') {
        overdueCount += 1;
        urgentItems.push({ account, installment, status });
      } else if (status.state === 'due_today') {
        dueTodayCount += 1;
        urgentItems.push({ account, installment, status });
      } else if (status.state === 'due_soon') {
        dueSoonCount += 1;
        urgentItems.push({ account, installment, status });
      }
    }
  }

  urgentItems.sort((a, b) => a.installment.dueDate.localeCompare(b.installment.dueDate));

  return {
    overdueCount,
    dueTodayCount,
    dueSoonCount,
    activeAlertCount: overdueCount + dueTodayCount + dueSoonCount,
    pendingTotalPyg: Math.round(pendingTotalPyg),
    pendingTotalBrl: Number(pendingTotalBrl.toFixed(2)),
    paidTotalPyg: Math.round(paidTotalPyg),
    paidTotalBrl: Number(paidTotalBrl.toFixed(2)),
    urgentItems,
  };
}

export function formatMoneyByCurrency(amount: number, currency: CashCurrency): string {
  return currency === 'BRL' ? formatBrl(amount) : formatGs(amount);
}

export function buildWhatsappQuoteText(params: {
  items: Array<{
    name: string;
    quantity: number;
    unitPricePyg: number;
  }>;
  totalPyg: number;
  exchangeRate?: number | null;
  installmentsCount?: number;
}): string {
  const lines = ['*Orçamento Ateliê do Mate*'];
  for (const item of params.items) {
    const subtotal = item.quantity * item.unitPricePyg;
    lines.push(`• ${item.quantity}x ${item.name} — ${formatGs(subtotal)}`);
  }
  lines.push('');
  lines.push(`*Total à vista:* ${formatGs(params.totalPyg)}`);
  if (params.exchangeRate && params.exchangeRate > 0) {
    lines.push(`*Em Real:* ${formatBrl(params.totalPyg / params.exchangeRate)}`);
  }
  if (params.installmentsCount && params.installmentsCount > 1) {
    const each = Math.ceil(params.totalPyg / params.installmentsCount);
    lines.push(`*Parcelado (${params.installmentsCount}x):* ${formatGs(each)}/mês`);
  }
  return lines.join('\n');
}

export function buildWhatsappReminderText(params: {
  customerName: string;
  description: string;
  installmentNumber: number;
  installmentsCount: number;
  dueDate: string;
  amount: number;
  currency: CashCurrency;
}): string {
  const [y, m, d] = params.dueDate.split('-');
  const formattedDate = y && m && d ? `${d}/${m}/${y}` : params.dueDate;
  const formattedValue = formatMoneyByCurrency(params.amount, params.currency);

  return `Olá ${params.customerName}! Lembrete amigável da parcela ${params.installmentNumber}/${params.installmentsCount} (${params.description}) no valor de ${formattedValue} com vencimento em ${formattedDate}.`;
}
