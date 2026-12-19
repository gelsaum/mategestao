import { Camera, Package, Pencil, Percent, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useConfirm } from '../../context/ConfirmContext';
import {
  buildProductAverageCostBrlMap,
  formatBrl,
  formatGs,
  matchesProductSearch,
  parseDecimalInput,
} from '../../domain/pricing';
import { MAX_PRODUCT_IMAGES } from '../../domain/productImages';
import { ProductPhotoModal } from '../common/ProductPhotoModal';
import { ProductThumb } from '../common/ProductThumb';

type StockFilter = 'all' | 'in_stock' | 'zero';

export function EstoqueTab() {
  const { products, purchaseOrders, settings, saveProductDefaultProfit, renameProduct, showToast } =
    useApp();
  const confirm = useConfirm();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<StockFilter>('all');
  const [photoModalProductId, setPhotoModalProductId] = useState<string | null>(null);
  const [editingProfitProductId, setEditingProfitProductId] = useState<string | null>(null);
  const [profitDraftRaw, setProfitDraftRaw] = useState('');
  const [savingProfitId, setSavingProfitId] = useState<string | null>(null);
  const [editingNameProductId, setEditingNameProductId] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState('');
  const [savingNameId, setSavingNameId] = useState<string | null>(null);

  async function handleSaveName(productId: string, oldName: string) {
    if (!nameDraft.trim()) {
      showToast('Informe um nome válido para o produto.', 'error');
      return;
    }
    const ok = await confirm({
      title: 'Salvar novo nome?',
      message: `Tem certeza que deseja renomear "${oldName}" para "${nameDraft.trim()}"?`,
      confirmLabel: 'Sim, salvar',
      variant: 'primary',
    });
    if (!ok) return;
    setSavingNameId(productId);
    try {
      await renameProduct(productId, nameDraft);
      setEditingNameProductId(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao renomear produto.', 'error');
    } finally {
      setSavingNameId(null);
    }
  }

  const photoModalProduct = useMemo(
    () => products.find((p) => p.id === photoModalProductId) ?? null,
    [products, photoModalProductId]
  );

  const avgCostNoFreightBrlByProduct = useMemo(
    () => buildProductAverageCostBrlMap(products, purchaseOrders, { includeFreight: false }),
    [products, purchaseOrders]
  );

  const avgCostWithFreightBrlByProduct = useMemo(
    () => buildProductAverageCostBrlMap(products, purchaseOrders, { includeFreight: true }),
    [products, purchaseOrders]
  );

  const summary = useMemo(() => {
    const totalUnits = products.reduce((sum, p) => sum + p.stockQty, 0);
    const totalStockCost = products.reduce((sum, p) => sum + p.stockQty * p.realUnitCostPyg, 0);
    return {
      skus: products.length,
      totalUnits,
      totalStockCost,
    };
  }, [products]);

  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      if (filter === 'in_stock' && product.stockQty <= 0) return false;
      if (filter === 'zero' && product.stockQty > 0) return false;
      if (query.trim() && !matchesProductSearch(product.name, query)) {
        return false;
      }
      return true;
    });
  }, [products, query, filter]);

  return (
    <div className="space-y-3.5">
      {/* Resumo compacto */}
      <div className="grid grid-cols-3 gap-2">
        <div className="bg-white rounded-2xl border border-stone-200/90 p-3 shadow-xs">
          <span className="block text-[10px] font-semibold text-stone-500 uppercase">Produtos</span>
          <span className="text-base font-extrabold text-stone-900 tabular-nums">
            {summary.skus}
          </span>
        </div>
        <div className="bg-white rounded-2xl border border-stone-200/90 p-3 shadow-xs">
          <span className="block text-[10px] font-semibold text-stone-500 uppercase">Unidades</span>
          <span className="text-base font-extrabold text-[#4A6128] tabular-nums">
            {summary.totalUnits}
          </span>
        </div>
        <div className="bg-white rounded-2xl border border-stone-200/90 p-3 shadow-xs">
          <span className="block text-[10px] font-semibold text-stone-500 uppercase">
            Custo Total
          </span>
          <span className="text-xs font-extrabold text-stone-900 tabular-nums leading-6 block truncate">
            {formatGs(summary.totalStockCost)}
          </span>
        </div>
      </div>

      {/* Busca rápida + Filtros */}
      <div className="space-y-2">
        <div className="relative">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar no estoque..."
            aria-label="Buscar no estoque"
            className="w-full h-11 pl-10 pr-9 rounded-xl border border-stone-300 bg-white text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#4A6128]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Limpar busca"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-700"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {(
            [
              { id: 'all', label: 'Todos' },
              { id: 'in_stock', label: 'Com saldo' },
              { id: 'zero', label: 'Zerados' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${
                filter === item.id
                  ? 'bg-[#4A6128] text-white'
                  : 'bg-white text-stone-600 border border-stone-200 hover:bg-stone-100'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Lista limpa de produtos */}
      {filteredProducts.length === 0 ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center space-y-2">
          <Package className="w-8 h-8 text-stone-300 mx-auto" />
          <p className="text-xs font-semibold text-stone-600">
            Nenhum produto encontrado para o filtro atual.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredProducts.map((product) => {
            const hasDifferentLastCost =
              product.lastUnitCostPyg > 0 &&
              product.lastUnitCostPyg !== product.realUnitCostPyg;
            const totalItemStockCost = product.stockQty * product.realUnitCostPyg;
            const stockBadgeClass =
              product.stockQty <= 0
                ? 'bg-red-50 text-red-700 border-red-200'
                : product.stockQty <= 2
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : 'bg-emerald-50 text-emerald-800 border-emerald-200';

            return (
              <article
                key={product.id}
                className="bg-white rounded-2xl border border-stone-200/90 shadow-xs p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <ProductThumb
                      product={product}
                      size="md"
                      showEmptyCamera
                      onClick={() => setPhotoModalProductId(product.id)}
                    />
                    <div className="min-w-0 space-y-1 flex-1">
                      {editingNameProductId === product.id ? (
                        <div className="space-y-1.5">
                          <input
                            type="text"
                            aria-label={`Novo nome de ${product.name}`}
                            value={nameDraft}
                            onChange={(e) => setNameDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                void handleSaveName(product.id, product.name);
                              } else if (e.key === 'Escape') {
                                setEditingNameProductId(null);
                              }
                            }}
                            className="w-full h-8 px-2.5 rounded-lg border border-stone-300 bg-white text-xs font-bold text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#4A6128]"
                          />
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={savingNameId === product.id}
                              onClick={() => void handleSaveName(product.id, product.name)}
                              className="h-7 px-2.5 rounded-lg bg-[#4A6128] hover:bg-[#3B4E20] text-white text-[10.5px] font-bold disabled:opacity-50"
                            >
                              {savingNameId === product.id ? 'Salvando...' : 'Salvar nome'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingNameProductId(null)}
                              className="h-7 px-2 rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-100 text-[10.5px] font-semibold"
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <h3 className="text-sm font-extrabold text-stone-900 leading-snug">
                            {product.name}
                          </h3>
                          <div className="flex items-center gap-3 flex-wrap">
                            <button
                              type="button"
                              onClick={() => setPhotoModalProductId(product.id)}
                              className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[#4A6128] hover:underline"
                            >
                              <Camera className="w-3 h-3" />
                              <span>
                                {product.images.length > 0
                                  ? `Fotos (${product.images.length}/${MAX_PRODUCT_IMAGES})`
                                  : 'Adicionar foto'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingNameProductId(product.id);
                                setNameDraft(product.name);
                              }}
                              aria-label={`Editar nome de ${product.name}`}
                              className="inline-flex items-center gap-1 text-[10.5px] font-bold text-stone-600 hover:text-stone-900 hover:underline"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>Editar nome</span>
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 px-2.5 py-0.5 rounded-full text-[11px] font-bold border tabular-nums ${stockBadgeClass}`}
                  >
                    Saldo: {product.stockQty} un.
                  </span>
                </div>

                {/* Custo Real em destaque + Total em Estoque */}
                <div className="flex items-end justify-between gap-3 pt-1.5 border-t border-stone-100">
                  <div>
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                      {hasDifferentLastCost ? 'Custo Médio Real' : 'Custo Real'}
                    </span>
                    <span className="text-lg font-extrabold text-[#4A6128] tabular-nums leading-tight">
                      {formatGs(product.realUnitCostPyg)}
                    </span>
                    {(avgCostNoFreightBrlByProduct.get(product.id) ?? 0) > 0 && (() => {
                      const noFreight = avgCostNoFreightBrlByProduct.get(product.id)!;
                      const withFreight = avgCostWithFreightBrlByProduct.get(product.id) ?? 0;
                      return (
                        <span className="block text-[11px] font-bold text-stone-600 tabular-nums mt-0.5">
                          Média s/ frete: {formatBrl(noFreight)}
                          {withFreight > 0 && withFreight !== noFreight
                            ? ` · c/ frete: ${formatBrl(withFreight)}`
                            : ''}
                        </span>
                      );
                    })()}
                  </div>

                  <div className="text-right">
                    <span className="block text-[10px] text-stone-500">Total em Estoque</span>
                    <span className="text-xs font-bold text-stone-800 tabular-nums">
                      {formatGs(totalItemStockCost)}
                    </span>
                  </div>
                </div>

                {hasDifferentLastCost && (
                  <div className="pt-1.5 border-t border-stone-100 flex items-center justify-between text-[11px] text-stone-600 tabular-nums">
                    <span>Últ. Custo (Reposição):</span>
                    <span className="font-bold text-stone-900">
                      {formatGs(product.lastUnitCostPyg)}
                    </span>
                  </div>
                )}

                {/* Porcentagem de lucro fixa do produto */}
                <div className="pt-1.5 border-t border-stone-100">
                  {editingProfitProductId === product.id ? (
                    <div className="space-y-2">
                      <div className="flex items-center gap-1.5">
                        <div className="relative flex-1">
                          <input
                            type="text"
                            inputMode="decimal"
                            aria-label={`Lucro fixo de ${product.name} (%)`}
                            value={profitDraftRaw}
                            onChange={(e) => setProfitDraftRaw(e.target.value)}
                            placeholder={String(settings.profitPercent)}
                            className="w-full h-8 pl-2.5 pr-6 rounded-lg border border-stone-300 bg-white text-xs font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#4A6128]"
                          />
                          <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] font-bold text-stone-500">
                            %
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={savingProfitId === product.id}
                          onClick={async () => {
                            const parsed = parseDecimalInput(profitDraftRaw);
                            if (!profitDraftRaw.trim() || parsed < 0 || parsed >= 1000) {
                              showToast('Informe uma porcentagem válida entre 0 e 999%.', 'error');
                              return;
                            }
                            const ok = await confirm({
                              title: 'Salvar % de lucro?',
                              message: `Tem certeza que deseja definir +${parsed}% como lucro fixo de "${product.name}"?`,
                              confirmLabel: 'Sim, salvar',
                              variant: 'primary',
                            });
                            if (!ok) return;
                            setSavingProfitId(product.id);
                            try {
                              await saveProductDefaultProfit(product.id, parsed);
                              setEditingProfitProductId(null);
                            } catch (err) {
                              showToast(
                                err instanceof Error ? err.message : 'Erro ao salvar %.',
                                'error'
                              );
                            } finally {
                              setSavingProfitId(null);
                            }
                          }}
                          className="h-8 px-2.5 rounded-lg bg-[#4A6128] hover:bg-[#3B4E20] text-white text-[11px] font-bold disabled:opacity-50"
                        >
                          {savingProfitId === product.id ? 'Salvando...' : 'Salvar %'}
                        </button>
                        {product.defaultProfitPercent != null && (
                          <button
                            type="button"
                            disabled={savingProfitId === product.id}
                            onClick={async () => {
                              const ok = await confirm({
                                title: 'Voltar para % padrão?',
                                message: `Tem certeza que deseja remover o lucro fixo de "${product.name}" e usar a Config global?`,
                                confirmLabel: 'Sim, usar Config',
                                variant: 'danger',
                              });
                              if (!ok) return;
                              setSavingProfitId(product.id);
                              try {
                                await saveProductDefaultProfit(product.id, null);
                                setEditingProfitProductId(null);
                              } finally {
                                setSavingProfitId(null);
                              }
                            }}
                            className="h-8 px-2 rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-100 text-[10.5px] font-semibold"
                          >
                            Usar Config
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setEditingProfitProductId(null)}
                          className="h-8 px-2 rounded-lg border border-stone-200 text-stone-500 hover:bg-stone-100 text-[10.5px] font-semibold"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Percent className="w-3 h-3 text-lilac-600 shrink-0" />
                        {product.defaultProfitPercent != null ? (
                          <span className="font-bold text-lilac-900 bg-lilac-100 border border-lilac-200 px-2 py-0.5 rounded-full tabular-nums">
                            Lucro fixo: +{product.defaultProfitPercent}%
                          </span>
                        ) : (
                          <span className="text-stone-500 tabular-nums">
                            Lucro padrão: Config ({settings.profitPercent}%)
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingProfitProductId(product.id);
                          setProfitDraftRaw(
                            String(product.defaultProfitPercent ?? settings.profitPercent)
                          );
                        }}
                        aria-label={`Definir lucro fixo de ${product.name}`}
                        className="text-[11px] font-bold text-[#4A6128] hover:underline shrink-0"
                      >
                        {product.defaultProfitPercent != null ? 'Alterar %' : 'Definir %'}
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ProductPhotoModal
        product={photoModalProduct}
        onClose={() => setPhotoModalProductId(null)}
      />
    </div>
  );
}
