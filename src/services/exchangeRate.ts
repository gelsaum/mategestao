import { isSupabaseConfigured, supabase } from './supabaseClient';

export type ExchangeRateSide = 'buy' | 'sell';

export interface ExchangeRateQuote {
  rate: number;
  source: string;
  fetchedAt: string;
  side?: ExchangeRateSide;
  buyRate?: number;
  sellRate?: number;
  branch?: string;
  lastUpdated?: string;
}

type FetchLike = typeof fetch;

export interface FetchBrlToPygOptions {
  side?: ExchangeRateSide;
  fetchImpl?: FetchLike;
}

interface YrendagueFunctionResponse {
  branch?: string;
  buy?: number;
  sell?: number;
  lastUpdated?: string;
  source?: string;
}

function isValidRate(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 100 && value < 100000;
}

export async function fetchBrlToPygRate(
  optionsOrFetch: FetchLike | FetchBrlToPygOptions = fetch
): Promise<ExchangeRateQuote> {
  const isCustomFetch = typeof optionsOrFetch === 'function';
  const fetchImpl: FetchLike = isCustomFetch
    ? optionsOrFetch
    : (optionsOrFetch.fetchImpl ?? fetch);
  const side: ExchangeRateSide = isCustomFetch ? 'buy' : (optionsOrFetch.side ?? 'buy');

  // 1. Prioridade: Cambios Yrendague (Nueva Esperanza) via Supabase Edge Function
  if (!isCustomFetch && !optionsOrFetch.fetchImpl && isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase.functions.invoke<YrendagueFunctionResponse>(
        'yrendague-rate',
        { body: {} }
      );
      if (!error && data && isValidRate(data.buy) && isValidRate(data.sell)) {
        const chosen = side === 'sell' ? data.sell : data.buy;
        return {
          rate: chosen,
          source: data.source || 'Cambios Yrendague (Nueva Esperanza)',
          fetchedAt: new Date().toISOString(),
          side,
          buyRate: data.buy,
          sellRate: data.sell,
          branch: data.branch || 'Nueva Esperanza',
          lastUpdated: data.lastUpdated,
        };
      }
    } catch {
      // Fallback to public APIs below when Edge Function is unreachable
    }
  }

  // 2. Fallback: APIs públicas internacionais (câmbio comercial)
  const providers: Array<{
    name: string;
    url: string;
    extract: (payload: unknown) => number | undefined;
  }> = [
    {
      name: 'Open ExchangeRate-API',
      url: 'https://open.er-api.com/v6/latest/BRL',
      extract: (payload) => {
        const data = payload as { rates?: { PYG?: number } };
        return data?.rates?.PYG;
      },
    },
    {
      name: 'Fawaz Currency API',
      url: 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/brl.json',
      extract: (payload) => {
        const data = payload as { brl?: { pyg?: number } };
        return data?.brl?.pyg;
      },
    },
    {
      name: 'AwesomeAPI',
      url: 'https://economia.awesomeapi.com.br/json/last/BRL-PYG',
      extract: (payload) => {
        const data = payload as { BRLPYG?: { bid?: string } };
        const parsed = Number(data?.BRLPYG?.bid);
        return Number.isFinite(parsed) ? parsed : undefined;
      },
    },
  ];

  for (const provider of providers) {
    try {
      const response = await fetchImpl(provider.url, {
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) {
        continue;
      }
      const json = (await response.json()) as unknown;
      const rate = provider.extract(json);
      if (isValidRate(rate)) {
        return {
          rate: Number(rate.toFixed(2)),
          source: provider.name,
          fetchedAt: new Date().toISOString(),
          side,
        };
      }
    } catch {
      // Try next exchange rate provider
    }
  }

  throw new Error(
    'Não foi possível consultar a cotação atual do Real agora. Informe a cotação manualmente.'
  );
}
