export interface ExchangeRateQuote {
  rate: number;
  source: string;
  fetchedAt: string;
}

type FetchLike = typeof fetch;

function isValidRate(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 100 && value < 100000;
}

export async function fetchBrlToPygRate(fetchImpl: FetchLike = fetch): Promise<ExchangeRateQuote> {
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
