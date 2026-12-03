import { Camera, Image as ImageIcon } from 'lucide-react';
import type { Product } from '../../types/domain';

interface ProductThumbProps {
  product: Pick<Product, 'name' | 'images'>;
  size?: 'xs' | 'sm' | 'md';
  onClick?: () => void;
  showEmptyCamera?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<ProductThumbProps['size']>, string> = {
  xs: 'w-7 h-7 rounded-lg',
  sm: 'w-10 h-10 rounded-xl',
  md: 'w-14 h-14 rounded-xl',
};

export function ProductThumb({
  product,
  size = 'sm',
  onClick,
  showEmptyCamera = false,
  className = '',
}: ProductThumbProps) {
  const images = product.images ?? [];
  const coverUrl = images[0]?.url ?? null;
  const sizeClass = SIZE_CLASSES[size];

  if (!coverUrl && !showEmptyCamera) {
    return null;
  }

  const content = coverUrl ? (
    <>
      <img
        src={coverUrl}
        alt={`Foto de ${product.name}`}
        loading="lazy"
        className="w-full h-full object-cover"
      />
      {images.length > 1 && (
        <span className="absolute bottom-0.5 right-0.5 px-1 py-0.2 rounded-md bg-stone-900/80 text-white text-[9px] font-bold leading-tight tabular-nums">
          {images.length}
        </span>
      )}
    </>
  ) : (
    <div className="w-full h-full flex flex-col items-center justify-center gap-0.5 text-stone-400">
      <Camera className={size === 'xs' ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
      {size === 'md' && <span className="text-[9px] font-bold uppercase">Foto</span>}
    </div>
  );

  const baseClass = `relative shrink-0 overflow-hidden border ${
    coverUrl
      ? 'border-stone-200 bg-stone-100'
      : 'border-dashed border-stone-300 bg-stone-50 hover:bg-stone-100 hover:border-[#4A6128]'
  } ${sizeClass} ${className}`;

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={coverUrl ? `Ver fotos de ${product.name}` : `Adicionar foto de ${product.name}`}
        title={coverUrl ? `Ver fotos de ${product.name} (${images.length}/3)` : 'Adicionar foto'}
        className={`${baseClass} transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#4A6128]`}
      >
        {content}
      </button>
    );
  }

  return (
    <div className={baseClass} aria-hidden={!coverUrl}>
      {coverUrl ? content : <ImageIcon className="w-3.5 h-3.5 text-stone-400 m-auto" />}
    </div>
  );
}
