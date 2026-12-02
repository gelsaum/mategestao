import { describe, expect, test, vi } from 'vitest';
import { fetchBrlToPygRate } from './exchangeRate';

describe('fetchBrlToPygRate', () => {
  test('returns quote from primary provider when available', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ rates: { PYG: 1412.678 } }),
    });

    const quote = await fetchBrlToPygRate(mockFetch as unknown as typeof fetch);

    expect(quote.rate).toBe(1412.68);
    expect(quote.source).toBe('Open ExchangeRate-API');
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  test('falls back to secondary provider if primary fails', async () => {
    const mockFetch = vi
      .fn()
      .mockRejectedValueOnce(new Error('Network down'))
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ brl: { pyg: 1398.4 } }),
      });

    const quote = await fetchBrlToPygRate(mockFetch as unknown as typeof fetch);

    expect(quote.rate).toBe(1398.4);
    expect(quote.source).toBe('Fawaz Currency API');
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  test('throws friendly Portuguese error when all providers fail', async () => {
    const mockFetch = vi.fn().mockResolvedValue({ ok: false });

    await expect(fetchBrlToPygRate(mockFetch as unknown as typeof fetch)).rejects.toThrow(
      /Não foi possível consultar a cotação atual/i
    );
  });
});
