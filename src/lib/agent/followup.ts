import { TZDate } from '@date-fns/tz';
import { CAMPAIGN_TIMEZONE } from '../campaign';
import { executarLembretesAgenda } from '../agenda/agenda';
import { addEvento, getLead, getSettings, listLeads, updateLead } from '../db/store';
import { sincronizarLead } from '../db/sync';
import type { Lead } from '../db/types';
import { enviarTexto, marcarProximoFollowup } from '../whatsapp/outbound';
import { gerarFollowupIA } from './engine';
import { interesseNoEstoque, listarCarros } from './interesse';
import { podeReceberFollowup, primeiroNome } from './respeito';
import { FEIRAO_CONFIG } from '../config';
import { getCampaignState, resolveEffectiveDate } from '../campaign';

/** Só envia ativamente entre 8h e 20h (horário de Brasília). */
export function dentroDoHorarioComercial(agora = new Date()): boolean {
  const h = new TZDate(agora, CAMPAIGN_TIMEZONE).getHours();
  return h >= 8 && h < 20;
}

/**
 * Como retomar o assunto do carro: `convite` (1ª mensagem) e `ver` (carro para "reservar um horário pra ver…").
 * Foto e horário só para carro que está no estoque agora; nunca um que ele recusou.
 */
function retomada(lead: Lead): { convite: string; ver: string } {
  const i = interesseNoEstoque(lead);
  const visto = i.vistos[i.vistos.length - 1];
  if (visto) {
    const nome = `o ${listarCarros([visto])}`;
    return { convite: `Ainda quer ver ${nome}? ${visto.fotos.length ? 'Te mando mais fotos 😉' : 'Te passo os detalhes 😉'}`, ver: nome };
  }
  if (i.doModelo.length) {
    const nome = listarCarros(i.doModelo);
    return { convite: `Temos ${nome} aqui no feirão. ${i.doModelo.some((v) => v.fotos.length) ? 'Quer ver fotos' : 'Quer saber mais'}? 😉`, ver: i.doModelo.length === 1 ? `o ${nome}` : nome };
  }
  if (i.procura) {
    return { convite: `Ainda está procurando ${i.procura.length <= 60 ? i.procura : 'carro'}? Posso te mostrar opções parecidas 🙂`, ver: '' };
  }
  if (i.daCategoria.length) {
    const cat = i.daCategoria[0].categoria;
    const nome = `um ${cat === 'SUV' ? cat : cat.toLowerCase()}`.replace(/^um (picape|moto)$/, 'uma $1');
    return { convite: `Ainda está procurando ${nome}? Temos opções aqui no feirão. Quer ver fotos? 😉`, ver: nome };
  }
  return { convite: 'Ficou alguma dúvida? Posso te ajudar por aqui 🙂', ver: '' };
}

/**
 * Texto de reserva do follow-up (usado só se a IA não puder escrever). Curto, sem inventar,
 * nunca cita carro recusado, só oferece carro que está no estoque e não presume financiamento.
 */
export function textoFollowup(lead: Lead, etapa: number): string {
  const nome = primeiroNome(lead);
  const oi = nome ? `Oi, ${nome}!` : 'Oi!';
  const carro = retomada(lead);
  const st = getCampaignState(resolveEffectiveDate(null, 0).nowBrt);
  const evento =
    st.mode === 'encerrado'
      ? ''
      : st.mode === 'pre_lancamento'
        ? `O ${FEIRAO_CONFIG.nome} abre dia 14/12.`
        : st.isLastCall
          ? `O ${FEIRAO_CONFIG.nome} vai só até 23/12.`
          : `O ${FEIRAO_CONFIG.nome} está rolando agora.`;
  const beneficio =
    lead.perfil.formaPagamento === 'financiamento' ? 'a 1ª parcela fica só depois do Carnaval' : 'avaliamos seu usado na hora';

  if (etapa === 0) return `${oi} ${carro.convite}`;
  if (etapa === 1) return (carro.ver ? `${oi} ${evento} E ${beneficio}. Quer reservar um horário pra ver ${carro.ver}?` : `${oi} ${evento} E ${beneficio}. Quer que eu reserve um horário pra você?`).replace(/\s{2,}/g, ' ');
  // da 3ª em diante: alterna o assunto para não repetir a mesma frase
  return etapa % 2 === 0
    ? `${oi} Ainda está procurando carro? Posso separar opções novas pra você 🙂`
    : `${oi} Quer que a gente avalie seu usado? É só me dizer o modelo e o ano 🙂`;
}

/**
 * Executado a cada minuto: follow-ups pendentes e lembretes de visita.
 * Idempotente: cada lead só avança quando a mensagem sai de fato.
 */
export async function executarTick(agora = new Date()): Promise<{ followups: number; lembretes: number }> {
  const s = getSettings();
  let followups = 0;
  let lembretes = 0;
  if (!s.agenteLigado || !dentroDoHorarioComercial(agora)) return { followups, lembretes };

  for (const lead of listLeads()) {
    if (lead.teste || lead.humano || lead.arquivadoEm || lead.status === 'optout' || !lead.agenteAtivo) continue;

    // ── Rede de segurança: lead elegível, parado há mais de 1 h e sem agendamento volta para a fila ──
    if (
      s.followupsAtivos &&
      !lead.proximoFollowupEm &&
      lead.ultimaMensagemEm &&
      agora.getTime() - Date.parse(lead.ultimaMensagemEm) > 3600_000 &&
      podeReceberFollowup(lead).ok
    ) {
      marcarProximoFollowup(lead);
      continue;
    }

    // ── Follow-up ──
    if (s.followupsAtivos && lead.proximoFollowupEm && Date.parse(lead.proximoFollowupEm) <= agora.getTime()) {
      // o cliente pode ter respondido (ou um humano assumido) em outra instância
      await sincronizarLead(lead.id);
      const fresco = getLead(lead.id);
      if (!fresco || fresco.humano || fresco.arquivadoEm || fresco.status === 'optout' || !fresco.proximoFollowupEm || Date.parse(fresco.proximoFollowupEm) > agora.getTime() || fresco.followupsEnviados !== lead.followupsEnviados) continue;
      // só para se a loja está atendendo ou o cliente não quer contato
      const pode = podeReceberFollowup(fresco);
      if (!pode.ok) {
        updateLead(lead.id, { proximoFollowupEm: null });
        continue;
      }
      const etapa = lead.followupsEnviados;
      // a Val escreve lendo a conversa; sem IA disponível, usa o texto de reserva
      const ia = await gerarFollowupIA(fresco, etapa);
      const r = await enviarTexto(lead, ia ?? textoFollowup(fresco, etapa), { autor: 'agente' });
      if (r.ok) {
        updateLead(lead.id, { followupsEnviados: etapa + 1, ultimoFollowupEm: agora.toISOString(), followupsTotal: (lead.followupsTotal ?? 0) + 1 });
        addEvento({ tipo: 'followup', leadId: lead.id, lojaSlug: lead.lojaSlug, meta: { etapa } });
        marcarProximoFollowup(getLead(lead.id)!);
        followups++;
      } else {
        // evita martelar um número com erro: tenta de novo em 1h
        updateLead(lead.id, { proximoFollowupEm: new Date(agora.getTime() + 3600_000).toISOString() });
      }
    }

  }

  // Lembretes de visita (24h antes, manhã do dia, 2h antes): vêm da agenda (src/lib/agenda/agenda.ts)
  lembretes += await executarLembretesAgenda(agora).catch((e) => {
    console.error('[tick] lembretes da agenda', e);
    return 0;
  });
  return { followups, lembretes };
}
