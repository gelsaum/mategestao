import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Plus,
  Share2,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useApp } from '../../context/AppContext';
import { useConfirm } from '../../context/ConfirmContext';
import {
  downloadProductImage,
  MAX_PRODUCT_IMAGES,
  shareProductImages,
} from '../../domain/productImages';
import type { Product } from '../../types/domain';

interface ProductPhotoModalProps {
  product: Product | null;
  onClose: () => void;
}

export function ProductPhotoModal({ product, onClose }: ProductPhotoModalProps) {
  const {
    uploadProductImages,
    removeProductImage,
    makePrimaryProductImage,
    showToast,
  } = useApp();
  const confirm = useConfirm();

  const [activeIndex, setActiveIndex] = useState(0);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const images = product?.images ?? [];
  const safeIndex = images.length > 0 ? Math.min(activeIndex, images.length - 1) : 0;
  const activeImage = images[safeIndex] ?? null;

  useEffect(() => {
    setActiveIndex(0);
  }, [product?.id]);

  useEffect(() => {
    if (!product) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft' && images.length > 1) {
        setActiveIndex((prev) => (prev - 1 + images.length) % images.length);
      } else if (e.key === 'ArrowRight' && images.length > 1) {
        setActiveIndex((prev) => (prev + 1) % images.length);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [product, images.length, onClose]);

  if (!product) {
    return null;
  }

  const remainingSlots = Math.max(0, MAX_PRODUCT_IMAGES - images.length);

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const selected = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (selected.length === 0 || !product) return;

    setBusyAction('upload');
    try {
      await uploadProductImages(product.id, selected);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao enviar foto.', 'error');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDownload() {
    if (!product || !activeImage) return;
    setBusyAction('download');
    try {
      await downloadProductImage(activeImage.url, product.name, safeIndex);
      showToast('Foto baixada!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao baixar foto.', 'error');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleShare() {
    if (!product || !activeImage) return;
    setBusyAction('share');
    try {
      const result = await shareProductImages(
        [{ url: activeImage.url, productName: product.name, index: safeIndex }],
        product.name
      );
      if (result === 'downloaded') {
        showToast('Foto baixada para você enviar no WhatsApp!', 'info');
      } else {
        showToast('Pronto para compartilhar!');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao compartilhar foto.', 'error');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSetPrimary() {
    if (!product || !activeImage || safeIndex === 0) return;
    const ok = await confirm({
      title: 'Definir como capa?',
      message: `Tem certeza que deseja usar esta foto como capa de "${product.name}"?`,
      confirmLabel: 'Sim, definir',
      variant: 'primary',
    });
    if (!ok) return;
    setBusyAction('primary');
    try {
      await makePrimaryProductImage(product.id, activeImage.id);
      setActiveIndex(0);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao definir foto de capa.', 'error');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDelete() {
    if (!product || !activeImage) return;
    const ok = await confirm({
      title: 'Excluir foto?',
      message: `Tem certeza que deseja excluir esta foto de "${product.name}"?`,
      confirmLabel: 'Sim, excluir',
      variant: 'danger',
    });
    if (!ok) return;
    setBusyAction('delete');
    try {
      await removeProductImage(product.id, activeImage.id);
      setActiveIndex((prev) => Math.max(0, prev - 1));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao excluir foto.', 'error');
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Fotos de ${product.name}`}
        className="w-full max-w-[440px] bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
      >
        {/* Cabeçalho */}
        <div className="px-4 py-3 border-b border-stone-200 flex items-center justify-between gap-2 bg-[#FAF5EC]">
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold text-stone-900 truncate">{product.name}</h3>
            <p className="text-[11px] font-semibold text-stone-500">
              {images.length}/{MAX_PRODUCT_IMAGES} fotos salvas
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar fotos"
            className="p-2 rounded-full text-stone-500 hover:bg-stone-200/70 hover:text-stone-900 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          aria-label="Selecionar fotos do produto"
          onChange={(e) => void handleFileChange(e)}
          className="hidden"
        />

        <div className="p-4 space-y-3.5 overflow-y-auto">
          {activeImage ? (
            <>
              {/* Visualizador principal */}
              <div className="relative aspect-square w-full max-h-80 rounded-2xl overflow-hidden bg-stone-100 border border-stone-200 flex items-center justify-center">
                <img
                  src={activeImage.url}
                  alt={`${product.name} - foto ${safeIndex + 1}`}
                  className="w-full h-full object-contain"
                />

                {safeIndex === 0 && (
                  <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-[#4A6128]/90 text-white text-[10px] font-bold flex items-center gap-1 shadow-xs">
                    <Star className="w-3 h-3 fill-current" />
                    <span>Capa</span>
                  </span>
                )}

                {images.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveIndex((prev) => (prev - 1 + images.length) % images.length)
                      }
                      aria-label="Foto anterior"
                      className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveIndex((prev) => (prev + 1) % images.length)}
                      aria-label="Próxima foto"
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>

              {/* Tira de miniaturas (até 3) + botão + Foto */}
              <div className="flex items-center gap-2">
                {images.map((img, idx) => (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    aria-label={`Selecionar foto ${idx + 1}`}
                    className={`relative w-16 h-16 rounded-xl overflow-hidden border-2 transition-all ${
                      idx === safeIndex
                        ? 'border-[#4A6128] ring-2 ring-[#4A6128]/30'
                        : 'border-stone-200 opacity-80 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={img.url}
                      alt={`Miniatura ${idx + 1} de ${product.name}`}
                      className="w-full h-full object-cover"
                    />
                    {idx === 0 && (
                      <span className="absolute bottom-0 inset-x-0 bg-[#4A6128]/85 text-white text-[9px] font-bold text-center py-0.5">
                        Capa
                      </span>
                    )}
                  </button>
                ))}

                {remainingSlots > 0 && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => fileInputRef.current?.click()}
                    className="w-16 h-16 rounded-xl border-2 border-dashed border-stone-300 bg-stone-50 hover:bg-stone-100 hover:border-[#4A6128] text-stone-600 flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold disabled:opacity-50"
                  >
                    {busyAction === 'upload' ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#4A6128]" />
                    ) : (
                      <Plus className="w-4 h-4 text-[#4A6128]" />
                    )}
                    <span>+ Foto</span>
                  </button>
                )}
              </div>

              {/* Ações: Baixar / Enviar WhatsApp / Definir capa / Excluir */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleDownload()}
                  className="h-10 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {busyAction === 'download' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>Baixar foto</span>
                </button>

                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleShare()}
                  className="h-10 rounded-xl bg-[#4A6128] hover:bg-[#3B4E20] text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {busyAction === 'share' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Share2 className="w-3.5 h-3.5" />
                  )}
                  <span>Enviar / WhatsApp</span>
                </button>

                {safeIndex > 0 && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleSetPrimary()}
                    className="h-9 rounded-xl border border-lilac-300 bg-lilac-50 hover:bg-lilac-100 text-lilac-900 text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <Star className="w-3.5 h-3.5" />
                    <span>Usar como capa</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleDelete()}
                  className={`h-9 rounded-xl border border-red-200 bg-red-50/70 hover:bg-red-100 text-red-700 text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50 ${
                    safeIndex === 0 ? 'col-span-2' : ''
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Excluir foto</span>
                </button>
              </div>
            </>
          ) : (
            <div className="py-8 px-4 rounded-2xl border-2 border-dashed border-stone-200 bg-stone-50/70 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-[#4A6128] flex items-center justify-center mx-auto">
                <Camera className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-extrabold text-stone-900">Nenhuma foto cadastrada ainda</p>
                <p className="text-[11px] text-stone-500">
                  Salve até {MAX_PRODUCT_IMAGES} fotos para identificar rápido no orçamento e
                  mandar aos clientes no WhatsApp.
                </p>
              </div>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => fileInputRef.current?.click()}
                className="h-10 px-4 rounded-xl bg-[#4A6128] hover:bg-[#3B4E20] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {busyAction === 'upload' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Camera className="w-4 h-4" />
                )}
                <span>Adicionar foto</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
