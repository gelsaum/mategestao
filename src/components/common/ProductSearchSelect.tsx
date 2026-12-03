import { Check, Search, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { matchesProductSearch } from '../../domain/pricing';

export interface ProductSearchOption {
  id: string;
  name: string;
  metaText: string;
  thumbnailUrl?: string | null;
}

interface ProductSearchSelectProps {
  id: string;
  label: string;
  options: ProductSearchOption[];
  selectedId: string;
  onSelect: (id: string) => void;
  placeholder?: string;
  className?: string;
  hideLabel?: boolean;
}

export function ProductSearchSelect({
  id,
  label,
  options,
  selectedId,
  onSelect,
  placeholder = 'Buscar produto...',
  className = '',
  hideLabel = false,
}: ProductSearchSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const blurTimerRef = useRef<number | null>(null);

  function clearBlurTimer() {
    if (blurTimerRef.current !== null) {
      window.clearTimeout(blurTimerRef.current);
      blurTimerRef.current = null;
    }
  }

  const selectedOption = useMemo(
    () => options.find((o) => o.id === selectedId) ?? options[0] ?? null,
    [options, selectedId]
  );

  const filtered = useMemo(
    () => options.filter((o) => matchesProductSearch(o.name, query)).slice(0, 30),
    [options, query]
  );

  const inputValue = isOpen ? query : (selectedOption?.name ?? '');

  function handleSelectOption(optionId: string) {
    clearBlurTimer();
    onSelect(optionId);
    setIsOpen(false);
    setQuery('');
  }

  return (
    <div className={`relative ${className}`}>
      <label
        htmlFor={id}
        className={hideLabel ? 'sr-only' : 'block text-xs font-bold text-stone-800 mb-1'}
      >
        {label}
      </label>

      <div className="relative">
        <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-controls={`${id}-listbox`}
          aria-autocomplete="list"
          autoComplete="off"
          value={inputValue}
          placeholder={
            isOpen && selectedOption ? selectedOption.name : placeholder
          }
          onFocus={() => {
            clearBlurTimer();
            setIsOpen(true);
            setQuery('');
          }}
          onBlur={() => {
            clearBlurTimer();
            blurTimerRef.current = window.setTimeout(() => {
              blurTimerRef.current = null;
              setIsOpen(false);
              setQuery('');
            }, 150);
          }}
          onChange={(e) => {
            clearBlurTimer();
            setQuery(e.target.value);
            setIsOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setIsOpen(false);
              setQuery('');
            } else if (e.key === 'Enter' && isOpen && filtered.length > 0) {
              e.preventDefault();
              handleSelectOption(filtered[0].id);
            }
          }}
          className={`w-full h-10 pl-9 pr-8 rounded-xl border text-xs font-semibold text-stone-900 transition-colors focus:outline-none focus:ring-2 focus:ring-[#4A6128] ${
            isOpen
              ? 'border-lilac-400 bg-white'
              : 'border-stone-300 bg-white'
          }`}
        />

        {isOpen && query.length > 0 && (
          <button
            type="button"
            aria-label="Limpar busca de produto"
            onMouseDown={(e) => {
              e.preventDefault();
              setQuery('');
            }}
            className="p-1 rounded-full text-stone-400 hover:text-stone-700 absolute right-2 top-1/2 -translate-y-1/2"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {isOpen && (
        <div
          id={`${id}-listbox`}
          role="listbox"
          className="absolute z-30 mt-1 w-full bg-white rounded-xl border border-lilac-200 shadow-lg max-h-56 overflow-y-auto divide-y divide-stone-100"
        >
          {filtered.length === 0 ? (
            <div className="px-3 py-3 text-xs text-stone-500 text-center">
              Nenhum produto encontrado para &ldquo;{query.trim()}&rdquo;.
            </div>
          ) : (
            filtered.map((opt) => {
              const isSelected = opt.id === (selectedOption?.id ?? '');
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleSelectOption(opt.id);
                  }}
                  onClick={() => {
                    if (isOpen) {
                      handleSelectOption(opt.id);
                    }
                  }}
                  className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors ${
                    isSelected
                      ? 'bg-emerald-50/80 text-[#4A6128]'
                      : 'hover:bg-lilac-50/70 text-stone-800'
                  }`}
                >
                  <div className="min-w-0 flex items-center gap-2">
                    {opt.thumbnailUrl && (
                      <img
                        src={opt.thumbnailUrl}
                        alt=""
                        loading="lazy"
                        className="w-7 h-7 rounded-lg object-cover border border-stone-200 shrink-0"
                      />
                    )}
                    {isSelected && <Check className="w-3.5 h-3.5 text-[#4A6128] shrink-0" />}
                    <span className="text-xs font-semibold truncate">{opt.name}</span>
                  </div>
                  <span className="text-[11px] font-medium text-stone-500 shrink-0 tabular-nums">
                    {opt.metaText}
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
