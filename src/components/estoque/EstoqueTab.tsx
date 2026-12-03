import { Camera, Package, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { formatGs, matchesProductSearch } from '../../domain/pricing';
import { MAX_PRODUCT_IMAGES } from '../../domain/productImages';
import { ProductPhotoModal } from '../common/ProductPhotoModal';
import { ProductThumb } from '../common/ProductThumb';

type StockFilter = 'all' | 'in_stock' | 'zero';

export function EstoqueTab() {
  const { products } = useApp();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<StockFilter>('all');
  const [photoModalProductId, setPhotoModalProductId] = useState<string | null>(null);

  const photoModalProduct = useMemo(
    () => products.find((p) => p.id === photoModalProductId) ?? null,
    [products, photoModalProductId]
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
                    <div className="min-w-0 space-y-1">
                      <h3 className="text-sm font-extrabold text-stone-900 leading-snug">
                        {product.name}
                      </h3>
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
