import { Check, PlusCircle, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { formatBrl, matchesProductSearch, normalizeProductName } from '../../domain/pricing';
import type { Product } from '../../types/domain';

interface ProductComboboxProps {
  products: Product[];
  avgCostBrlByProduct?: Map<string, number>;
  value: string;
  onChange: (name: string) => void;
}

export function ProductCombobox({
  products,
  avgCostBrlByProduct,
  value,
  onChange,
}: ProductComboboxProps) {
  const [open, setOpen] = useState(false);

  const normalizedValue = normalizeProductName(value);

  const exactMatch = useMemo(
    () => products.find((p) => p.normalizedName === normalizedValue),
    [products, normalizedValue]
  );

  const filtered = useMemo(() => {
    if (!normalizedValue) {
      return products.slice(0, 20);
    }
    return products
      .filter((p) => matchesProductSearch(p.name, value))
      .slice(0, 20);
  }, [products, normalizedValue, value]);

  const showNewHint = Boolean(value.trim()) && !exactMatch;

  return (
    <div className="relative">
      <div className="flex items-center justify-between mb-1">
        <label htmlFor="purchase-product-name" className="text-xs font-semibold text-stone-700">
          Produto (existente ou novo)
        </label>
        {exactMatch ? (
          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 tabular-nums">
            <Check className="w-3 h-3" />
            <span>
              Em estoque: {exactMatch.stockQty} un.
              {(avgCostBrlByProduct?.get(exactMatch.id) ?? 0) > 0
                ? ` · Méd: ${formatBrl(avgCostBrlByProduct!.get(exactMatch.id)!)}`
                : ''}
            </span>
          </span>
        ) : showNewHint ? (
          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
            <PlusCircle className="w-3 h-3" />
            Autocadastro
          </span>
        ) : null}
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          id="purchase-product-name"
          type="text"
          value={value}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            window.setTimeout(() => setOpen(false), 150);
          }}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
          }}
          placeholder="Ex: Cuia Porongo ou digite nome novo"
          autoComplete="off"
          className="w-full h-11 pl-9 pr-3 rounded-xl border border-stone-300 bg-stone-50/70 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#4A6128] focus:bg-white"
        />
      </div>

      {open && (filtered.length > 0 || showNewHint) && (
        <div
          role="listbox"
          className="absolute z-20 mt-1 w-full bg-white rounded-xl border border-stone-200 shadow-lg max-h-48 overflow-y-auto divide-y divide-stone-100"
        >
          {filtered.map((product) => (
            <button
              key={product.id}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onChange(product.name);
                setOpen(false);
              }}
              className="w-full px-3 py-2.5 text-left flex items-center justify-between hover:bg-emerald-50/60 transition-colors"
            >
              <div className="min-w-0 flex items-center gap-2 pr-2">
                {product.images[0]?.url && (
                  <img
                    src={product.images[0].url}
                    alt=""
                    loading="lazy"
                    className="w-7 h-7 rounded-lg object-cover border border-stone-200 shrink-0"
                  />
                )}
                <span className="text-xs font-semibold text-stone-800 truncate">
                  {product.name}
                </span>
              </div>
              <span className="text-[11px] font-medium text-stone-500 shrink-0 tabular-nums">
                Saldo: {product.stockQty}
                {(avgCostBrlByProduct?.get(product.id) ?? 0) > 0
                  ? ` · Méd s/ frete: ${formatBrl(avgCostBrlByProduct!.get(product.id)!)}`
                  : ''}
              </span>
            </button>
          ))}

          {showNewHint && (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                setOpen(false);
              }}
              className="w-full px-3 py-2.5 text-left flex items-center gap-2 bg-amber-50/50 hover:bg-amber-50 text-amber-900"
            >
              <PlusCircle className="w-4 h-4 text-amber-700 shrink-0" />
              <span className="text-xs font-semibold truncate">
                Cadastrar novo: &ldquo;{value.trim()}&rdquo;
              </span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
