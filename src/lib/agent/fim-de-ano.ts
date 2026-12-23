import { TZDate } from '@date-fns/tz';
import { CAMPAIGN_TIMEZONE, RETORNO_ISO, RETORNO_TEXTO, fasePosFeirao } from '../campaign';
import { FEIRAO_CONFIG } from '../config';
import { addEvento, getLead, getSettings, listLeads, updateLead } from '../db/store';
import { sincronizarLead } from '../db/sync';
import type { Lead } from '../db/types';
import { CONVERSA_RECENTE_MS, INTERVALO_LOTE_MS, enviarTexto, marcarProximoFollowup, silencioDoCliente } from '../whatsapp/outbound';
import { interesseNoEstoque, listarCarros } from './interesse';
import { INTERVALO_MIN_FOLLOWUP_MS, podeReceberFollowup, primeiroNome, reativacaoSemResposta } from './respeito';

/**
 * ═══ Agradecimento de fim de ano ═══
 * No recesso (24/12 a 5/1), o cliente que está sem responder há 24 h recebe UMA mensagem: obrigado, o feirão
 * foi um sucesso, voltamos em 6 de janeiro e boas festas. Depois, silêncio até a volta.
 * Texto fixo (não passa pela IA): data e votos nunca saem errados. Um cliente a cada 6 min, das 8h às 20h.
 */

function votos(agora: Date): string {
  const d = new TZDate(agora, CAMPAIGN_TIMEZONE);
  if (d.getMonth() === 0) return 'Um feliz Ano Novo pra você e sua família! 🎆';
  return d.getDate() <= 25
    ? 'Um Feliz Natal e um próspero Ano Novo pra você e sua família! 🎄'
    : 'Um próspero Ano Novo pra você e sua família! 🎆';
}

export function textoFimDeAno(lead: Lead, agora = new Date()): string {
  const nome = primeiroNome(lead);
  const i = interesseNoEstoque(lead);
  const visto = i.vistos[i.vistos.length - 1];
  // só cita carro que está no estoque agora
  const carros = visto ? listarCarros([visto]) : i.doModelo.length ? listarCarros(i.doModelo) : '';
  const convite = carros
    ? `Se ainda tiver interesse em ${carros}, é só me responder aqui que eu continuo seu atendimento.`
    : 'Se ainda estiver procurando carro, é só me responder aqui que eu continuo seu atendimento.';
  return (
    `${nome ? `Oi, ${nome}!` : 'Oi!'} Aqui é a ${getSettings().nomeAgente || 'Val'}, do ${FEIRAO_CONFIG.nome}. Obrigada pelo contato! Nosso feirão foi um sucesso.\n\n` +
    `A partir do dia ${RETORNO_TEXTO} voltamos com força total. ${convite}\n\n${votos(agora)}`
  );
}

/** Quem deve receber agora (sem contar o ritmo de envio). */
export function deveReceberFimDeAno(lead: Lead, agora = new Date()): boolean {
  const t = agora.getTime();
  return (
    fasePosFeirao(agora) === 'recesso' &&
    !lead.fimDeAnoEm &&
    Boolean(lead.ultimaMensagemEm) &&
    podeReceberFollowup(lead).ok &&
    !reativacaoSemResposta(lead) && // nunca falou conosco: não há contato a agradecer
    !(lead.visita.iso && Date.parse(lead.visita.iso) > t) && // já tem visita marcada
    silencioDoCliente(lead, t) >= CONVERSA_RECENTE_MS &&
    (!lead.ultimoFollowupEm || t - Date.parse(lead.ultimoFollowupEm) >= INTERVALO_MIN_FOLLOWUP_MS)
  );
}

const g = globalThis as unknown as { __feiraoFimDeAnoFalhas?: Map<string, number> };
const falhas = (g.__feiraoFimDeAnoFalhas ??= new Map<string, number>());

/** Chamado a cada minuto pelo tick: no máximo uma mensagem por vez, os leads mais fortes primeiro. */
export async function enviarProximoFimDeAno(agora = new Date()): Promise<boolean> {
  if (fasePosFeirao(agora) !== 'recesso') return false;
  const t = agora.getTime();
  const todos = listLeads();
  if (todos.some((l) => l.fimDeAnoEm && t - Date.parse(l.fimDeAnoEm) < INTERVALO_LOTE_MS)) return false;
  const lead = todos
    .filter((l) => (falhas.get(l.id) ?? 0) <= t && deveReceberFimDeAno(l, agora))
    .sort((a, b) => b.score - a.score)[0];
  if (!lead) return false;
  // o cliente pode ter respondido (ou a loja assumido) em outra instância
  await sincronizarLead(lead.id);
  const fresco = getLead(lead.id);
  if (!fresco || !deveReceberFimDeAno(fresco, agora)) return false;
  const r = await enviarTexto(fresco, textoFimDeAno(fresco, agora), { autor: 'agente' });
  if (!r.ok) {
    falhas.set(lead.id, t + 6 * 3600_000); // número com erro: tenta de novo só daqui a 6 h
    return false;
  }
  updateLead(lead.id, { fimDeAnoEm: agora.toISOString(), ultimoFollowupEm: agora.toISOString(), followupsTotal: (fresco.followupsTotal ?? 0) + 1 });
  addEvento({ tipo: 'followup', leadId: lead.id, lojaSlug: fresco.lojaSlug, meta: { fimDeAno: true } });
  marcarProximoFollowup(getLead(lead.id)!); // cai na fila da volta, em 6 de janeiro
  return true;
}

/** 1ª mensagem ao cliente depois da volta de 6/1 (ele já conversou antes dela). */
export function primeiraDepoisDaVolta(lead: Lead, agora: Date | number = Date.now()): boolean {
  return fasePosFeirao(agora) === 'retorno' && Boolean(lead.ultimaMensagemEm) && Date.parse(lead.ultimaMensagemEm!) < Date.parse(RETORNO_ISO);
}
