import { NextRequest, NextResponse } from 'next/server';
import { getSettings } from '@/lib/db/store';
import { aplicarAjuste, loadEstoqueBruto, urlDoAjuste } from '@/lib/estoque';
import { exigirApi } from '@/lib/painel';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Estoque completo para o admin, incluindo os carros excluídos manualmente. */
export async function GET(req: NextRequest) {
  const a = await exigirApi(req, 'admin');
  if ('erro' in a) return a.erro;
  const ajustes = getSettings().estoqueAjustes ?? {};
  return NextResponse.json({
    itens: loadEstoqueBruto().veiculos.map((v) => {
      const ajuste = ajustes[urlDoAjuste(v, ajustes)];
      return {
        veiculo: aplicarAjuste(v, ajuste),
        todasFotos: v.fotos,
        excluido: Boolean(ajuste?.excluido),
        editado: Object.keys(ajuste ?? {}).some((k) => k !== 'excluido'),
      };
    }),
  });
}
