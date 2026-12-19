import { Calculator, Check, LogOut, SlidersHorizontal } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useApp } from '../../context/AppContext';
import { useConfirm } from '../../context/ConfirmContext';
import {
  calculateProductPricing,
  formatGs,
  parseDecimalInput,
  parseIntegerInput,
} from '../../domain/pricing';
import type { PricingCostBasis, PricingMode, RoundingStep } from '../../types/domain';

const PERCENT_PRESETS = [30, 40, 50, 60];

const ROUNDING_OPTIONS: Array<{ value: RoundingStep; label: string; hint: string }> = [
  { value: 5000, label: 'Múltiplos de Gs. 5.000', hint: 'Mais prático para troco em espécie' },
  { value: 1000, label: 'Múltiplos de Gs. 1.000', hint: 'Ajuste mais fino por milhar' },
  { value: 1, label: 'Exato (sem arredondar)', hint: 'Valor calculado ao Guarani exato' },
];

export function ConfigTab() {
  const { settings, user, repoMode, saveSettings, signOut, showToast } = useApp();
  const confirm = useConfirm();

  const [profitPercentRaw, setProfitPercentRaw] = useState(String(settings.profitPercent));
  const [pricingMode, setPricingMode] = useState<PricingMode>(settings.pricingMode);
  const [roundingStep, setRoundingStep] = useState<RoundingStep>(settings.roundingStep);
  const [costBasis, setCostBasis] = useState<PricingCostBasis>(
    settings.costBasis ?? 'replacement'
  );
  const [sampleCostRaw, setSampleCostRaw] = useState('47000');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setProfitPercentRaw(String(settings.profitPercent));
    setPricingMode(settings.pricingMode);
    setRoundingStep(settings.roundingStep);
    setCostBasis(settings.costBasis ?? 'replacement');
  }, [settings]);

  const profitPercent = parseDecimalInput(profitPercentRaw);
  const sampleCost = parseIntegerInput(sampleCostRaw);

  const isInvalidMargin = pricingMode === 'margin' && profitPercent >= 100;

  const simulator = useMemo(() => {
    if (isInvalidMargin) {
      return null;
    }
    return calculateProductPricing(sampleCost, {
      profitPercent,
      pricingMode,
      roundingStep,
    });
  }, [isInvalidMargin, sampleCost, profitPercent, pricingMode, roundingStep]);

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    if (profitPercent < 0) {
      showToast('O percentual de ganho não pode ser negativo.', 'error');
      return;
    }
    if (pricingMode === 'margin' && profitPercent >= 100) {
      showToast('Na Margem sobre venda, o percentual deve ser menor que 100%.', 'error');
      return;
    }

    const ok = await confirm({
      title: 'Salvar configurações?',
      message:
        'Tem certeza que deseja salvar os parâmetros de precificação e recalcular os preços?',
      confirmLabel: 'Sim, salvar',
      variant: 'primary',
    });
    if (!ok) return;

    setSaving(true);
    try {
      await saveSettings({
        profitPercent: Number(profitPercent.toFixed(2)),
        pricingMode,
        roundingStep,
        costBasis,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar configurações.';
      showToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <form
        onSubmit={handleSave}
        className="bg-white rounded-2xl border border-stone-200/90 shadow-xs p-4 space-y-4"
      >
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-emerald-50 text-[#4A6128] flex items-center justify-center">
            <SlidersHorizontal className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-stone-900">Parâmetros de Precificação</h2>
            <p className="text-[11px] text-stone-500">
              Recalcula todos os preços sugeridos globalmente.
            </p>
          </div>
        </div>

        {/* % de ganho padrão geral */}
        <div className="space-y-2">
          <label
            htmlFor="config-profit-percent"
            className="block text-xs font-bold text-stone-800"
          >
            % de ganho padrão geral
          </label>
          <div className="relative">
            <input
              id="config-profit-percent"
              type="text"
              inputMode="decimal"
              value={profitPercentRaw}
              onChange={(e) => setProfitPercentRaw(e.target.value)}
              className="w-full h-11 pl-3.5 pr-9 rounded-xl border border-stone-300 bg-stone-50/70 text-base font-extrabold text-stone-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#4A6128] focus:bg-white"
            />
            <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-stone-500">
              %
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {PERCENT_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setProfitPercentRaw(String(preset))}
                className={`flex-1 h-8 rounded-lg text-xs font-bold border transition-colors tabular-nums ${
                  profitPercent === preset
                    ? 'bg-[#4A6128] text-white border-[#4A6128]'
                    : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                }`}
              >
                {preset}%
              </button>
            ))}
          </div>

          {isInvalidMargin && (
            <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-xl p-2.5">
              Para Margem sobre venda, informe um valor abaixo de 100% (ex.: 30% a 60%).
            </p>
          )}
        </div>

        {/* Tipo de cálculo */}
        <div className="space-y-2">
          <span className="block text-xs font-bold text-stone-800">Tipo de cálculo</span>
          <div className="grid grid-cols-1 gap-2">
            <button
              type="button"
              onClick={() => setPricingMode('markup')}
              className={`p-3 rounded-xl border text-left transition-all ${
                pricingMode === 'markup'
                  ? 'border-[#4A6128] bg-emerald-50/60 ring-1 ring-[#4A6128]'
                  : 'border-stone-200 bg-white hover:bg-stone-50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-stone-900">Markup sobre custo</span>
                {pricingMode === 'markup' && <Check className="w-4 h-4 text-[#4A6128]" />}
              </div>
              <p className="text-[11px] text-stone-600 mt-0.5">
                Multiplica o custo: <code>Custo × (1 + %)</code>
              </p>
            </button>

            <button
              type="button"
              onClick={() => setPricingMode('margin')}
              className={`p-3 rounded-xl border text-left transition-all ${
                pricingMode === 'margin'
                  ? 'border-[#4A6128] bg-emerald-50/60 ring-1 ring-[#4A6128]'
                  : 'border-stone-200 bg-white hover:bg-stone-50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-stone-900">Margem sobre venda</span>
                {pricingMode === 'margin' && <Check className="w-4 h-4 text-[#4A6128]" />}
              </div>
              <p className="text-[11px] text-stone-600 mt-0.5">
                Garante % do preço final: <code>Custo ÷ (1 - %)</code>
              </p>
            </button>
          </div>
        </div>

        {/* Regra de arredondamento em Guaranis */}
        <div className="space-y-2">
          <span className="block text-xs font-bold text-stone-800">
            Regra de arredondamento (Gs.)
          </span>
          <div className="space-y-1.5">
            {ROUNDING_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setRoundingStep(option.value)}
                className={`w-full p-3 rounded-xl border text-left transition-all flex items-center justify-between gap-2 ${
                  roundingStep === option.value
                    ? 'border-[#4A6128] bg-emerald-50/60 ring-1 ring-[#4A6128]'
                    : 'border-stone-200 bg-white hover:bg-stone-50'
                }`}
              >
                <div>
                  <span className="block text-xs font-extrabold text-stone-900">
                    {option.label}
                  </span>
                  <span className="block text-[11px] text-stone-500">{option.hint}</span>
                </div>
                {roundingStep === option.value && (
                  <Check className="w-4 h-4 text-[#4A6128] shrink-0" />
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Base de custo para Preço Sugerido */}
        <div className="space-y-2">
          <span className="block text-xs font-bold text-stone-800">
            Base de custo p/ Preço Sugerido
          </span>
          <div className="grid grid-cols-1 gap-2">
            <button
              type="button"
              onClick={() => setCostBasis('replacement')}
              className={`p-3 rounded-xl border text-left transition-all ${
                costBasis === 'replacement'
                  ? 'border-[#4A6128] bg-emerald-50/60 ring-1 ring-[#4A6128]'
                  : 'border-stone-200 bg-white hover:bg-stone-50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-stone-900">
                  Último Custo (Reposição)
                </span>
                {costBasis === 'replacement' && <Check className="w-4 h-4 text-[#4A6128]" />}
              </div>
              <p className="text-[11px] text-stone-600 mt-0.5">
                Usa o valor pago na última compra para proteger contra alta de preço/câmbio.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setCostBasis('average')}
              className={`p-3 rounded-xl border text-left transition-all ${
                costBasis === 'average'
                  ? 'border-[#4A6128] bg-emerald-50/60 ring-1 ring-[#4A6128]'
                  : 'border-stone-200 bg-white hover:bg-stone-50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-stone-900">
                  Custo Médio Ponderado
                </span>
                {costBasis === 'average' && <Check className="w-4 h-4 text-[#4A6128]" />}
              </div>
              <p className="text-[11px] text-stone-600 mt-0.5">
                Usa a média ponderada do que está em estoque.
              </p>
            </button>
          </div>
          <p className="text-[10.5px] text-stone-500">
            O Lucro Real das vendas sempre usa o Custo Médio; o Orçamento sempre parte do Último Custo.
          </p>
        </div>

        <button
          type="submit"
          disabled={saving || isInvalidMargin}
          className="w-full h-12 rounded-xl bg-[#4A6128] hover:bg-[#3B4E20] active:scale-[0.99] text-white font-bold text-sm transition-all disabled:opacity-45 shadow-sm"
        >
          {saving ? 'Aplicando...' : 'Salvar e Recalcular Preços'}
        </button>
      </form>

      {/* Simulador em tempo real */}
      <section className="bg-white rounded-2xl border border-stone-200/90 shadow-xs p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Calculator className="w-4 h-4 text-amber-700" />
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-stone-700">
            Simulador de Preço
          </h3>
        </div>

        <div>
          <label
            htmlFor="config-sample-cost"
            className="block text-[11px] font-semibold text-stone-600 mb-1"
          >
            Custo real de exemplo (Gs.)
          </label>
          <input
            id="config-sample-cost"
            type="text"
            inputMode="numeric"
            value={sampleCostRaw}
            onChange={(e) => setSampleCostRaw(e.target.value)}
            className="w-full h-10 px-3 rounded-xl border border-stone-300 bg-stone-50/70 text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#4A6128] focus:bg-white"
          />
        </div>

        {simulator && (
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-200/70">
              <span className="block text-[10px] text-stone-500">Valor Exato</span>
              <span className="text-xs font-bold text-stone-800 tabular-nums">
                {formatGs(simulator.rawPricePyg)}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200/70">
              <span className="block text-[10px] text-emerald-700">Preço Sugerido</span>
              <span className="text-xs font-extrabold text-[#4A6128] tabular-nums">
                {formatGs(simulator.suggestedPricePyg)}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200/70">
              <span className="block text-[10px] text-amber-800">Lucro Un.</span>
              <span className="text-xs font-extrabold text-amber-900 tabular-nums">
                {formatGs(simulator.unitProfitPyg)}
              </span>
            </div>
          </div>
        )}
      </section>

      {/* Conta e Sincronização */}
      <section className="bg-white rounded-2xl border border-stone-200/90 shadow-xs p-4 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
            Sessão ({repoMode === 'supabase' ? 'Nuvem Supabase' : 'Modo Demo'})
          </p>
          <p className="text-xs font-bold text-stone-900 truncate mt-0.5">{user?.email}</p>
        </div>

        <button
          type="button"
          onClick={async () => {
            const ok = await confirm({
              title: 'Sair da conta?',
              message: 'Tem certeza que deseja sair da sua conta?',
              confirmLabel: 'Sim, sair',
              variant: 'danger',
            });
            if (ok) void signOut();
          }}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-300 text-xs font-bold text-stone-700 hover:bg-stone-100 shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sair</span>
        </button>
      </section>
    </div>
  );
}
