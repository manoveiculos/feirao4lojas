import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSettings, saveSettings } from '@/lib/db/store';
import { loadEstoqueBruto, urlDoAjuste } from '@/lib/estoque';
import { exigirApi } from '@/lib/painel';

export const runtime = 'nodejs';

const texto = z.string().trim().min(1).max(160);
const schema = z
  .object({
    excluido: z.boolean(),
    titulo: texto,
    preco: z.number().int().positive().max(5_000_000).nullable(),
    km: z.number().int().min(0).max(2_000_000).nullable(),
    anoTexto: texto,
    cambio: texto,
    combustivel: texto,
    cor: texto,
    categoria: texto,
    descricao: z.string().max(4000),
    fotoCapa: z.string().max(500),
    fotosOcultas: z.array(z.string().max(500)).max(100),
    /** Descarta as edições e volta ao que está no site da loja. */
    restaurarOriginal: z.boolean(),
  })
  .partial()
  .strict();

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const a = await exigirApi(req, 'admin');
  if ('erro' in a) return a.erro;
  // o parâmetro é o código do carro (NA-001), único e fixo entre sincronizações
  const { id: codigo } = await params;
  const veiculo = loadEstoqueBruto().veiculos.find((v) => v.codigo === codigo);
  if (!veiculo) {
    return NextResponse.json({ erro: 'veículo não encontrado' }, { status: 404 });
  }
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ erro: 'dados inválidos' }, { status: 400 });

  const { restaurarOriginal, ...patch } = parsed.data;
  const ajustes = { ...getSettings().estoqueAjustes };
  const chave = urlDoAjuste(veiculo, ajustes);
  const atual = restaurarOriginal ? { excluido: ajustes[chave]?.excluido } : ajustes[chave];
  const novo = { ...atual, ...patch };
  if (!novo.excluido) delete novo.excluido;
  if (Object.values(novo).some((v) => v !== undefined)) ajustes[chave] = novo;
  else delete ajustes[chave];
  saveSettings({ estoqueAjustes: ajustes });
  return NextResponse.json({ ok: true });
}
