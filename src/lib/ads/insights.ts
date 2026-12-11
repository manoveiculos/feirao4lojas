import { listEventos, listLeads } from '../db/store';
import { ligarPorHorario, type ConversasNaHora } from './provavel';

export type Periodo = 'today' | 'yesterday' | 'last_7d' | 'last_14d' | 'last_30d' | 'maximum';
export const PERIODOS: Periodo[] = ['today', 'yesterday', 'last_7d', 'last_14d', 'last_30d', 'maximum'];

interface LinhaMeta {
  campaign_id?: string;
  campaign_name?: string;
  adset_name?: string;
  ad_id?: string;
  ad_name?: string;
  spend?: string;
  impressions?: string;
  clicks?: string;
  inline_link_clicks?: string;
  actions?: Array<{ action_type: string; value: string }>;
}

export interface LinhaCampanha {
  campanhaId: string;
  campanha: string;
  /** ligada na Meta agora (aparece mesmo antes de gastar) */
  ativa: boolean;
  anuncios: Array<{ adId: string; nome: string; ativo: boolean; gasto: number; leads: number; qualificados: number }>;
  cliquesLink: number;
  visitasSite: number;
  gasto: number;
  impressoes: number;
  cliques: number;
  ctr: number;
  cpc: number;
  conversasMeta: number;
  leads: number;
  qualificados: number;
  visitas: number;
  cpl: number | null;
  cpq: number | null;
}

export interface ResultadoAds {
  configurado: boolean;
  erro?: string;
  periodo: Periodo;
  atualizadoEm: string;
  campanhas: LinhaCampanha[];
  totais: {
    gasto: number;
    leads: number;
    qualificados: number;
    visitas: number;
    cpl: number | null;
    cpq: number | null;
  };
  semAtribuicao: { leads: number; qualificados: number };
  /**
   * Conversas de WhatsApp pelos anúncios: quantas a Meta conta, quantas chegaram com o anúncio identificado
   * e quantas ligamos só pelo horário (palpite, fora dos totais até o admin confirmar).
   */
  conversas: { meta: number; identificadas: number; provaveis: number };
  /** Quem veio de anúncio no período (só para o admin). */
  contatos: Contato[];
  /** Leads sem origem que chegaram na mesma hora de uma conversa do anúncio (só para o admin). */
  provaveis: Array<Contato & { adId: string }>;
}

export interface Contato {
  id: string; nome: string; telefone: string; campanha: string; anuncio: string; temperatura: string; score: number; qualificado: boolean; criadoEm: string;
  /** o admin ligou ao anúncio no painel (o WhatsApp não mandou os dados) */
  manual?: boolean;
}

interface AnuncioMeta {
  id: string;
  name?: string;
  effective_status?: string;
  campaign?: { id: string; name?: string };
}

const cache = new Map<string, { ts: number; data: LinhaMeta[] }>();

async function graph<T = LinhaMeta>(path: string, params: Record<string, string>): Promise<{ data?: T[]; error?: { message: string } }> {
  const qs = new URLSearchParams({ ...params, access_token: process.env.META_ADS_TOKEN || '' });
  const res = await fetch(`https://graph.facebook.com/v21.0/${path}?${qs}`, {
    signal: AbortSignal.timeout(20_000),
  });
  return res.json();
}

async function buscarMeta(periodo: Periodo): Promise<LinhaMeta[]> {
  const { ini, fim } = janela(periodo);
  // "last_7d" da Meta termina ONTEM: pedimos as datas exatas para o dia de hoje entrar.
  const datas: Record<string, string> =
    periodo === 'maximum' ? { date_preset: 'maximum' } : { time_range: JSON.stringify({ since: diaBrasilia(ini), until: diaBrasilia(fim - 1) }) };
  const hit = cache.get(periodo);
  if (hit && Date.now() - hit.ts < 60_000) return hit.data;

  const conta = (process.env.META_AD_ACCOUNT_ID || '').replace(/^act_/, '');
  const linhas: LinhaMeta[] = [];
  let after = '';
  for (let i = 0; i < 10; i++) {
    const r = await graph(`act_${conta}/insights`, {
      level: 'ad',
      fields: 'campaign_id,campaign_name,adset_name,ad_id,ad_name,spend,impressions,clicks,inline_link_clicks,actions',
      ...datas,
      limit: '200',
      ...(after ? { after } : {}),
    });
    if (r.error) throw new Error(r.error.message);
    linhas.push(...(r.data ?? []));
    const paging = (r as { paging?: { cursors?: { after?: string }; next?: string } }).paging;
    if (!paging?.next) break;
    after = paging.cursors?.after ?? '';
  }
  cache.set(periodo, { ts: Date.now(), data: linhas });
  return linhas;
}

const DIA = 86400_000;
const BRT = 3 * 3600_000;
const diaBrasilia = (ms: number) => new Date(ms - BRT).toISOString().slice(0, 10);

/** Início e fim do período no horário de Brasília, sempre incluindo hoje (menos "ontem"). */
function janela(periodo: Periodo, agora = Date.now()): { ini: number; fim: number } {
  const hoje = Date.parse(`${diaBrasilia(agora)}T00:00:00-03:00`);
  const fim = hoje + DIA;
  switch (periodo) {
    case 'today': return { ini: hoje, fim };
    case 'yesterday': return { ini: hoje - DIA, fim: hoje };
    case 'last_7d': return { ini: hoje - 6 * DIA, fim };
    case 'last_14d': return { ini: hoje - 13 * DIA, fim };
    case 'last_30d': return { ini: hoje - 29 * DIA, fim };
    default: return { ini: 0, fim };
  }
}

let cacheAnuncios: { ts: number; data: AnuncioMeta[] } | null = null;

/** Todos os anúncios da conta, mesmo os que ainda não têm número nenhum no período. */
async function buscarAnuncios(): Promise<AnuncioMeta[]> {
  if (cacheAnuncios && Date.now() - cacheAnuncios.ts < 60_000) return cacheAnuncios.data;
  const conta = (process.env.META_AD_ACCOUNT_ID || '').replace(/^act_/, '');
  const r = await graph<AnuncioMeta>(`act_${conta}/ads`, { fields: 'id,name,effective_status,campaign{id,name}', limit: '200' });
  if (r.error) throw new Error(r.error.message);
  cacheAnuncios = { ts: Date.now(), data: r.data ?? [] };
  return cacheAnuncios.data;
}

const ehConversa = (tipo: string) => tipo.startsWith('onsite_conversion.messaging_conversation_started');

let cacheFuso: { ts: number; horas: number } | null = null;

/** Fuso da conta de anúncios (a quebra por hora da Meta vem nesse horário). Padrão: Brasília. */
async function fusoDaConta(): Promise<number> {
  if (cacheFuso && Date.now() - cacheFuso.ts < 3600_000) return cacheFuso.horas;
  const conta = (process.env.META_AD_ACCOUNT_ID || '').replace(/^act_/, '');
  const qs = new URLSearchParams({ fields: 'timezone_offset_hours_utc', access_token: process.env.META_ADS_TOKEN || '' });
  let horas = -3;
  try {
    const r = (await (await fetch(`https://graph.facebook.com/v21.0/act_${conta}?${qs}`, { signal: AbortSignal.timeout(20_000) })).json()) as {
      timezone_offset_hours_utc?: number;
    };
    if (typeof r.timezone_offset_hours_utc === 'number') horas = r.timezone_offset_hours_utc;
  } catch {
    /* fica Brasília */
  }
  cacheFuso = { ts: Date.now(), horas };
  return horas;
}

const cacheHoras = new Map<string, { ts: number; data: ConversasNaHora[] }>();

/**
 * Conversas de WhatsApp iniciadas por anúncio, hora a hora, contadas na hora da conversa (não da impressão).
 * Até 30 dias para trás: a Meta não guarda a quebra por hora por muito mais que isso.
 */
export async function buscarConversasPorHora(periodo: Periodo): Promise<ConversasNaHora[]> {
  const hit = cacheHoras.get(periodo);
  if (hit && Date.now() - hit.ts < 60_000) return hit.data;
  const { ini, fim } = janela(periodo);
  const desde = Math.max(ini, fim - 30 * DIA);
  const conta = (process.env.META_AD_ACCOUNT_ID || '').replace(/^act_/, '');
  const fuso = await fusoDaConta();
  const saida: ConversasNaHora[] = [];
  let after = '';
  for (let i = 0; i < 20; i++) {
    const r = await graph<LinhaMeta & { date_start?: string; hourly_stats_aggregated_by_advertiser_time_zone?: string }>(`act_${conta}/insights`, {
      level: 'ad',
      fields: 'ad_id,actions',
      breakdowns: 'hourly_stats_aggregated_by_advertiser_time_zone',
      action_report_time: 'conversion',
      time_increment: '1',
      time_range: JSON.stringify({ since: diaBrasilia(desde), until: diaBrasilia(fim - 1) }),
      limit: '500',
      ...(after ? { after } : {}),
    });
    if (r.error) throw new Error(r.error.message);
    for (const m of r.data ?? []) {
      const conversas = Number(m.actions?.find((a) => ehConversa(a.action_type))?.value || 0);
      const hh = (m.hourly_stats_aggregated_by_advertiser_time_zone || '').slice(0, 2);
      if (!conversas || !m.ad_id || !m.date_start || !/^\d\d$/.test(hh)) continue;
      saida.push({ adId: m.ad_id, inicio: Date.parse(`${m.date_start}T${hh}:00:00Z`) - fuso * 3600_000, conversas });
    }
    const paging = (r as { paging?: { cursors?: { after?: string }; next?: string } }).paging;
    if (!paging?.next) break;
    after = paging.cursors?.after ?? '';
  }
  cacheHoras.set(periodo, { ts: Date.now(), data: saida });
  return saida;
}

export interface NumerosDaMeta {
  cliques: number;
  visitas: number;
}

/** Cliques no link e visitas ao site que a própria Meta informa no período. null = não deu para consultar. */
export async function numerosDaMeta(periodo: Periodo): Promise<NumerosDaMeta | null> {
  if (!process.env.META_ADS_TOKEN || !process.env.META_AD_ACCOUNT_ID) return null;
  try {
    const linhas = await buscarMeta(periodo);
    return {
      cliques: linhas.reduce((n, m) => n + Number(m.inline_link_clicks || 0), 0),
      visitas: linhas.reduce((n, m) => n + Number(m.actions?.find((a) => a.action_type === 'landing_page_view')?.value || 0), 0),
    };
  } catch (e) {
    console.error('[acessos] não foi possível consultar a Meta:', e instanceof Error ? e.message : e);
    return null;
  }
}

export async function carregarAds(periodo: Periodo, opcoes: { comContatos?: boolean } = {}): Promise<ResultadoAds> {
  const base: ResultadoAds = {
    configurado: Boolean(process.env.META_ADS_TOKEN && process.env.META_AD_ACCOUNT_ID),
    periodo,
    atualizadoEm: new Date().toISOString(),
    campanhas: [],
    totais: { gasto: 0, leads: 0, qualificados: 0, visitas: 0, cpl: null, cpq: null },
    semAtribuicao: { leads: 0, qualificados: 0 },
    conversas: { meta: 0, identificadas: 0, provaveis: 0 },
    contatos: [],
    provaveis: [],
  };

  // leads do período (para cruzar com a Meta)
  const { ini, fim } = janela(periodo);
  const leads = listLeads().filter((l) => !l.teste && Date.parse(l.criadoEm) >= ini && Date.parse(l.criadoEm) < fim);
  const visitasPorLead = new Set(
    listEventos().filter((e) => e.tipo === 'visita_agendada' && e.leadId && Date.parse(e.ts) >= ini).map((e) => e.leadId!)
  );

  let meta: LinhaMeta[] = [];
  let anuncios: AnuncioMeta[] = [];
  let horas: ConversasNaHora[] = [];
  if (base.configurado) {
    try {
      [meta, anuncios, horas] = await Promise.all([
        buscarMeta(periodo),
        buscarAnuncios().catch(() => []),
        buscarConversasPorHora(periodo).catch((e) => {
          console.error('[ads] conversas por hora indisponíveis:', e instanceof Error ? e.message : e);
          return [];
        }),
      ]);
    } catch (e) {
      base.erro = e instanceof Error ? e.message : String(e);
    }
  }

  const porCampanha = new Map<string, LinhaCampanha>();
  const porAd = new Map<string, string>(); // ad_id → campaignId
  const porNome = new Map<string, string>(); // nome minúsculo / id → campaignId

  const campanhaDe = (id: string, nome?: string) => {
    let c = porCampanha.get(id);
    if (!c) {
      c = {
        campanhaId: id, campanha: nome || id, ativa: false, anuncios: [],
        gasto: 0, impressoes: 0, cliques: 0, cliquesLink: 0, visitasSite: 0, ctr: 0, cpc: 0, conversasMeta: 0,
        leads: 0, qualificados: 0, visitas: 0, cpl: null, cpq: null,
      };
      porCampanha.set(id, c);
      porNome.set(id.toLowerCase(), id);
      porNome.set((nome || '').toLowerCase(), id);
    }
    return c;
  };

  for (const a of anuncios) {
    const c = campanhaDe(a.campaign?.id || 'sem-id', a.campaign?.name);
    const ativo = a.effective_status === 'ACTIVE';
    c.ativa ||= ativo;
    c.anuncios.push({ adId: a.id, nome: a.name || a.id, ativo, gasto: 0, leads: 0, qualificados: 0 });
    porAd.set(a.id, c.campanhaId);
  }

  for (const m of meta) {
    const id = m.campaign_id || 'sem-id';
    const c = campanhaDe(id, m.campaign_name);
    const gasto = Number(m.spend || 0);
    c.gasto += gasto;
    c.impressoes += Number(m.impressions || 0);
    c.cliques += Number(m.clicks || 0);
    c.cliquesLink += Number(m.inline_link_clicks || 0);
    c.visitasSite += Number(m.actions?.find((a) => a.action_type === 'landing_page_view')?.value || 0);
    c.conversasMeta += Number(m.actions?.find((a) => ehConversa(a.action_type))?.value || 0);
    if (m.ad_id) {
      const ad = c.anuncios.find((a) => a.adId === m.ad_id);
      if (ad) ad.gasto += gasto;
      else c.anuncios.push({ adId: m.ad_id, nome: m.ad_name || m.ad_id, ativo: false, gasto, leads: 0, qualificados: 0 });
      porAd.set(m.ad_id, id);
    }
  }

  // Os links do feed levam utm_campaign=catalogo, que não é o nome da campanha na Meta:
  // vai para a campanha com "catálogo" no nome (havendo mais de uma, a que mais gastou).
  const doCatalogo = [...porCampanha.values()]
    .filter((c) => c.campanha.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().includes('catalogo'))
    .sort((a, b) => b.gasto - a.gasto)[0];
  if (doCatalogo && !porNome.has('catalogo')) porNome.set('catalogo', doCatalogo.campanhaId);

  // Conversas que a Meta conta e o WhatsApp não identificou: liga pelo horário (só sugestão)
  const provaveis = new Map(ligarPorHorario(horas, leads).map((p) => [p.leadId, p.adId]));
  const nomeDoAnuncio = (adId: string) => {
    const c = porCampanha.get(porAd.get(adId) || '');
    return { campanha: c?.campanha || 'Campanha não identificada', anuncio: c?.anuncios.find((a) => a.adId === adId)?.nome || adId };
  };

  // os totais do topo contam só quem veio de anúncio; o resto fica separado
  const t = base.totais;
  let semLeads = 0;
  let semQual = 0;
  for (const l of leads) {
    const qual = Boolean(l.qualificadoEm);
    const idCampanha =
      (l.origem.ad_id && porAd.get(l.origem.ad_id)) ||
      (l.origem.utm_campaign && porNome.get(l.origem.utm_campaign.toLowerCase())) ||
      '';
    const c = idCampanha ? porCampanha.get(idCampanha) : undefined;
    const veioDeAnuncio = Boolean(c || l.origem.ad_id || l.origem.utm_campaign || l.origem.canal === 'anuncio_ctwa');
    if (l.origem.canal === 'anuncio_ctwa') base.conversas.identificadas++;
    const adProvavel = provaveis.get(l.id);
    if (adProvavel && opcoes.comContatos) {
      base.provaveis.push({
        id: l.id, nome: l.nome, telefone: l.telefone, ...nomeDoAnuncio(adProvavel), adId: adProvavel,
        temperatura: l.temperatura, score: l.score, qualificado: qual, criadoEm: l.criadoEm,
      });
    }
    if (veioDeAnuncio) {
      t.leads++;
      if (qual) t.qualificados++;
      if (visitasPorLead.has(l.id)) t.visitas++;
    } else {
      semLeads++;
      if (qual) semQual++;
    }
    if (opcoes.comContatos && veioDeAnuncio) {
      base.contatos.push({
        id: l.id,
        nome: l.nome,
        telefone: l.telefone,
        campanha: c?.campanha || l.origem.utm_campaign || 'Anúncio não identificado',
        anuncio: c?.anuncios.find((a) => a.adId === l.origem.ad_id)?.nome || l.origem.ad_headline || '',
        temperatura: l.temperatura,
        score: l.score,
        qualificado: qual,
        criadoEm: l.criadoEm,
        manual: l.origem.atribuicao === 'manual',
      });
    }
    if (!c) continue;
    c.leads++;
    if (qual) c.qualificados++;
    if (visitasPorLead.has(l.id)) c.visitas++;
    const ad = c.anuncios.find((a) => a.adId === l.origem.ad_id);
    if (ad) {
      ad.leads++;
      if (qual) ad.qualificados++;
    }
  }

  for (const c of porCampanha.values()) {
    c.ctr = c.impressoes ? (c.cliques / c.impressoes) * 100 : 0;
    c.cpc = c.cliques ? c.gasto / c.cliques : 0;
    c.cpl = c.leads ? c.gasto / c.leads : null;
    c.cpq = c.qualificados ? c.gasto / c.qualificados : null;
    c.anuncios.sort((a, b) => b.gasto - a.gasto);
  }

  base.contatos.sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
  base.provaveis.sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
  base.conversas.provaveis = provaveis.size;
  base.campanhas = [...porCampanha.values()]
    .filter((c) => c.ativa || c.gasto > 0 || c.leads > 0)
    .sort((a, b) => b.gasto - a.gasto);
  for (const c of base.campanhas) {
    t.gasto += c.gasto;
    base.conversas.meta += c.conversasMeta;
  }
  t.cpl = t.leads ? t.gasto / t.leads : null;
  t.cpq = t.qualificados ? t.gasto / t.qualificados : null;
  base.semAtribuicao = { leads: semLeads, qualificados: semQual };
  return base;
}
