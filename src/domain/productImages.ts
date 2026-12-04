export const MAX_PRODUCT_IMAGES = 3;
export const MAX_ORIGINAL_IMAGE_BYTES = 15 * 1024 * 1024;
export const MAX_STORED_IMAGE_BYTES = 5 * 1024 * 1024;
export const DEFAULT_MAX_IMAGE_DIMENSION = 1200;
export const DEFAULT_IMAGE_QUALITY = 0.82;

const ALLOWED_IMAGE_EXTENSIONS = /\.(jpe?g|png|webp|heic|heif)$/i;

export interface CompressedImageResult {
  blob: Blob;
  contentType: string;
  extension: string;
}

export interface ShareImageItem {
  url: string;
  productName: string;
  index?: number;
}

/**
 * Generates a sanitized download filename based on product name and image index.
 */
export function buildProductImageFilename(
  productName: string,
  index: number,
  mimeType: string = 'image/jpeg'
): string {
  const slug = productName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  const baseName = slug || 'produto';
  const normalizedMime = mimeType.toLowerCase();
  const ext = normalizedMime.includes('png')
    ? 'png'
    : normalizedMime.includes('webp')
      ? 'webp'
      : 'jpg';

  const safeIndex = Math.max(0, Math.floor(index));
  return `${baseName}-${safeIndex + 1}.${ext}`;
}

/**
 * Computes proportional target dimensions without upscaling smaller images.
 */
export function calculateResizedDimensions(
  width: number,
  height: number,
  maxDimension: number = DEFAULT_MAX_IMAGE_DIMENSION
): { width: number; height: number } {
  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));
  const safeMax = Math.max(1, Math.round(maxDimension));

  if (safeW <= safeMax && safeH <= safeMax) {
    return { width: safeW, height: safeH };
  }

  if (safeW >= safeH) {
    return {
      width: safeMax,
      height: Math.max(1, Math.round((safeH * safeMax) / safeW)),
    };
  }

  return {
    width: Math.max(1, Math.round((safeW * safeMax) / safeH)),
    height: safeMax,
  };
}

/**
 * Validates that the selected file is a supported image within size limits.
 */
export function validateImageFile(file: File): string | null {
  const hasImageMime = Boolean(file.type && file.type.startsWith('image/'));
  const hasImageExtension = ALLOWED_IMAGE_EXTENSIONS.test(file.name);

  if (!hasImageMime && !hasImageExtension) {
    return `O arquivo "${file.name}" não é uma imagem suportada (use JPG, PNG ou WebP).`;
  }

  if (file.size > MAX_ORIGINAL_IMAGE_BYTES) {
    return `A imagem "${file.name}" ultrapassa o limite máximo de 15 MB.`;
  }

  return null;
}

function getFallbackContentInfo(file: File): { contentType: string; extension: string } {
  const mime = file.type.toLowerCase();
  if (mime.includes('png') || /\.png$/i.test(file.name)) {
    return { contentType: 'image/png', extension: 'png' };
  }
  if (mime.includes('webp') || /\.webp$/i.test(file.name)) {
    return { contentType: 'image/webp', extension: 'webp' };
  }
  return { contentType: file.type || 'image/jpeg', extension: 'jpg' };
}

async function decodeImageSource(
  file: File
): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; cleanup: () => void } | null> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        cleanup: () => {
          if (typeof bitmap.close === 'function') {
            bitmap.close();
          }
        },
      };
    } catch {
      // Fallback to HTMLImageElement below
    }
  }

  if (
    typeof Image === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return null;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      const timeoutId = window.setTimeout(() => {
        reject(new Error('Tempo limite ao decodificar imagem.'));
      }, 5000);
      el.onload = () => {
        window.clearTimeout(timeoutId);
        resolve(el);
      };
      el.onerror = () => {
        window.clearTimeout(timeoutId);
        reject(new Error('Falha ao decodificar imagem.'));
      };
      el.src = objectUrl;
    });

    return {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
      cleanup: () => {
        if (typeof URL.revokeObjectURL === 'function') {
          URL.revokeObjectURL(objectUrl);
        }
      },
    };
  } catch {
    if (typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(objectUrl);
    }
    return null;
  }
}

/**
 * Resizes and compresses an image on the client when Canvas 2D is available,
 * safely falling back to the original file in environments without Canvas (e.g. jsdom).
 */
export async function compressImageFile(
  file: File,
  options?: { maxDimension?: number; quality?: number }
): Promise<CompressedImageResult> {
  const validationError = validateImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const maxDimension = options?.maxDimension ?? DEFAULT_MAX_IMAGE_DIMENSION;
  const quality = options?.quality ?? DEFAULT_IMAGE_QUALITY;

  const probeCanvas =
    typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const canUseCanvas = Boolean(
    probeCanvas &&
      typeof probeCanvas.getContext === 'function' &&
      probeCanvas.getContext('2d') &&
      typeof probeCanvas.toBlob === 'function'
  );

  if (canUseCanvas && probeCanvas) {
    const decoded = await decodeImageSource(file);
    if (decoded) {
      try {
        const target = calculateResizedDimensions(decoded.width, decoded.height, maxDimension);
        probeCanvas.width = target.width;
        probeCanvas.height = target.height;
        const ctx = probeCanvas.getContext('2d');

        if (ctx) {
          decoded.draw(ctx, target.width, target.height);
          const compressedBlob = await new Promise<Blob | null>((resolve) => {
            probeCanvas.toBlob((blob) => resolve(blob), 'image/jpeg', quality);
          });

          if (compressedBlob && compressedBlob.size > 0 && compressedBlob.size <= MAX_STORED_IMAGE_BYTES) {
            return {
              blob: compressedBlob,
              contentType: 'image/jpeg',
              extension: 'jpg',
            };
          }
        }
      } finally {
        decoded.cleanup();
      }
    }
  }

  if (file.size > MAX_STORED_IMAGE_BYTES) {
    throw new Error(
      `Não foi possível reduzir "${file.name}" abaixo de 5 MB. Tente outra foto.`
    );
  }

  const fallback = getFallbackContentInfo(file);
  return {
    blob: file,
    contentType: fallback.contentType,
    extension: fallback.extension,
  };
}

/**
 * Converts a Blob or File into a base64 Data URL for offline/demo persistence.
 */
export async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Falha ao ler imagem selecionada.'));
      }
    };
    reader.onerror = () => reject(new Error('Falha ao converter imagem.'));
    reader.readAsDataURL(blob);
  });
}

function decodeDataUrlToBlob(dataUrl: string): Blob {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) {
    throw new Error('Imagem inválida.');
  }
  const header = dataUrl.slice(0, commaIdx);
  const body = dataUrl.slice(commaIdx + 1);
  const mimeMatch = header.match(/data:([^;]+)/i);
  const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';

  if (/;base64/i.test(header)) {
    const binary = atob(body);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mimeType });
  }

  return new Blob([decodeURIComponent(body)], { type: mimeType });
}

/**
 * Loads a remote HTTP/HTTPS image or data URL into a named File instance.
 */
export async function fetchImageAsFile(url: string, filename: string): Promise<File> {
  const blob = url.startsWith('data:')
    ? decodeDataUrlToBlob(url)
    : await (async () => {
        const res = await fetch(url);
        if (!res.ok) {
          throw new Error('Não foi possível baixar a imagem do produto.');
        }
        return res.blob();
      })();

  const mime = blob.type || 'image/jpeg';
  const normalizedName = filename.includes('.')
    ? filename
    : buildProductImageFilename(filename, 0, mime);

  return new File([blob], normalizedName, { type: mime });
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => {
    if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(objectUrl);
    }
  }, 1000);
}

/**
 * Downloads a product image using a descriptive filename derived from the product name.
 */
export async function downloadProductImage(
  url: string,
  productName: string,
  index: number = 0
): Promise<void> {
  const tempName = buildProductImageFilename(productName, index, 'image/jpeg');
  const file = await fetchImageAsFile(url, tempName);
  const finalName = buildProductImageFilename(productName, index, file.type);
  triggerBlobDownload(file, finalName);
}

/**
 * Shares product images via Web Share API (ideal for WhatsApp on mobile),
 * falling back to downloading the image files when native file sharing is unavailable.
 */
export async function shareProductImages(
  items: ShareImageItem[],
  shareTitle: string = 'Ateliê do Mate'
): Promise<'shared' | 'downloaded'> {
  if (items.length === 0) {
    throw new Error('Nenhuma foto selecionada para compartilhar.');
  }

  const files = await Promise.all(
    items.map(async (item, i) => {
      const idx = item.index ?? i;
      const initialName = buildProductImageFilename(item.productName, idx, 'image/jpeg');
      const file = await fetchImageAsFile(item.url, initialName);
      const exactName = buildProductImageFilename(item.productName, idx, file.type);
      return exactName === file.name ? file : new File([file], exactName, { type: file.type });
    })
  );

  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const canShareFiles =
    typeof nav?.share === 'function' &&
    (typeof nav.canShare !== 'function' || nav.canShare({ files }));

  if (canShareFiles && nav) {
    try {
      await nav.share({
        files,
        title: shareTitle,
      });
      return 'shared';
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return 'shared';
      }
      // Fall through to direct download on share errors (e.g., unsupported desktop browser)
    }
  }

  for (const file of files) {
    triggerBlobDownload(file, file.name);
  }
  return 'downloaded';
}
