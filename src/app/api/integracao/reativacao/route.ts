import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { processarReativacao } from '@/lib/reativacao';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const schema = z.object({ id: z.string().max(40), token: z.string().max(40) });

/**
 * POST /api/integracao/reativacao — convite do feirão para um cliente antigo da Manos Veículos.
 * Quem chama é o CRM da Manos, um convite por vez, no ritmo dele. A autorização é o próprio pedido:
 * { id, token } de uma linha da tabela reativacao_feirao com status "enviando" (veja src/lib/reativacao.ts).
 *
 * Respostas: 200 enviado · 409 não enviar este (permanente) · 429 agora não, tente depois · 502 falha no WhatsApp.
 */
export async function POST(req: NextRequest) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, motivo: 'pedido_invalido' }, { status: 400 });

  const r = await processarReativacao(parsed.data);
  if (r.ok) return NextResponse.json(r);
  const status = r.permanente ? 409 : r.motivo === 'falha_envio' ? 502 : r.motivo === 'banco_indisponivel' ? 503 : 429;
  return NextResponse.json(r, { status });
}
