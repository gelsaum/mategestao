import {
  ArrowLeftRight,
  ArrowRight,
  Banknote,
  PlusCircle,
  Trash2,
  User,
  Wallet,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { useApp } from '../../context/AppContext';
import { useConfirm } from '../../context/ConfirmContext';
import {
  calculateCashBalances,
  calculateImpliedRate,
  formatBrl,
  formatGs,
  formatRate,
  getLocalTodayIso,
  parseDecimalInput,
  parseIntegerInput,
} from '../../domain/pricing';
import type {
  CashCurrency,
  CashExchangeDirection,
  CashMovementType,
} from '../../types/domain';

type ActionMode = 'exchange' | 'manual';
type HistoryFilter = 'all' | 'exchange' | 'sale_in' | 'purchase_out' | 'manual';

const MOVEMENT_LABEL: Record<CashMovementType, string> = {
  sale_in: 'Venda / Sorteio',
  purchase_out: 'Compra',
  exchange: 'Conversão',
  manual_in: 'Entrada Manual',
  manual_out: 'Retirada Manual',
};

const MOVEMENT_BADGE_CLASS: Record<CashMovementType, string> = {
  sale_in: 'bg-emerald-100 text-emerald-900',
  purchase_out: 'bg-rose-100 text-rose-900',
  exchange: 'bg-amber-100 text-amber-900',
  manual_in: 'bg-sky-100 text-sky-900',
  manual_out: 'bg-stone-200 text-stone-800',
};

function formatDatePt(iso: string): string {
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

function formatCreatorLabel(email?: string | null): string {
  if (!email) return '';
  const trimmed = email.trim();
  const atIndex = trimmed.indexOf('@');
  return atIndex > 0 ? trimmed.slice(0, atIndex) : trimmed;
}

function formatTimePt(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function CaixaTab() {
  const {
    cashMovements,
    submitCashExchange,
    submitManualCashMovement,
    removeCashMovement,
    removeSale,
    showToast,
  } = useApp();
  const confirm = useConfirm();

  const [actionMode, setActionMode] = useState<ActionMode>('exchange');
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('all');

  // Exchange form state
  const [exchangeDate, setExchangeDate] = useState(getLocalTodayIso);
  const [direction, setDirection] = useState<CashExchangeDirection>('pyg_to_brl');
  const [amountPygRaw, setAmountPygRaw] = useState('');
  const [amountBrlRaw, setAmountBrlRaw] = useState('');
  const [exchangeNote, setExchangeNote] = useState('');
  const [submittingExchange, setSubmittingExchange] = useState(false);

  // Manual entry form state
  const [manualDate, setManualDate] = useState(getLocalTodayIso);
  const [manualType, setManualType] = useState<'manual_in' | 'manual_out'>('manual_in');
  const [manualCurrency, setManualCurrency] = useState<CashCurrency>('BRL');
  const [manualAmountRaw, setManualAmountRaw] = useState('');
  const [manualDesc, setManualDesc] = useState('');
  const [submittingManual, setSubmittingManual] = useState(false);

  // Delete state
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const balances = useMemo(() => calculateCashBalances(cashMovements), [cashMovements]);

  const parsedAmountPyg = parseIntegerInput(amountPygRaw);
  const parsedAmountBrl = parseDecimalInput(amountBrlRaw);
  const impliedRate = useMemo(
    () => calculateImpliedRate(parsedAmountPyg, parsedAmountBrl),
    [parsedAmountPyg, parsedAmountBrl]
  );

  const filteredMovements = useMemo(() => {
    if (historyFilter === 'all') return cashMovements;
    if (historyFilter === 'manual') {
      return cashMovements.filter(
        (m) => m.movementType === 'manual_in' || m.movementType === 'manual_out'
      );
    }
    return cashMovements.filter((m) => m.movementType === historyFilter);
  }, [cashMovements, historyFilter]);

  async function handleSubmitExchange(event: FormEvent) {
    event.preventDefault();
    if (parsedAmountPyg <= 0 || parsedAmountBrl <= 0) {
      showToast('Informe os dois valores (em Gs. e em R$) maiores que zero.', 'error');
      return;
    }

    const ok = await confirm({
      title: 'Registrar conversão?',
      message: 'Tem certeza que deseja registrar esta conversão de câmbio no Caixa?',
      confirmLabel: 'Sim, registrar',
      variant: 'primary',
    });
    if (!ok) return;

    setSubmittingExchange(true);
    try {
      await submitCashExchange({
        movementDate: exchangeDate,
        direction,
        amountPyg: parsedAmountPyg,
        amountBrl: parsedAmountBrl,
        description: exchangeNote.trim() || undefined,
      });
      setAmountPygRaw('');
      setAmountBrlRaw('');
      setExchangeNote('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao registrar conversão.', 'error');
    } finally {
      setSubmittingExchange(false);
    }
  }

  async function handleSubmitManual(event: FormEvent) {
    event.preventDefault();
    const amount =
      manualCurrency === 'PYG'
        ? parseIntegerInput(manualAmountRaw)
        : parseDecimalInput(manualAmountRaw);

    if (amount <= 0) {
      showToast('Informe um valor maior que zero.', 'error');
      return;
    }

    const ok = await confirm({
      title: 'Registrar lançamento?',
      message: 'Tem certeza que deseja registrar esta entrada/retirada manual no Caixa?',
      confirmLabel: 'Sim, registrar',
      variant: 'primary',
    });
    if (!ok) return;

    setSubmittingManual(true);
    try {
      await submitManualCashMovement({
        movementDate: manualDate,
        movementType: manualType,
        currency: manualCurrency,
        amount,
        description:
          manualDesc.trim() ||
          (manualType === 'manual_in' ? 'Aporte no caixa' : 'Retirada do caixa'),
      });
      setManualAmountRaw('');
      setManualDesc('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao lançar movimentação.', 'error');
    } finally {
      setSubmittingManual(false);
    }
  }

  async function handleDeleteMovement(mov: {
    id: string;
    movementType: CashMovementType;
    saleId?: string | null;
    description: string;
  }) {
    const isLinkedSale = mov.movementType === 'sale_in' && Boolean(mov.saleId);
    const ok = await confirm(
      isLinkedSale
        ? {
            title: 'Estornar venda?',
            message:
              'Tem certeza que deseja estornar esta venda? O estoque e o Caixa serão revertidos.',
            confirmLabel: 'Sim, estornar',
            variant: 'danger',
          }
        : {
            title: 'Excluir movimentação?',
            message: `Tem certeza que deseja excluir "${mov.description}" do Caixa?`,
            confirmLabel: 'Sim, excluir',
            variant: 'danger',
          }
    );
    if (!ok) return;

    setDeletingId(mov.id);
    try {
      if (isLinkedSale && mov.saleId) {
        await removeSale(mov.saleId);
      } else {
        await removeCashMovement(mov.id);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao excluir movimentação.', 'error');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-4">
      {/* Saldos atuais em Real e em Guarani */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="bg-emerald-900 rounded-2xl border border-emerald-800 shadow-xs p-3.5 text-white">
          <div className="flex items-center gap-1.5 text-emerald-200 mb-1">
            <Banknote className="w-3.5 h-3.5" />
            <span className="text-[11px] font-bold uppercase tracking-wide">Caixa em Real</span>
          </div>
          <p
            className={`text-base font-extrabold tabular-nums ${
              balances.balanceBrl < 0 ? 'text-red-300' : 'text-white'
            }`}
          >
            {formatBrl(balances.balanceBrl)}
          </p>
          <span className="text-[10px] text-emerald-200/80 block mt-0.5">
            Saldo para pedidos
          </span>
        </div>

        <div className="bg-white rounded-2xl border border-stone-200/90 shadow-xs p-3.5">
          <div className="flex items-center gap-1.5 text-stone-500 mb-1">
            <Wallet className="w-3.5 h-3.5 text-amber-700" />
            <span className="text-[11px] font-bold uppercase tracking-wide">Caixa Guarani</span>
          </div>
          <p
            className={`text-base font-extrabold tabular-nums ${
              balances.balancePyg < 0 ? 'text-red-600' : 'text-stone-900'
            }`}
          >
            {formatGs(balances.balancePyg)}
          </p>
          <span className="text-[10px] text-stone-500 block mt-0.5">
            Disponível em espécie
          </span>
        </div>
      </div>

      {/* Formulário: Converter / Transferir ou Aporte / Retirada */}
      <section className="bg-white rounded-2xl border border-stone-200/90 shadow-xs p-4 space-y-3.5">
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-stone-100">
          <button
            type="button"
            onClick={() => setActionMode('exchange')}
            className={`h-9 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
              actionMode === 'exchange'
                ? 'bg-white text-amber-900 shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>Converter Câmbio</span>
          </button>

          <button
            type="button"
            onClick={() => setActionMode('manual')}
            className={`h-9 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
              actionMode === 'manual'
                ? 'bg-white text-[#4A6128] shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>Entrada / Retirada</span>
          </button>
        </div>

        {actionMode === 'exchange' ? (
          <form onSubmit={handleSubmitExchange} className="space-y-3">
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-amber-50 border border-amber-200/70">
              <button
                type="button"
                onClick={() => setDirection('pyg_to_brl')}
                className={`h-8 rounded-lg text-[11px] font-bold transition-all ${
                  direction === 'pyg_to_brl'
                    ? 'bg-amber-700 text-white shadow-xs'
                    : 'text-amber-900'
                }`}
              >
                Gs. → R$ (p/ Pedidos)
              </button>
              <button
                type="button"
                onClick={() => setDirection('brl_to_pyg')}
                className={`h-8 rounded-lg text-[11px] font-bold transition-all ${
                  direction === 'brl_to_pyg'
                    ? 'bg-amber-700 text-white shadow-xs'
                    : 'text-amber-900'
                }`}
              >
                R$ → Gs.
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor="exchange-pyg"
                  className="block text-[11px] font-semibold text-stone-700 mb-1"
                >
                  {direction === 'pyg_to_brl' ? 'Retirou em Gs.' : 'Entrou em Gs.'}
                </label>
                <input
                  id="exchange-pyg"
                  type="text"
                  inputMode="numeric"
                  required
                  value={amountPygRaw}
                  onChange={(e) => setAmountPygRaw(e.target.value)}
                  placeholder="710000"
                  className="w-full h-10 px-3 rounded-xl border border-stone-300 bg-stone-50/70 text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#4A6128] focus:bg-white"
                />
              </div>

              <div>
                <label
                  htmlFor="exchange-brl"
                  className="block text-[11px] font-semibold text-stone-700 mb-1"
                >
                  {direction === 'pyg_to_brl' ? 'Entrou em R$' : 'Retirou em R$'}
                </label>
                <input
                  id="exchange-brl"
                  type="text"
                  inputMode="decimal"
                  required
                  value={amountBrlRaw}
                  onChange={(e) => setAmountBrlRaw(e.target.value)}
                  placeholder="500,00"
                  className="w-full h-10 px-3 rounded-xl border border-stone-300 bg-stone-50/70 text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#4A6128] focus:bg-white"
                />
              </div>
            </div>

            {impliedRate !== null && (
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between text-xs">
                <span className="font-semibold text-amber-950">Cotação da transferência:</span>
                <span className="font-extrabold text-amber-950 tabular-nums">
                  1 R$ = {formatRate(impliedRate)} Gs.
                </span>
              </div>
            )}

            <div className="grid grid-cols-5 gap-2">
              <div className="col-span-2">
                <label
                  htmlFor="exchange-date"
                  className="block text-[11px] font-semibold text-stone-700 mb-1"
                >
                  Data
                </label>
                <input
                  id="exchange-date"
                  type="date"
                  required
                  value={exchangeDate}
                  onChange={(e) => setExchangeDate(e.target.value)}
                  className="w-full h-10 px-2.5 rounded-xl border border-stone-300 bg-stone-50/70 text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#4A6128] focus:bg-white"
                />
              </div>
              <div className="col-span-3">
                <label
                  htmlFor="exchange-note"
                  className="block text-[11px] font-semibold text-stone-700 mb-1"
                >
                  Observação (opcional)
                </label>
                <input
                  id="exchange-note"
                  type="text"
                  value={exchangeNote}
                  onChange={(e) => setExchangeNote(e.target.value)}
                  placeholder="Ex: Câmbio para pedido"
                  className="w-full h-10 px-3 rounded-xl border border-stone-300 bg-stone-50/70 text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#4A6128] focus:bg-white"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submittingExchange || impliedRate === null}
              className="w-full h-11 rounded-xl bg-[#4A6128] hover:bg-[#3B4E20] text-white font-bold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-45 shadow-sm"
            >
              <span>
                {submittingExchange ? 'Registrando...' : 'Registrar Conversão no Caixa'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        ) : (
          <form onSubmit={handleSubmitManual} className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-stone-100">
                <button
                  type="button"
                  onClick={() => setManualType('manual_in')}
                  className={`h-8 rounded-lg text-[11px] font-bold ${
                    manualType === 'manual_in'
                      ? 'bg-white text-[#4A6128] shadow-xs'
                      : 'text-stone-600'
                  }`}
                >
                  Entrada
                </button>
                <button
                  type="button"
                  onClick={() => setManualType('manual_out')}
                  className={`h-8 rounded-lg text-[11px] font-bold ${
                    manualType === 'manual_out'
                      ? 'bg-white text-red-700 shadow-xs'
                      : 'text-stone-600'
                  }`}
                >
                  Retirada
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-stone-100">
                <button
                  type="button"
                  onClick={() => setManualCurrency('BRL')}
                  className={`h-8 rounded-lg text-[11px] font-bold ${
                    manualCurrency === 'BRL'
                      ? 'bg-white text-stone-900 shadow-xs'
                      : 'text-stone-600'
                  }`}
                >
                  Real (R$)
                </button>
                <button
                  type="button"
                  onClick={() => setManualCurrency('PYG')}
                  className={`h-8 rounded-lg text-[11px] font-bold ${
                    manualCurrency === 'PYG'
                      ? 'bg-white text-stone-900 shadow-xs'
                      : 'text-stone-600'
                  }`}
                >
                  Guarani (Gs.)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-5 gap-2">
              <div className="col-span-2">
                <label
                  htmlFor="manual-date"
                  className="block text-[11px] font-semibold text-stone-700 mb-1"
                >
                  Data
                </label>
                <input
                  id="manual-date"
                  type="date"
                  required
                  value={manualDate}
                  onChange={(e) => setManualDate(e.target.value)}
                  className="w-full h-10 px-2.5 rounded-xl border border-stone-300 bg-stone-50/70 text-xs text-stone-900"
                />
              </div>

              <div className="col-span-3">
                <label
                  htmlFor="manual-amount"
                  className="block text-[11px] font-semibold text-stone-700 mb-1"
                >
                  Valor ({manualCurrency === 'BRL' ? 'R$' : 'Gs.'})
                </label>
                <input
                  id="manual-amount"
                  type="text"
                  inputMode={manualCurrency === 'BRL' ? 'decimal' : 'numeric'}
                  required
                  value={manualAmountRaw}
                  onChange={(e) => setManualAmountRaw(e.target.value)}
                  placeholder={manualCurrency === 'BRL' ? '100,00' : '150000'}
                  className="w-full h-10 px-3 rounded-xl border border-stone-300 bg-stone-50/70 text-sm font-bold tabular-nums"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="manual-desc"
                className="block text-[11px] font-semibold text-stone-700 mb-1"
              >
                Descrição
              </label>
              <input
                id="manual-desc"
                type="text"
                value={manualDesc}
                onChange={(e) => setManualDesc(e.target.value)}
                placeholder="Ex: Aporte sócio / Pagamento embalagem"
                className="w-full h-10 px-3 rounded-xl border border-stone-300 bg-stone-50/70 text-xs text-stone-900"
              />
            </div>

            <button
              type="submit"
              disabled={submittingManual}
              className="w-full h-11 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-sm transition-colors disabled:opacity-45"
            >
              {submittingManual ? 'Salvando...' : 'Registrar Lançamento'}
            </button>
          </form>
        )}
      </section>

      {/* Extrato do Caixa */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 px-1">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-stone-600">
            Extrato ({filteredMovements.length})
          </h2>
        </div>

        <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
          {(
            [
              { id: 'all', label: 'Todos' },
              { id: 'exchange', label: 'Conversões' },
              { id: 'sale_in', label: 'Vendas' },
              { id: 'purchase_out', label: 'Compras' },
              { id: 'manual', label: 'Manuais' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setHistoryFilter(opt.id)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 transition-colors ${
                historyFilter === opt.id
                  ? 'bg-[#4A6128] text-white'
                  : 'bg-white text-stone-600 border border-stone-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {filteredMovements.length === 0 ? (
          <div className="bg-white rounded-2xl border border-stone-200 p-6 text-center text-xs text-stone-500">
            Nenhuma movimentação encontrada.
          </div>
        ) : (
          <div className="space-y-2">
            {filteredMovements.map((mov) => {
              const isLinkedSale = mov.movementType === 'sale_in' && Boolean(mov.saleId);
              const canDelete =
                mov.movementType === 'exchange' ||
                mov.movementType === 'manual_in' ||
                mov.movementType === 'manual_out' ||
                isLinkedSale;

              return (
                <article
                  key={mov.id}
                  className="bg-white rounded-2xl border border-stone-200/90 shadow-xs p-3 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            MOVEMENT_BADGE_CLASS[mov.movementType]
                          }`}
                        >
                          {MOVEMENT_LABEL[mov.movementType]}
                        </span>
                        <span className="text-[11px] font-semibold text-stone-500">
                          {formatDatePt(mov.movementDate)}
                        </span>
                        {mov.exchangeRate != null && mov.exchangeRate > 0 && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-stone-100 text-stone-700 tabular-nums">
                            1 R$ = {formatRate(mov.exchangeRate)} Gs.
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-bold text-stone-900 mt-1 truncate">
                        {mov.description}
                      </p>
                    </div>

                    <div className="text-right shrink-0 tabular-nums">
                      {mov.deltaBrl !== 0 && (
                        <p
                          className={`text-xs font-extrabold ${
                            mov.deltaBrl > 0 ? 'text-[#4A6128]' : 'text-rose-700'
                          }`}
                        >
                          {mov.deltaBrl > 0 ? '+' : ''}
                          {formatBrl(mov.deltaBrl)}
                        </p>
                      )}
                      {mov.deltaPyg !== 0 && (
                        <p
                          className={`text-xs font-extrabold ${
                            mov.deltaPyg > 0 ? 'text-[#4A6128]' : 'text-rose-700'
                          }`}
                        >
                          {mov.deltaPyg > 0 ? '+' : ''}
                          {formatGs(mov.deltaPyg)}
                        </p>
                      )}
                    </div>
                  </div>

                  {(mov.createdByEmail || canDelete) && (
                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-stone-100">
                      <div className="min-w-0">
                        {mov.createdByEmail && (
                          <span
                            title={mov.createdByEmail}
                            className="inline-flex items-center gap-1 text-[10.5px] font-medium text-stone-500 max-w-full truncate"
                          >
                            <User className="w-3 h-3 text-stone-400 shrink-0" />
                            <span className="truncate">
                              Por: {formatCreatorLabel(mov.createdByEmail)}
                              {formatTimePt(mov.createdAt) ? ` · ${formatTimePt(mov.createdAt)}` : ''}
                            </span>
                          </span>
                        )}
                      </div>

                      {canDelete && (
                        <div className="shrink-0">
                          <button
                            type="button"
                            disabled={deletingId === mov.id}
                            onClick={() => void handleDeleteMovement(mov)}
                            className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-stone-500 hover:text-red-700 disabled:opacity-50"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>
                              {deletingId === mov.id
                                ? 'Estornando...'
                                : isLinkedSale
                                  ? 'Estornar venda'
                                  : 'Excluir'}
                            </span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
