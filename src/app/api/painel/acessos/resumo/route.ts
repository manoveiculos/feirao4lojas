import { NextRequest, NextResponse } from 'next/server';
import { montarResumo } from '@/lib/acessos/agregar';
import { atualizarAcessosDoBanco, bancoAcessosAtivo } from '@/lib/acessos/store';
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
  return NextResponse.json(
    { ...montarResumo(periodo, Date.now(), visibilidadeDeLeads(a.sessao)), banco: bancoAcessosAtivo() },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
