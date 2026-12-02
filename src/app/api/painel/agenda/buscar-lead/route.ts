import { nomeVeiculo } from '@/lib/estoque';
import { NextRequest, NextResponse } from 'next/server';
import { normalizeSearch } from '@/lib/filters';
import { escopoDe, exigirApi } from '@/lib/painel';
import { leadsVisiveis } from '@/lib/stats';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Autocomplete de cliente para a nova visita: a loja só encontra os leads dela; o admin, todos. */
export async function GET(req: NextRequest) {
  const a = await exigirApi(req);
  if ('erro' in a) return a.erro;
  const q = normalizeSearch(req.nextUrl.searchParams.get('q') || '');
  const dig = q.replace(/\D/g, '');
  if (q.length < 2) return NextResponse.json({ leads: [] });

  const leads = leadsVisiveis(escopoDe(a.sessao))
    .filter((l) => l.status !== 'optout' && (normalizeSearch(l.nome).includes(q) || (dig.length >= 3 && l.telefone.includes(dig))))
    .sort((x, y) => Date.parse(y.ultimaMensagemEm ?? y.criadoEm) - Date.parse(x.ultimaMensagemEm ?? x.criadoEm))
    .slice(0, 8);

  return NextResponse.json(
    {
      leads: leads.map((l) => ({
        id: l.id,
        nome: l.nome,
        telefone: l.telefone,
        lojaSlug: l.lojaSlug,
        lojaSugerida: l.lojaSugerida ?? null,
        roteado: Boolean(l.roteadoEm),
        carro: l.perfil.marca_modelo || l.perfil.veiculosInteresse.slice(-1).map(nomeVeiculo)[0] || l.perfil.categoria || '',
      })),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
