import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  blobToDataUrl,
  buildProductImageFilename,
  calculateResizedDimensions,
  compressImageFile,
  downloadProductImage,
  fetchImageAsFile,
  MAX_ORIGINAL_IMAGE_BYTES,
  MAX_STORED_IMAGE_BYTES,
  shareProductImages,
  validateImageFile,
} from './productImages';

describe('productImages utilities', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  test('buildProductImageFilename creates clean accented-removed filenames', () => {
    expect(buildProductImageFilename('Cuia Térmica Chimarrão #1', 0, 'image/jpeg')).toBe(
      'cuia-termica-chimarrao-1-1.jpg'
    );
    expect(buildProductImageFilename('Bomba Ouro', 2, 'image/png')).toBe('bomba-ouro-3.png');
    expect(buildProductImageFilename('Erva', 1, 'image/webp')).toBe('erva-2.webp');
    expect(buildProductImageFilename('***', 0)).toBe('produto-1.jpg');
  });

  test('calculateResizedDimensions scales proportionally without upscaling', () => {
    expect(calculateResizedDimensions(800, 600, 1200)).toEqual({ width: 800, height: 600 });
    expect(calculateResizedDimensions(2400, 1200, 1200)).toEqual({ width: 1200, height: 600 });
    expect(calculateResizedDimensions(1000, 2000, 1000)).toEqual({ width: 500, height: 1000 });
  });

  test('validateImageFile checks mime/extension and size bounds', () => {
    const validFile = new File([new Uint8Array([1, 2, 3])], 'cuia.jpg', { type: 'image/jpeg' });
    expect(validateImageFile(validFile)).toBeNull();

    const extOnlyFile = new File([new Uint8Array([1, 2, 3])], 'foto.webp', { type: '' });
    expect(validateImageFile(extOnlyFile)).toBeNull();

    const pdfFile = new File([new Uint8Array([1, 2, 3])], 'doc.pdf', { type: 'application/pdf' });
    expect(validateImageFile(pdfFile)).toMatch(/não é uma imagem suportada/i);

    const hugeFile = {
      name: 'gigante.jpg',
      type: 'image/jpeg',
      size: MAX_ORIGINAL_IMAGE_BYTES + 1,
    } as File;
    expect(validateImageFile(hugeFile)).toMatch(/ultrapassa o limite máximo de 15 MB/i);
  });

  test('compressImageFile falls back cleanly without canvas and rejects oversized raw files', async () => {
    const smallFile = new File([new Uint8Array([10, 20, 30])], 'foto.png', {
      type: 'image/png',
    });
    const result = await compressImageFile(smallFile);
    expect(result.contentType).toBe('image/png');
    expect(result.extension).toBe('png');
    expect(result.blob).toBe(smallFile);

    const dataUrl = await blobToDataUrl(smallFile);
    expect(dataUrl.startsWith('data:image/png;base64,')).toBe(true);

    const tooLargeForFallback = {
      name: 'pesada.jpg',
      type: 'image/jpeg',
      size: MAX_STORED_IMAGE_BYTES + 100,
    } as File;
    await expect(compressImageFile(tooLargeForFallback)).rejects.toThrow(/abaixo de 5 MB/i);
  });

  test('downloadProductImage triggers browser download for data URLs', async () => {
    const createObjectURL = vi.fn(() => 'blob:mock-download-url');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL,
      revokeObjectURL,
    });

    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    await downloadProductImage('data:image/jpeg;base64,AQID', 'Cuia Porongo', 0);

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
  });

  test('shareProductImages uses navigator.share when available and handles AbortError or download fallback', async () => {
    const shareMock = vi.fn().mockResolvedValue(undefined);
    const canShareMock = vi.fn(() => true);
    vi.stubGlobal('navigator', {
      ...navigator,
      share: shareMock,
      canShare: canShareMock,
    });

    const statusShared = await shareProductImages(
      [{ url: 'data:image/jpeg;base64,AQID', productName: 'Bomba Inox', index: 0 }],
      'Bomba Inox'
    );
    expect(statusShared).toBe('shared');
    expect(shareMock).toHaveBeenCalledTimes(1);

    // AbortError (user dismissed share sheet) stays 'shared' without downloading
    const abortErr = new Error('Cancelled');
    abortErr.name = 'AbortError';
    shareMock.mockRejectedValueOnce(abortErr);
    const statusAborted = await shareProductImages([
      { url: 'data:image/jpeg;base64,AQID', productName: 'Bomba Inox', index: 0 },
    ]);
    expect(statusAborted).toBe('shared');

    // Fallback when navigator.share is unavailable
    vi.stubGlobal('navigator', { ...navigator, share: undefined, canShare: undefined });
    const createObjectURL = vi.fn(() => 'blob:mock-share-fallback');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL });
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    const statusFallback = await shareProductImages([
      { url: 'data:image/jpeg;base64,AQID', productName: 'Cuia Verde', index: 0 },
    ]);
    expect(statusFallback).toBe('downloaded');
    expect(clickSpy).toHaveBeenCalledTimes(1);

    await expect(shareProductImages([])).rejects.toThrow(/Nenhuma foto selecionada/i);
  });

  test('compressImageFile resizes and compresses via canvas 2D when supported', async () => {
    const closeBitmap = vi.fn();
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({ width: 2400, height: 1200, close: closeBitmap })
    );

    const drawImage = vi.fn();
    const fakeBlob = new Blob([new Uint8Array([9, 8, 7])], { type: 'image/jpeg' });
    const origCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation(((tagName: string) => {
      if (tagName === 'canvas') {
        return {
          width: 0,
          height: 0,
          getContext: vi.fn(() => ({ drawImage })),
          toBlob: vi.fn((cb: (b: Blob | null) => void) => cb(fakeBlob)),
        } as unknown as HTMLCanvasElement;
      }
      return origCreateElement(tagName);
    }) as typeof document.createElement);

    const inputFile = new File([new Uint8Array([1, 2, 3, 4])], 'grande.png', {
      type: 'image/png',
    });
    const compressed = await compressImageFile(inputFile, { maxDimension: 1200, quality: 0.8 });

    expect(compressed.contentType).toBe('image/jpeg');
    expect(compressed.extension).toBe('jpg');
    expect(compressed.blob).toBe(fakeBlob);
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 1200, 600);
    expect(closeBitmap).toHaveBeenCalledTimes(1);
  });

  test('fetchImageAsFile fetches remote URLs and throws on HTTP error', async () => {
    const remoteBlob = new Blob([new Uint8Array([5, 6])], { type: 'image/webp' });
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce({ ok: true, blob: async () => remoteBlob })
        .mockResolvedValueOnce({ ok: false })
    );

    const loaded = await fetchImageAsFile('https://example.com/cuia.webp', 'cuia');
    expect(loaded.name).toBe('cuia-1.webp');
    expect(loaded.type).toBe('image/webp');

    await expect(
      fetchImageAsFile('https://example.com/missing.jpg', 'missing.jpg')
    ).rejects.toThrow(/Não foi possível baixar a imagem/i);
  });
});
