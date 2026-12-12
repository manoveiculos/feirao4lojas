import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { marcarProximoFollowup } from '@/lib/whatsapp/outbound';
import { avisarLojaQueSaiu, rotearLead } from '@/lib/agent/roteador';
import { addEvento, excluirLeadDefinitivo, getLead, getMensagens, updateLead } from '@/lib/db/store';
import { nomeVeiculo } from '@/lib/estoque';
import { exigirApi, leadAcessivel } from '@/lib/painel';
import { sincronizarLead } from '@/lib/db/sync';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: Ctx) {
  const a = await exigirApi(req);
  if ('erro' in a) return a.erro;
  const { id } = await params;
  await sincronizarLead(id); // versão mais recente, mesmo se outra instância mexeu
  const lead = leadAcessivel(a.sessao, id);
  if (!lead) return NextResponse.json({ erro: 'não encontrado' }, { status: 404 });

  if (req.nextUrl.searchParams.get('ler') === '1' && lead.naoLidas > 0) updateLead(id, { naoLidas: 0 });

  return NextResponse.json(
    { lead: { ...lead, naoLidas: req.nextUrl.searchParams.get('ler') === '1' ? 0 : lead.naoLidas }, mensagens: getMensagens(id), interesse: lead.perfil.veiculosInteresse.map(nomeVeiculo) },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

const patchSchema = z.object({
  status: z.enum(['novo', 'em_atendimento', 'qualificado', 'visita_agendada', 'visitou', 'comprou', 'perdido', 'optout']).optional(),
  notas: z.string().max(4000).optional(),
  nome: z.string().max(120).optional(),
  humano: z.boolean().optional(),
  agenteAtivo: z.boolean().optional(),
  arquivado: z.boolean().optional(),
  lojaSlug: z.enum(['nenem-autos', 'rosa-automoveis', 'v3-automoveis', 'manos-veiculos']).nullable().optional(),
  /** admin: confirma ou descarta o anúncio provável (lead que o WhatsApp mandou sem os dados do anúncio) */
  anuncio: z.object({ acao: z.enum(['confirmar', 'descartar']), adId: z.string().regex(/^\d{5,30}$/), titulo: z.string().max(200).optional() }).optional(),
});

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const a = await exigirApi(req);
  if ('erro' in a) return a.erro;
  const { id } = await params;
  await sincronizarLead(id); // versão mais recente, mesmo se outra instância mexeu
  const lead = leadAcessivel(a.sessao, id);
  if (!lead) return NextResponse.json({ erro: 'não encontrado' }, { status: 404 });

  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ erro: 'dados inválidos' }, { status: 400 });
  const d = parsed.data;

  // só o admin redistribui entre lojas
  if (d.lojaSlug !== undefined && a.sessao.papel !== 'admin') {
    return NextResponse.json({ erro: 'apenas o admin pode trocar a loja' }, { status: 403 });
  }

  if (d.anuncio && a.sessao.papel !== 'admin') {
    return NextResponse.json({ erro: 'apenas o admin pode ligar o lead a um anúncio' }, { status: 403 });
  }

  const { lojaSlug: novaLoja, arquivado, anuncio, ...resto } = d;
  const patch: Record<string, unknown> = { ...resto };
  if (anuncio?.acao === 'confirmar') {
    if (lead.origem.ad_id) return NextResponse.json({ erro: 'este lead já está ligado a um anúncio' }, { status: 409 });
    patch.origem = { ...lead.origem, canal: 'anuncio_ctwa', ad_id: anuncio.adId, ad_headline: anuncio.titulo ?? '', atribuicao: 'manual' };
  } else if (anuncio?.acao === 'descartar') {
    // "Não é": desfaz a ligação pelo horário e não volta a sugerir esse anúncio para o lead
    const desfaz = lead.origem.atribuicao === 'horario' && lead.origem.ad_id === anuncio.adId;
    patch.origem = {
      ...lead.origem,
      ...(desfaz ? { canal: 'whatsapp_direto', ad_id: '', ad_headline: '', atribuicao: undefined } : {}),
      ad_descartados: [...new Set([...(lead.origem.ad_descartados ?? []), anuncio.adId])],
    };
  }
  if (arquivado !== undefined) {
    patch.arquivadoEm = arquivado ? new Date().toISOString() : null;
    if (arquivado) patch.proximoFollowupEm = null;
  }
  if (d.humano === false) patch.humanoMotivo = '';
  if (d.humano === true) patch.proximoFollowupEm = null;
  if (d.status === 'optout') {
    patch.optoutEm = new Date().toISOString();
    patch.proximoFollowupEm = null;
  }
  if (d.status && ['comprou', 'perdido'].includes(d.status)) patch.proximoFollowupEm = null;

  let novo = updateLead(id, patch)!;

  // Admin atribui/troca a loja: passa pelo Agente Roteador (libera no painel e avisa a loja nova).
  // null devolve o lead para a triagem.
  if (novaLoja !== undefined && novaLoja !== lead.lojaSlug) {
    if (novaLoja === null) {
      await avisarLojaQueSaiu({ ...lead });
      novo = updateLead(id, { lojaSlug: null, roteadoEm: null, roteamentoMotivo: '', lojaNotificadaEm: null })!;
    } else {
      await rotearLead(id, { motivoAprovacao: 'atribuição manual do admin', lojaForcada: novaLoja });
      novo = getLead(id)!;
    }
  }
  if (d.status && d.status !== lead.status) {
    addEvento({ tipo: 'lead_status', leadId: id, lojaSlug: novo.lojaSlug, meta: { de: lead.status, para: d.status, por: a.sessao.papel === 'admin' ? 'admin' : (a.sessao.loja ?? '') } });
  }
  if (d.humano === false || arquivado === false) marcarProximoFollowup(getLead(id) ?? novo);
  return NextResponse.json({ ok: true, lead: novo });
}

/** Exclusão definitiva a pedido do cliente (LGPD). Somente o admin. */
export async function DELETE(req: NextRequest, { params }: Ctx) {
  const a = await exigirApi(req, 'admin');
  if ('erro' in a) return a.erro;
  const { id } = await params;
  try {
    const ok = await excluirLeadDefinitivo(id);
    return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ erro: 'não encontrado' }, { status: 404 });
  } catch (e) {
    return NextResponse.json({ erro: `Excluído do painel, mas falhou no banco: ${e instanceof Error ? e.message : e}` }, { status: 502 });
  }
}
