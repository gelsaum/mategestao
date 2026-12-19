import 'jsr:@supabase/functions-js/edge-runtime.d.ts';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

interface YrendagueCurrency {
  code?: string;
  pair?: string;
  buy?: string | number;
  sell?: string | number;
}

interface YrendagueBranch {
  name?: string;
  currencies?: YrendagueCurrency[];
}

interface YrendaguePayload {
  lastUpdated?: string;
  branches?: YrendagueBranch[];
}

function normalizeLabel(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function parseGuaraniRate(raw: string | number | undefined): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : 0;
  }
  if (!raw) return 0;
  const compact = String(raw).replace(/\s+/g, '').trim();
  if (/^\d{1,3}(\.\d{3})+$/.test(compact)) {
    const parsed = Number(compact.replace(/\./g, ''));
    return Number.isFinite(parsed) ? parsed : 0;
  }
  const normalized = compact.includes(',')
    ? compact.replace(/\./g, '').replace(',', '.')
    : compact;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  try {
    const response = await fetch('https://www.yrendague.com.py/pt', {
      headers: {
        Accept: 'text/html,application/xhtml+xml',
        'User-Agent': 'AtelieDoMate/1.0 (+https://mategestao.netlify.app)',
      },
    });

    if (!response.ok) {
      return new Response(
        JSON.stringify({ error: `Yrendague respondeu HTTP ${response.status}` }),
        {
          status: 502,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        }
      );
    }

    const html = await response.text();
    const match = html.match(/<script[^>]*id="rates-table-data"[^>]*>([\s\S]*?)<\/script>/i);
    if (!match?.[1]) {
      return new Response(
        JSON.stringify({ error: 'Tabela de cotações não encontrada na Yrendague.' }),
        {
          status: 502,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        }
      );
    }

    const parsed = JSON.parse(match[1]) as YrendaguePayload;
    const branches = parsed.branches ?? [];

    const branch =
      branches.find((b) => normalizeLabel(b.name ?? '').includes('nueva esperanza')) ??
      branches[0];

    if (!branch) {
      return new Response(JSON.stringify({ error: 'Filial Nueva Esperanza não encontrada.' }), {
        status: 502,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }

    const brl = (branch.currencies ?? []).find(
      (c) => normalizeLabel(c.code ?? '') === 'brl' || normalizeLabel(c.pair ?? '') === 'real'
    );

    const buy = parseGuaraniRate(brl?.buy);
    const sell = parseGuaraniRate(brl?.sell);

    if (buy <= 100 || sell <= 100) {
      return new Response(
        JSON.stringify({ error: 'Cotação BRL inválida retornada pela Yrendague.' }),
        {
          status: 502,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        }
      );
    }

    const branchName = (branch.name ?? 'Nueva Esperanza').replace(/\s+/g, ' ').trim();

    return new Response(
      JSON.stringify({
        branch: branchName,
        currency: 'BRL',
        buy,
        sell,
        lastUpdated: parsed.lastUpdated ?? '',
        source: `Cambios Yrendague (${branchName})`,
      }),
      {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=300',
        },
      }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro ao consultar Yrendague.';
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }
});
