import { describe, expect, test } from 'vitest';
import type { CreditAccount } from '../types/domain';
import {
  addDaysIso,
  buildWhatsappQuoteText,
  buildWhatsappReminderText,
  diffDaysIso,
  generateInstallmentSchedule,
  getInstallmentAlertStatus,
  summarizeCreditAlerts,
} from './credit';

describe('date arithmetic helpers', () => {
  test('adds days and calculates differences without UTC shift', () => {
    expect(addDaysIso('2026-12-02', 30)).toBe('2027-01-01');
    expect(diffDaysIso('2026-12-02', '2026-12-05')).toBe(3);
    expect(diffDaysIso('2026-12-02', '2026-11-30')).toBe(-2);
    expect(diffDaysIso('2026-12-02', '2026-12-02')).toBe(0);
  });
});

describe('generateInstallmentSchedule', () => {
  test('splits PYG integer remainder onto last installment and validates inputs', () => {
    const schedule = generateInstallmentSchedule({
      totalAmount: 250001,
      downPayment: 50000,
      installmentsCount: 2,
      firstDueDate: '2026-12-10',
      intervalDays: 30,
      currency: 'PYG',
    });

    expect(schedule).toEqual([
      { installmentNumber: 1, dueDate: '2026-12-10', amount: 100000 },
      { installmentNumber: 2, dueDate: '2027-01-09', amount: 100001 },
    ]);
  });

  test('splits BRL centavos cleanly onto last installment', () => {
    const schedule = generateInstallmentSchedule({
      totalAmount: 100,
      downPayment: 0,
      installmentsCount: 3,
      firstDueDate: '2026-12-05',
      intervalDays: 15,
      currency: 'BRL',
    });

    expect(schedule[0].amount).toBe(33.33);
    expect(schedule[1].amount).toBe(33.33);
    expect(schedule[2].amount).toBe(33.34);
  });

  test('rejects invalid downPayment >= totalAmount', () => {
    expect(() =>
      generateInstallmentSchedule({
        totalAmount: 100000,
        downPayment: 100000,
        installmentsCount: 2,
        firstDueDate: '2026-12-10',
        intervalDays: 30,
        currency: 'PYG',
      })
    ).toThrow(/menor que o valor total/i);
  });
});

describe('getInstallmentAlertStatus & summarizeCreditAlerts', () => {
  test('identifies overdue, due_today, due_soon, upcoming and paid', () => {
    const today = '2026-12-02';
    expect(getInstallmentAlertStatus({ status: 'paid', dueDate: '2026-11-01' }, 3, today).state).toBe('paid');
    expect(getInstallmentAlertStatus({ status: 'pending', dueDate: '2026-12-01' }, 3, today).state).toBe('overdue');
    expect(getInstallmentAlertStatus({ status: 'pending', dueDate: '2026-12-02' }, 3, today).state).toBe('due_today');
    expect(getInstallmentAlertStatus({ status: 'pending', dueDate: '2026-12-04' }, 3, today).state).toBe('due_soon');
    expect(getInstallmentAlertStatus({ status: 'pending', dueDate: '2026-12-20' }, 3, today).state).toBe('upcoming');
  });

  test('summarizes totals and urgent alerts sorted by due date', () => {
    const accounts: CreditAccount[] = [
      {
        id: 'c1',
        customerName: 'João Silva',
        description: 'Kit Tereré 2x',
        saleDate: '2026-11-15',
        currency: 'PYG',
        totalAmount: 200000,
        downPayment: 50000,
        installmentsCount: 2,
        alertDaysBefore: 3,
        totalCostPyg: 120000,
        createdAt: '',
        installments: [
          {
            id: 'i1',
            creditAccountId: 'c1',
            installmentNumber: 1,
            dueDate: '2026-12-04',
            amount: 75000,
            status: 'pending',
          },
          {
            id: 'i2',
            creditAccountId: 'c1',
            installmentNumber: 2,
            dueDate: '2027-01-03',
            amount: 75000,
            status: 'pending',
          },
        ],
      },
    ];

    const summary = summarizeCreditAlerts(accounts, '2026-12-02');
    expect(summary.activeAlertCount).toBe(1);
    expect(summary.dueSoonCount).toBe(1);
    expect(summary.pendingTotalPyg).toBe(150000);
    expect(summary.paidTotalPyg).toBe(50000);
    expect(summary.urgentItems[0].installment.id).toBe('i1');
  });
});

describe('WhatsApp text builders', () => {
  test('formats client quote without exposing internal costs and builds reminder text', () => {
    const quote = buildWhatsappQuoteText({
      items: [{ name: 'Cuia Porongo', quantity: 2, unitPricePyg: 95000 }],
      totalPyg: 190000,
      exchangeRate: 1400,
      installmentsCount: 2,
    });
    expect(quote).toContain('Ateliê do Mate');
    expect(quote).toContain('2x Cuia Porongo');
    expect(quote).toContain('Total à vista: Gs. 190.000');
    expect(quote).toContain('Parcelado (2x)');
    expect(quote).not.toContain('*');
    expect(quote).not.toContain('Lucro');

    const reminder = buildWhatsappReminderText({
      customerName: 'João',
      description: 'Kit Tereré',
      installmentNumber: 1,
      installmentsCount: 2,
      dueDate: '2026-12-04',
      amount: 100000,
      currency: 'PYG',
    });
    expect(reminder).toContain('João');
    expect(reminder).toContain('04/12/2026');
    expect(reminder).toContain('Gs. 100.000');
  });
});
