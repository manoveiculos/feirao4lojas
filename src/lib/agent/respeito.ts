import { getLead, updateLead } from '../db/store';
import type { Lead } from '../db/types';

/**
 * Respeito ao cliente: o que ele recusou, quando pediu espaço e quem pode receber follow-up.
 * Regras determinísticas (não dependem do modelo lembrar) — o agente também tem as tools
 * descartar_veiculo e nao_perturbar, e esta camada pega o que escapar.
 */

/** Intervalo mínimo entre dois follow-ups do mesmo lead. */
export const INTERVALO_MIN_FOLLOWUP_MS = 20 * 3600_000;

/** Cliente antigo da Manos convidado pelo CRM (canal "reativacao"). */
export function ehReativacao(lead: Pick<Lead, 'origem'>): boolean {
  return lead.origem?.canal === 'reativacao';
}

/**
 * Reativação que o cliente ainda não respondeu. Este número é novo para ele: um único lembrete,
 * 24 h depois do convite. Quando ele responde, vira uma conversa normal.
 */
export function reativacaoSemResposta(lead: Pick<Lead, 'origem' | 'ultimaMensagemLeadEm'>): boolean {
  return ehReativacao(lead) && !lead.ultimaMensagemLeadEm;
}
export const REATIVACAO_LEMBRETE_HORAS = 24;
export const REATIVACAO_MAX_LEMBRETES = 1;

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

const RE_DESCARTE =
  /\bnao (quero|gostei|me interessa)\b.{0,25}\b(essa|esse|ela|ele|este|esta|aquela|aquele|o carro|a kicks)\b|\bja (te )?(disse|falei) que nao\b|\bnao (me )?interessa\b|\bpode (tirar|esquecer|descartar)\b/;
const RE_ESPACO =
  /\bja (te )?(disse|falei)\b(?! (com|pra|para|pro|ao|a minha|a meu)\b)|\bso me (chame|chama|avise|avisa|procure)\b|\b(para|pare|chega) de (insistir|me (mandar|chamar|perturbar))\b|\bnao (me )?(chame|chama|procure|mande|perturbe|insista)\b|\bnao precisa (me )?(chamar|insistir|mandar)\b|\bsem insistir\b/;

export interface Recusa {
  descartarUltimoCarro: boolean;
  naoPerturbar: boolean;
}

/** Lê a fala do cliente e diz se ele recusou um carro e/ou pediu para não ser incomodado. */
export function detectarRecusa(texto: string): Recusa {
  const t = norm(texto);
  return { descartarUltimoCarro: RE_DESCARTE.test(t), naoPerturbar: RE_ESPACO.test(t) };
}

export function descartarVeiculo(leadId: string, codigo: string): boolean {
  const lead = getLead(leadId);
  if (!lead) return false;
  const c = codigo.trim().toUpperCase();
  const desc = new Set((lead.veiculosDescartados ?? []).map((x) => x.toUpperCase()));
  desc.add(c);
  updateLead(leadId, {
    veiculosDescartados: [...desc].slice(-20),
    ...(lead.veiculoEscolhido?.toUpperCase() === c ? { veiculoEscolhido: null } : {}),
    perfil: { ...lead.perfil, veiculosInteresse: lead.perfil.veiculosInteresse.filter((x) => x.toUpperCase() !== c) },
  });
  return true;
}

export function marcarNaoPerturbar(leadId: string, motivo: string): void {
  updateLead(leadId, { naoPerturbar: { em: new Date().toISOString(), motivo: motivo.slice(0, 200) }, proximoFollowupEm: null });
}

/** Aplica a recusa detectada numa fala do cliente (chamado quando a mensagem chega). */
export function aplicarRecusa(leadId: string, texto: string): Recusa {
  const r = detectarRecusa(texto);
  const lead = getLead(leadId);
  if (!lead) return r;
  if (r.descartarUltimoCarro) {
    const ultimo = lead.perfil.veiculosInteresse[lead.perfil.veiculosInteresse.length - 1];
    if (ultimo) descartarVeiculo(leadId, ultimo);
  }
  if (r.naoPerturbar) marcarNaoPerturbar(leadId, texto);
  return r;
}

/**
 * Este lead pode receber um follow-up automático?
 * O follow-up é persistente: só para quando a loja está atendendo ou o cliente não quer contato.
 * (Regra documentada em .claude/skills/sdr-principal.)
 */
export function podeReceberFollowup(lead: Lead): { ok: boolean; motivo?: string } {
  if (lead.teste || !lead.agenteAtivo) return { ok: false, motivo: 'agente inativo' };

  // não quer contato
  if (lead.status === 'optout') return { ok: false, motivo: 'opt-out' };
  if (lead.naoPerturbar) return { ok: false, motivo: 'pediu para não ser incomodado' };
  if (lead.status === 'perdido' || lead.arquivadoEm) return { ok: false, motivo: 'marcado sem interesse pela equipe' };
  if (reativacaoSemResposta(lead) && lead.followupsEnviados >= REATIVACAO_MAX_LEMBRETES) {
    return { ok: false, motivo: 'reativação sem resposta: só 1 lembrete' };
  }

  // a loja está atendendo
  if (lead.humano) return { ok: false, motivo: 'atendimento humano' };
  if (lead.roteadoEm && lead.lojaNotificadaEm) return { ok: false, motivo: 'já está com um consultor da loja' };
  if (lead.status === 'visitou' || lead.status === 'comprou') return { ok: false, motivo: `status ${lead.status}` };

  return { ok: true };
}

/** Primeiro nome para tratar o cliente; "Clodoaldo (Clo)" → "Clo". Só se o nome foi confirmado. */
export function primeiroNome(lead: Lead): string {
  if (!lead.nome || !lead.perfil.nomeConfirmado) return '';
  const apelido = lead.nome.match(/\(([^)]{2,20})\)/)?.[1]?.trim();
  if (apelido) return apelido.split(/\s+/)[0];
  return lead.nome.replace(/\(.*?\)/g, '').trim().split(/\s+/)[0] ?? '';
}
