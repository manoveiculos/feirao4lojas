import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { AgendaErro, agendamentoVisivel, comporInicio, editarAgendamento, mudarStatusAgendamento, remarcarAgendamento } from '@/lib/agenda/agenda';
import { getAgendamento } from '@/lib/db/store';
import { escopoDe, exigirApi } from '@/lib/painel';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

const schema = z.object({
  /** confirmado · compareceu ("Veio") · nao_compareceu ("Faltou") · cancelado */
  status: z.enum(['confirmado', 'compareceu', 'nao_compareceu', 'cancelado']).optional(),
  /** Remarcar: novo dia + hora (Brasília). Volta para "agendado" e zera os lembretes. */
  data: z.string().optional(),
  hora: z.string().optional(),
  tipo: z.enum(['loja', 'externa']).optional(),
  endereco: z.string().max(300).nullable().optional(),
  veiculo: z.string().max(120).optional(),
  observacoes: z.string().max(500).optional(),
});

async function acessivel(req: NextRequest, id: string) {
  const a = await exigirApi(req);
  if ('erro' in a) return { erro: a.erro };
  const ag = getAgendamento(id);
  if (!ag || !agendamentoVisivel(ag, escopoDe(a.sessao))) return { erro: NextResponse.json({ erro: 'não encontrado' }, { status: 404 }) };
  return { sessao: a.sessao };
}

/** Confirmar / Veio / Faltou / Cancelar / Remarcar / editar local e observações. */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const r = await acessivel(req, id);
  if ('erro' in r) return r.erro;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ erro: 'dados inválidos' }, { status: 400 });
  const d = parsed.data;
  const por = r.sessao.papel === 'admin' ? 'admin' : (r.sessao.loja ?? '');

  try {
    if (d.tipo !== undefined || d.endereco !== undefined || d.veiculo !== undefined || d.observacoes !== undefined) {
      editarAgendamento(id, { tipo: d.tipo, endereco: d.endereco, veiculo: d.veiculo, observacoes: d.observacoes });
    }
    if (d.data || d.hora) {
      if (!d.data || !d.hora) throw new AgendaErro('Informe a data e a hora.');
      remarcarAgendamento(id, comporInicio(d.data, d.hora));
    }
    if (d.status) mudarStatusAgendamento(id, d.status, por);
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof AgendaErro) return NextResponse.json({ erro: e.message }, { status: e.status });
    throw e;
  }
}

/** "Excluir" cancela a visita (o histórico fica e a visita some da agenda). */
export async function DELETE(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const r = await acessivel(req, id);
  if ('erro' in r) return r.erro;
  try {
    mudarStatusAgendamento(id, 'cancelado', r.sessao.papel === 'admin' ? 'admin' : (r.sessao.loja ?? ''));
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof AgendaErro) return NextResponse.json({ erro: e.message }, { status: e.status });
    throw e;
  }
}
