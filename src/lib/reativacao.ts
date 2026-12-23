import { fasePosFeirao } from './campaign';
import { obterOuCriarLead } from './agent/inbound';
import { dentroDoHorarioComercial } from './agent/followup';
import { addEvento, findLeadByTelefone, getLead, getSettings, listEventos, normalizarTelefone, updateLead } from './db/store';
import { sincronizarPorTelefone } from './db/sync';
import { origemVazia, perfilVazio } from './db/types';
import { enviarTexto, marcarProximoFollowup } from './whatsapp/outbound';

/**
 * ═══ Reativação de clientes antigos da Manos Veículos ═══
 *
 * O CRM da Manos escolhe quem convidar, escreve a mensagem e controla o ritmo (poucos por hora).
 * Cada convite vira uma linha na tabela `reativacao_feirao` (mesmo banco) com um token aleatório;
 * o CRM chama POST /api/integracao/reativacao com { id, token } e o feirão:
 *   1. confere a linha no banco (só quem pode gravar no banco cria um pedido válido);
 *   2. cria o lead com canal "reativacao" (fica sempre com a Manos; sem resposta, 1 lembrete só);
 *   3. manda UMA mensagem de texto, sem foto, pelo número do feirão.
 *
 * Travas próprias do feirão (além do ritmo do CRM): só das 8h às 20h, agente ligado, no máximo
 * LIMITE_POR_HORA convites por hora e LIMITE_POR_DIA por dia.
 */

export const LIMITE_POR_HORA = 6;
export const LIMITE_POR_DIA = 60;
const TAMANHO_MAX_MENSAGEM = 900;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface PedidoReativacao {
  id: string;
  status: string;
  telefone: string;
  nome: string | null;
  nome_confirmado: boolean | null;
  carro: string | null;
  lead_uid: string;
  mensagem: string;
}

export type ResultadoReativacao =
  | { ok: true; leadId: string }
  | { ok: false; motivo: 'pedido_invalido' | 'optout' | 'ja_conversa_no_feirao' | 'ja_enviado'; detalhe?: string; permanente: true }
  | { ok: false; motivo: 'fora_do_horario' | 'agente_desligado' | 'limite_hora' | 'limite_dia' | 'banco_indisponivel' | 'falha_envio'; detalhe?: string; permanente: false };

/** Lê o pedido no banco. Só devolve se id, token e status batem. */
export async function lerPedidoNoBanco(id: string, token: string): Promise<PedidoReativacao | null> {
  const base = (process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').replace(/\/$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!base || !key) throw new Error('banco não configurado');
  const q = `id=eq.${id}&token=eq.${token}&select=id,status,telefone,nome,nome_confirmado,carro,lead_uid,mensagem&limit=1`;
  const r = await fetch(`${base}/rest/v1/reativacao_feirao?${q}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(10_000),
  });
  if (!r.ok) throw new Error(`banco respondeu ${r.status}`);
  const linhas = (await r.json()) as PedidoReativacao[];
  return linhas[0] ?? null;
}

function enviadosDesde(ms: number, agora: number): number {
  return listEventos().filter((e) => e.tipo === 'reativacao_enviada' && agora - Date.parse(e.ts) < ms).length;
}

export async function processarReativacao(
  entrada: { id: string; token: string },
  opts: { agora?: Date; lerPedido?: typeof lerPedidoNoBanco; sincronizar?: boolean } = {}
): Promise<ResultadoReativacao> {
  const agora = opts.agora ?? new Date();
  const lerPedido = opts.lerPedido ?? lerPedidoNoBanco;
  if (!UUID.test(entrada.id) || !UUID.test(entrada.token)) return { ok: false, motivo: 'pedido_invalido', detalhe: 'id ou token fora do formato', permanente: true };

  // travas do próprio feirão
  if (!getSettings().agenteLigado) return { ok: false, motivo: 'agente_desligado', permanente: false };
  // os convites da fila chamam para o Acelera V3: depois de 23/12 ficam parados (o CRM trata como "tente depois")
  if (fasePosFeirao(agora)) return { ok: false, motivo: 'fora_do_horario', detalhe: 'feirão encerrado: convites pausados', permanente: false };
  if (!dentroDoHorarioComercial(agora)) return { ok: false, motivo: 'fora_do_horario', permanente: false };
  if (enviadosDesde(3600_000, agora.getTime()) >= LIMITE_POR_HORA) return { ok: false, motivo: 'limite_hora', permanente: false };
  if (enviadosDesde(24 * 3600_000, agora.getTime()) >= LIMITE_POR_DIA) return { ok: false, motivo: 'limite_dia', permanente: false };

  let p: PedidoReativacao | null;
  try {
    p = await lerPedido(entrada.id, entrada.token);
  } catch (e) {
    return { ok: false, motivo: 'banco_indisponivel', detalhe: e instanceof Error ? e.message : String(e), permanente: false };
  }
  if (!p) return { ok: false, motivo: 'pedido_invalido', detalhe: 'pedido não encontrado', permanente: true };
  if (p.status !== 'enviando') return { ok: false, motivo: 'ja_enviado', detalhe: `status ${p.status}`, permanente: true };
  const texto = (p.mensagem || '').trim();
  const telefone = normalizarTelefone(p.telefone || '');
  if (!texto || texto.length > TAMANHO_MAX_MENSAGEM || telefone.length < 12) {
    return { ok: false, motivo: 'pedido_invalido', detalhe: 'telefone ou mensagem inválidos', permanente: true };
  }

  // outra instância do servidor pode já conhecer este telefone
  if (opts.sincronizar !== false) await sincronizarPorTelefone(telefone);
  const existente = findLeadByTelefone(telefone);
  if (existente?.status === 'optout') return { ok: false, motivo: 'optout', permanente: true };
  if (existente?.ultimaMensagemEm) return { ok: false, motivo: 'ja_conversa_no_feirao', detalhe: existente.id, permanente: true };

  const carro = (p.carro || '').trim();
  const nome = (p.nome || '').trim();
  const reativacao = { filaId: p.id, crmLeadUid: p.lead_uid, carro, enviadaEm: null as string | null };
  const { lead } = obterOuCriarLead(telefone, {
    nome,
    origem: { ...origemVazia(), canal: 'reativacao', utm_source: 'manos-crm', utm_medium: 'reativacao' },
    lojaSugerida: 'manos-veiculos',
    perfil: { ...perfilVazio(), marca_modelo: carro || null, nomeConfirmado: Boolean(nome && p.nome_confirmado) },
    reativacao,
  });
  // lead criado antes sem conversa (ex.: tentativa anterior que falhou): vira reativação também
  if (lead.origem.canal !== 'reativacao' || !lead.reativacao) {
    updateLead(lead.id, {
      origem: { ...lead.origem, canal: 'reativacao', utm_source: lead.origem.utm_source || 'manos-crm', utm_medium: lead.origem.utm_medium || 'reativacao' },
      lojaSugerida: 'manos-veiculos',
      reativacao,
      ...(nome && !lead.nome ? { nome } : {}),
    });
  }

  const r = await enviarTexto(getLead(lead.id)!, texto, { autor: 'agente' });
  if (!r.ok) return { ok: false, motivo: 'falha_envio', detalhe: r.erro, permanente: false };

  const enviadaEm = agora.toISOString();
  updateLead(lead.id, { status: 'em_atendimento', reativacao: { ...reativacao, enviadaEm } });
  addEvento({ tipo: 'reativacao_enviada', leadId: lead.id, lojaSlug: null, meta: { fila: p.id, crm: p.lead_uid } });
  marcarProximoFollowup(getLead(lead.id)!);
  return { ok: true, leadId: lead.id };
}
