import type { Lead } from '../db/types';

/** Conversas que a Meta diz ter começado por um anúncio numa hora (horário da conta de anúncios). */
export interface ConversasNaHora {
  adId: string;
  /** início da hora, em ms (UTC) */
  inicio: number;
  conversas: number;
}

export interface LigacaoProvavel {
  leadId: string;
  adId: string;
}

const MIN = 60_000;
/** Folga nas bordas da hora: o relógio da Meta e o do WhatsApp não batem ao segundo. */
const FOLGA = 10 * MIN;

/** Lead que chegou pelo WhatsApp sem nada que diga de onde veio. */
export function semOrigem(l: Lead): boolean {
  const o = l.origem;
  return !o.ad_id && !o.utm_campaign && !o.ref && (o.canal === 'whatsapp_direto' || o.canal === 'outro');
}

/**
 * Liga leads sem origem às conversas que a Meta conta e o WhatsApp não identificou.
 * Para cada hora com conversas de um anúncio: desconta os leads que já chegaram com esse anúncio
 * naquela hora e preenche o que sobrar com leads sem origem criados na mesma hora (o mais perto primeiro).
 * É palpite pelo horário: quem usa o resultado mostra como "provável", nunca como certo.
 */
export function ligarPorHorario(horas: ConversasNaHora[], leads: Lead[]): LigacaoProvavel[] {
  const usados = new Set<string>();
  const saida: LigacaoProvavel[] = [];
  const naHora = (l: Lead, h: ConversasNaHora) => {
    const t = Date.parse(l.criadoEm);
    return t >= h.inicio - FOLGA && t < h.inicio + 60 * MIN + FOLGA;
  };
  const distancia = (l: Lead, h: ConversasNaHora) => {
    const t = Date.parse(l.criadoEm);
    if (t < h.inicio) return h.inicio - t;
    if (t >= h.inicio + 60 * MIN) return t - (h.inicio + 60 * MIN) + 1;
    return 0;
  };

  for (const h of [...horas].sort((a, b) => a.inicio - b.inicio)) {
    let sobra = h.conversas;
    for (const l of leads) {
      if (sobra <= 0) break;
      if (l.origem.ad_id === h.adId && naHora(l, h) && !usados.has(l.id)) {
        usados.add(l.id);
        sobra--;
      }
    }
    if (sobra <= 0) continue;
    const candidatos = leads
      .filter((l) => !usados.has(l.id) && semOrigem(l) && !(l.origem.ad_descartados ?? []).includes(h.adId) && naHora(l, h))
      .sort((a, b) => distancia(a, h) - distancia(b, h) || a.criadoEm.localeCompare(b.criadoEm));
    for (const l of candidatos.slice(0, sobra)) {
      usados.add(l.id);
      saida.push({ leadId: l.id, adId: h.adId });
    }
  }
  return saida;
}
