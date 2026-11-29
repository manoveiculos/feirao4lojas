import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  AgendaErro,
  avisarLojaDaNovaVisita,
  comporInicio,
  confirmarAoCliente,
  criarAgendamento,
  listarParaPainel,
  obterOuCriarLead,
  telefoneValido,
  type Periodo,
} from '@/lib/agenda/agenda';
import { rotearLead } from '@/lib/agent/roteador';
import { getLead } from '@/lib/db/store';
import { sincronizarPorTelefone } from '@/lib/db/sync';
import { escopoDe, exigirApi, leadAcessivel } from '@/lib/painel';
import { liberadoParaLoja } from '@/lib/stats';
import type { LojaSlug } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const LOJAS = ['nenem-autos', 'rosa-automoveis', 'v3-automoveis', 'manos-veiculos'] as const;
const PERIODOS: Periodo[] = ['hoje', 'amanha', 'semana', 'atrasadas', 'todas'];

/** Visitas do período. A loja só vê as dela; o admin vê todas (e pode filtrar por loja). */
export async function GET(req: NextRequest) {
  const a = await exigirApi(req);
  if ('erro' in a) return a.erro;
  const sp = req.nextUrl.searchParams;
  const periodo = (PERIODOS as string[]).includes(sp.get('periodo') ?? '') ? (sp.get('periodo') as Periodo) : 'hoje';
  const lojaParam = sp.get('loja');
  const loja = a.sessao.papel === 'admin' && (LOJAS as readonly string[]).includes(lojaParam ?? '') ? (lojaParam as LojaSlug) : null;
  return NextResponse.json(listarParaPainel({ escopo: escopoDe(a.sessao), periodo, loja }), { headers: { 'Cache-Control': 'no-store' } });
}

const criarSchema = z
  .object({
    leadId: z.string().uuid().optional(),
    nome: z.string().max(120).optional(),
    telefone: z.string().max(30).optional(),
    lojaSlug: z.enum(LOJAS).optional(),
    data: z.string(),
    hora: z.string(),
    tipo: z.enum(['loja', 'externa']).default('loja'),
    endereco: z.string().max(300).nullable().optional(),
    veiculo: z.string().max(120).optional(),
    observacoes: z.string().max(500).optional(),
    confirmarCliente: z.boolean().default(true),
  })
  .refine((d) => d.leadId || (d.nome && d.telefone), { message: 'Escolha um cliente da lista ou informe nome e telefone.' });

/** Nova visita (painel). Cliente da lista de leads ou novo (nome + telefone → entra no CRM). */
export async function POST(req: NextRequest) {
  const a = await exigirApi(req);
  if ('erro' in a) return a.erro;
  const admin = a.sessao.papel === 'admin';
  const parsed = criarSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ erro: parsed.error.issues[0]?.message ?? 'dados inválidos' }, { status: 400 });
  const d = parsed.data;

  try {
    const inicioEm = comporInicio(d.data, d.hora);
    const lojaDoUsuario = a.sessao.loja;
    if (!admin && !lojaDoUsuario) return NextResponse.json({ erro: 'sem permissão' }, { status: 403 });

    // ── cliente ──
    let lead = d.leadId ? leadAcessivel(a.sessao, d.leadId) : null;
    if (d.leadId && !lead) return NextResponse.json({ erro: 'Cliente não encontrado.' }, { status: 404 });
    if (!lead) {
      const tel = telefoneValido(d.telefone ?? '');
      await sincronizarPorTelefone(tel);
      const loja = lojaDoUsuario ?? d.lojaSlug;
      if (!loja) throw new AgendaErro('Escolha a loja da visita.');
      lead = obterOuCriarLead({ nome: d.nome ?? '', telefone: tel, lojaSlug: loja });
      // o telefone já existe e é de cliente de outra loja (ou ainda em triagem): a loja não pode se apropriar dele
      if (!admin && !leadAcessivel(a.sessao, lead.id)) {
        return NextResponse.json({ erro: 'Este telefone já está em atendimento por outra equipe. Fale com o admin.' }, { status: 409 });
      }
    }

    // ── loja da visita: a do cliente (se já roteado); senão a escolhida ──
    const roteado = Boolean(lead.roteadoEm && lead.lojaSlug);
    const lojaSlug = (roteado ? lead.lojaSlug : (lojaDoUsuario ?? d.lojaSlug ?? lead.lojaSugerida)) as LojaSlug | null;
    if (!lojaSlug) throw new AgendaErro('Escolha a loja da visita.');

    const ag = criarAgendamento({
      leadId: lead.id,
      lojaSlug,
      inicioEm,
      tipo: d.tipo,
      endereco: d.endereco,
      veiculo: d.veiculo,
      observacoes: d.observacoes,
      origem: 'painel',
      criadoPor: admin ? 'admin' : (lojaDoUsuario ?? ''),
    });

    // Admin marcando visita de cliente ainda em triagem: marcar visita é sinal de compra, o lead é liberado para a loja
    // (o aviso do roteador já leva a visita, então não manda um segundo aviso).
    let lojaAvisada = false;
    if (admin && !roteado) {
      await rotearLead(lead.id, { motivoAprovacao: 'visita agendada pelo painel', lojaForcada: lojaSlug }).catch((e) => console.error('[agenda] roteamento', e));
      lojaAvisada = true;
    }
    const atual = getLead(lead.id);
    if (admin && !lojaAvisada && atual && liberadoParaLoja(atual, lojaSlug)) await avisarLojaDaNovaVisita(ag);

    const confirmacao = d.confirmarCliente ? await confirmarAoCliente(ag) : 'nao_enviada';
    return NextResponse.json({ ok: true, id: ag.id, confirmacao });
  } catch (e) {
    if (e instanceof AgendaErro) return NextResponse.json({ erro: e.message }, { status: e.status });
    throw e;
  }
}
