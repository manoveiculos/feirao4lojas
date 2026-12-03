import { NextRequest, NextResponse } from 'next/server';
import { getSettings } from '@/lib/db/store';
import { aplicarAjuste, loadEstoqueBruto } from '@/lib/estoque';
import { exigirApi } from '@/lib/painel';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Estoque completo para o admin, incluindo os carros excluídos manualmente. */
export async function GET(req: NextRequest) {
  const a = await exigirApi(req, 'admin');
  if ('erro' in a) return a.erro;
  const ajustes = getSettings().estoqueAjustes ?? {};
  return NextResponse.json({
    itens: loadEstoqueBruto().veiculos.map((v) => ({
      veiculo: aplicarAjuste(v, ajustes[v.urlOriginal]),
      todasFotos: v.fotos,
      excluido: Boolean(ajustes[v.urlOriginal]?.excluido),
      editado: Object.keys(ajustes[v.urlOriginal] ?? {}).some((k) => k !== 'excluido'),
    })),
  });
}
