import { NextRequest, NextResponse } from 'next/server';
import { inicioDoPeriodo, montarResumo } from '@/lib/acessos/agregar';
import { atualizarAcessosDoBanco, bancoAcessosAtivo, chegadasDeAnuncioDesde } from '@/lib/acessos/store';
import { numerosDaMeta } from '@/lib/ads/insights';
import { PERIODOS, type Periodo } from '@/lib/acessos/tipos';
import { exigirApi, visibilidadeDeLeads } from '@/lib/painel';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Visão geral dos acessos (somente admin): KPIs, funil, canais, campanhas, carros, público e ao vivo. */
export async function GET(req: NextRequest) {
  const a = await exigirApi(req);
  if ('erro' in a) return a.erro;
  await atualizarAcessosDoBanco();
  const p = req.nextUrl.searchParams.get('periodo') as Periodo;
  const periodo: Periodo = PERIODOS.some(([v]) => v === p) ? p : 'hoje';
  // a Meta informa por dia de calendário: não há número de "últimas 24 horas"
  const periodoMeta = ({ hoje: 'today', '24h': null, '7d': 'last_7d', '30d': 'last_30d' } as const)[periodo];
  const anuncios = {
    meta: periodoMeta ? await numerosDaMeta(periodoMeta) : null,
    chegadas: chegadasDeAnuncioDesde(inicioDoPeriodo(periodo)),
  };
  return NextResponse.json(
    { ...montarResumo(periodo, Date.now(), visibilidadeDeLeads(a.sessao)), anuncios, banco: bancoAcessosAtivo() },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
