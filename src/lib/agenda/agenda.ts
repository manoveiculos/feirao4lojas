import { TZDate } from '@date-fns/tz';
import { CAMPAIGN_TIMEZONE } from '../campaign';
import { fasePosFeirao } from '../campaign';
import { FEIRAO_CONFIG, LOJAS_BY_SLUG } from '../config';
import {
  addAgendamento,
  addEvento,
  createLead,
  findLeadByTelefone,
  getAgendamento,
  getLead,
  getSettings,
  listAgenda,
  listLeads,
  normalizarTelefone,
  updateAgendamento,
  updateLead,
} from '../db/store';
import { type AgendaLembrete, type AgendaStatus, type AgendaTipo, type Agendamento, type Lead, origemVazia } from '../db/types';
import { loadEstoque } from '../estoque';
import { liberadoParaLoja } from '../stats';
import type { LojaSlug } from '../types';
import { dentroDoHorarioComercial } from '../agent/followup';
import { enviarAvisoInterno, enviarTexto } from '../whatsapp/outbound';

/**
 * Agenda de visitas do Acelera V3.
 *
 * - Fonte da verdade: av3_agendamentos (um lead pode ter várias visitas). `lead.visita` é só o espelho da PRÓXIMA
 *   visita ativa (o score, o prompt do agente e os painéis antigos continuam lendo dele).
 * - Horários sempre em Brasília. Não aceita visita no passado (tolerância de 2 min).
 * - Lembretes: 24h antes, manhã do dia (a partir das 8h) e 2h antes. Um por ciclo: se o mais urgente dispara,
 *   os anteriores pendentes são dados como enviados (visita marcada em cima da hora não gera 3 avisos seguidos).
 * - Remarcar volta o status para "agendado" e zera os lembretes.
 */

export const TZ = CAMPAIGN_TIMEZONE;
export const TOLERANCIA_PASSADO_MS = 2 * 60_000;
export const STATUS_ATIVOS: AgendaStatus[] = ['agendado', 'confirmado'];
const HORA_DO_DIA = 8; // "no dia" só sai a partir das 8h (BRT)
const MAX_TENTATIVAS_LEMBRETE = 5;
const ESPERA_ENTRE_TENTATIVAS_MS = 10 * 60_000;

export class AgendaErro extends Error {
  constructor(
    message: string,
    public status = 400
  ) {
    super(message);
  }
}

export const ativo = (a: Pick<Agendamento, 'status'>) => STATUS_ATIVOS.includes(a.status);

// ───────────────────────── Datas (Brasília) ─────────────────────────

const fmtDia = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const fmtHora = new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const fmtSemana = new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, weekday: 'long' });
const fmtDiaMes = new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, day: '2-digit', month: '2-digit' });

/** "2026-12-16" (dia em Brasília) */
export const diaBrt = (d: Date | string | number): string => fmtDia.format(new Date(d));
/** "10:30" (hora em Brasília) */
export const horaBrt = (d: Date | string | number): string => fmtHora.format(new Date(d));

export function somaDias(dia: string, n: number): string {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Instante em que o dia (YYYY-MM-DD, Brasília) começa. */
export function inicioDoDia(dia: string): number {
  const [y, m, d] = dia.split('-').map(Number);
  return new TZDate(y, m - 1, d, 0, 0, 0, TZ).getTime();
}

/** Junta "2026-12-16" + "10:30" (Brasília) num instante ISO. Lança AgendaErro se o formato não bater. */
export function comporInicio(dia: string, hora: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) throw new AgendaErro('Data/hora inválida.');
  const [y, m, d] = dia.split('-').map(Number);
  const [hh, mm] = hora.split(':').map(Number);
  const t = new TZDate(y, m - 1, d, hh, mm, 0, TZ);
  if (Number.isNaN(t.getTime()) || diaBrt(t) !== dia) throw new AgendaErro('Data inválida.');
  return new Date(t.getTime()).toISOString();
}

/** "terça 16/12 às 10h30" — mesmo formato que o agente grava em lead.visita.quando. */
export function textoQuando(iso: string): string {
  const semana = fmtSemana.format(new Date(iso)).replace(/-feira$/, '');
  const [h, m] = horaBrt(iso).split(':');
  return `${semana} ${fmtDiaMes.format(new Date(iso))} às ${h}h${m}`;
}

/** "hoje às 10h30", "amanhã às 10h30" ou "terça 16/12 às 10h30". */
export function quandoRelativo(iso: string, agora = new Date()): string {
  const [h, m] = horaBrt(iso).split(':');
  const hm = `${h}h${m}`;
  const dia = diaBrt(iso);
  const hoje = diaBrt(agora);
  if (dia === hoje) return `hoje às ${hm}`;
  if (dia === somaDias(hoje, 1)) return `amanhã às ${hm}`;
  return textoQuando(iso);
}

/** Valida e normaliza o horário de uma visita (não aceita passado, com tolerância de 2 min). */
export function validarInicio(valor: string, agora = Date.now()): string {
  const t = Date.parse(valor);
  if (!valor || Number.isNaN(t)) throw new AgendaErro('Data/hora inválida.');
  if (t < agora - TOLERANCIA_PASSADO_MS) throw new AgendaErro('Escolha uma data e hora que ainda não passaram.');
  if (t > agora + 400 * 86400_000) throw new AgendaErro('Data longe demais (máximo de 1 ano).');
  return new Date(t).toISOString();
}

// ───────────────────────── Visibilidade ─────────────────────────

/** Admin vê tudo; a loja só as visitas dela cujo lead já foi liberado pelo Agente Roteador. */
export function agendamentoVisivel(a: Agendamento, loja: LojaSlug | null): boolean {
  if (a.teste) return false;
  if (!loja) return true;
  const lead = getLead(a.leadId);
  return a.lojaSlug === loja && Boolean(lead) && !lead!.teste && liberadoParaLoja(lead!, loja);
}

// ───────────────────────── Lead ↔ agenda ─────────────────────────

function veiculoDoLead(lead: Lead): string {
  const desc = new Set((lead.veiculosDescartados ?? []).map((c) => c.toUpperCase()));
  const cod = lead.perfil.veiculosInteresse.filter((c) => !desc.has(c.toUpperCase())).pop();
  if (cod) {
    const v = loadEstoque().veiculos.find((x) => x.codigo === cod);
    if (v) return `${v.marca} ${v.modelo} ${v.anoTexto}`.replace(/\s{2,}/g, ' ').trim();
  }
  return lead.perfil.marca_modelo || lead.perfil.categoria || '';
}

/**
 * Espelha em lead.visita a próxima visita ativa (ou limpa, se não sobrou nenhuma) e ajusta o status do lead.
 * Chamado depois de qualquer mudança na agenda.
 */
export function sincronizarVisitaDoLead(leadId: string, agora = Date.now()): void {
  const lead = getLead(leadId);
  if (!lead) return;
  const todas = listAgenda().filter((a) => a.leadId === leadId);
  const proxima = todas
    .filter((a) => ativo(a) && Date.parse(a.inicioEm) > agora - 2 * 3600_000)
    .sort((x, y) => x.inicioEm.localeCompare(y.inicioEm))[0];

  if (proxima) {
    const patch: Partial<Lead> = {
      visita: { quando: textoQuando(proxima.inicioEm), iso: proxima.inicioEm, confirmada: true, lojaSlug: proxima.lojaSlug },
    };
    if (['novo', 'em_atendimento', 'qualificado'].includes(lead.status)) patch.status = 'visita_agendada';
    updateLead(leadId, patch);
    return;
  }
  // sem visita ativa: só limpa se a agenda já tinha cuidado dela (não apaga o texto livre de leads antigos)
  if (todas.length && lead.visita.iso) {
    updateLead(leadId, {
      visita: { quando: null, iso: null, confirmada: false, lojaSlug: null },
      ...(lead.status === 'visita_agendada' ? { status: lead.roteadoEm || lead.qualificadoEm ? 'qualificado' : 'em_atendimento' } : {}),
    });
  }
}

/** Telefone válido (BR) → 55DDDNÚMERO, ou lança erro. */
export function telefoneValido(raw: string): string {
  const tel = normalizarTelefone(raw);
  if (!/^55\d{10,11}$/.test(tel)) throw new AgendaErro('Telefone inválido. Use DDD + número (ex.: 47 99999-0000).');
  return tel;
}

/** Cliente que ainda não está no CRM entra como lead já liberado para a loja (a visita foi marcada por gente da casa). */
export function obterOuCriarLead(d: { nome: string; telefone: string; lojaSlug: LojaSlug }): Lead {
  const tel = telefoneValido(d.telefone);
  const existente = findLeadByTelefone(tel);
  if (existente) return existente;
  const nome = d.nome.trim();
  if (nome.length < 2) throw new AgendaErro('Informe o nome do cliente.');
  const agora = new Date().toISOString();
  return createLead({
    telefone: tel,
    nome,
    status: 'em_atendimento',
    lojaSlug: d.lojaSlug,
    roteadoEm: agora,
    roteamentoMotivo: 'agenda',
    origem: { ...origemVazia(), ref: 'agenda' },
  });
}

// ───────────────────────── Criar / alterar ─────────────────────────

export interface NovoAgendamento {
  leadId: string;
  lojaSlug: LojaSlug;
  inicioEm: string;
  tipo?: AgendaTipo;
  endereco?: string | null;
  veiculo?: string;
  observacoes?: string;
  origem: 'agente' | 'painel';
  criadoPor: string;
}

function validarLocal(tipo: AgendaTipo, endereco: string | null | undefined): string | null {
  if (tipo === 'externa') {
    const e = (endereco ?? '').trim();
    if (e.length < 5) throw new AgendaErro('Visita externa exige o endereço.');
    return e.slice(0, 300);
  }
  return null;
}

/** Cria a visita. Lança AgendaErro se o horário for inválido/passado, faltar endereço ou já houver visita do cliente no mesmo horário. */
export function criarAgendamento(d: NovoAgendamento, agora = Date.now()): Agendamento {
  const lead = getLead(d.leadId);
  if (!lead) throw new AgendaErro('Cliente não encontrado.', 404);
  if (!LOJAS_BY_SLUG[d.lojaSlug]) throw new AgendaErro('Loja inválida.');
  const inicioEm = validarInicio(d.inicioEm, agora);
  const tipo: AgendaTipo = d.tipo ?? 'loja';
  const endereco = validarLocal(tipo, d.endereco);

  const t = Date.parse(inicioEm);
  const repetida = listAgenda().find((a) => a.leadId === d.leadId && ativo(a) && Math.abs(Date.parse(a.inicioEm) - t) < 30 * 60_000);
  if (repetida) throw new AgendaErro('Este cliente já tem uma visita marcada nesse horário.', 409);

  const ag = addAgendamento({
    leadId: lead.id,
    telefone: lead.telefone,
    nome: lead.nome,
    lojaSlug: d.lojaSlug,
    tipo,
    endereco,
    veiculo: (d.veiculo ?? '').trim().slice(0, 120) || veiculoDoLead(lead),
    inicioEm,
    observacoes: (d.observacoes ?? '').trim().slice(0, 500),
    origem: d.origem,
    criadoPor: d.criadoPor,
    teste: lead.teste,
  });
  sincronizarVisitaDoLead(lead.id, agora);
  if (d.origem === 'painel' && !lead.teste) {
    addEvento({ tipo: 'visita_agendada', leadId: lead.id, lojaSlug: d.lojaSlug, meta: { quando: textoQuando(inicioEm), origem: 'painel', agendamentoId: ag.id } });
  }
  return ag;
}

/**
 * Caminho do agente (tool agendar_visita): se o cliente já tem uma visita ativa, ela é remarcada em vez de duplicada.
 * Devolve null quando o horário não serve para a agenda (sem horário exato, passado…): o texto livre continua em lead.visita.
 */
export function agendarPeloAgente(lead: Lead, d: { iso: string | null; lojaSlug: LojaSlug | null; descricao: string }, agora = Date.now()): Agendamento | null {
  if (lead.teste || !d.iso) return null;
  let inicioEm: string;
  try {
    inicioEm = validarInicio(d.iso, agora);
  } catch {
    return null;
  }
  const loja = lead.roteadoEm && lead.lojaSlug ? lead.lojaSlug : (d.lojaSlug ?? lead.lojaSlug ?? lead.lojaSugerida ?? 'v3-automoveis');
  const atual = listAgenda()
    .filter((a) => a.leadId === lead.id && ativo(a) && Date.parse(a.inicioEm) > agora - 2 * 3600_000)
    .sort((x, y) => x.inicioEm.localeCompare(y.inicioEm))[0];
  if (atual) {
    if (Math.abs(Date.parse(atual.inicioEm) - Date.parse(inicioEm)) < 60_000) return atual;
    const ag = updateAgendamento(atual.id, { inicioEm, status: 'agendado', lembretes: {}, lojaSlug: loja })!;
    sincronizarVisitaDoLead(lead.id, agora);
    return ag;
  }
  try {
    return criarAgendamento({ leadId: lead.id, lojaSlug: loja, inicioEm, observacoes: d.descricao, origem: 'agente', criadoPor: 'agente' }, agora);
  } catch (e) {
    if (e instanceof AgendaErro) return null;
    throw e;
  }
}

export function remarcarAgendamento(id: string, novoInicio: string, agora = Date.now()): Agendamento {
  const a = getAgendamento(id);
  if (!a) throw new AgendaErro('Visita não encontrada.', 404);
  if (!ativo(a) && a.status !== 'nao_compareceu') throw new AgendaErro('Só dá para remarcar visitas em aberto ou em que o cliente faltou.');
  const inicioEm = validarInicio(novoInicio, agora);
  const t = Date.parse(inicioEm);
  const repetida = listAgenda().find((x) => x.id !== id && x.leadId === a.leadId && ativo(x) && Math.abs(Date.parse(x.inicioEm) - t) < 30 * 60_000);
  if (repetida) throw new AgendaErro('Este cliente já tem outra visita nesse horário.', 409);
  const novo = updateAgendamento(id, { inicioEm, status: 'agendado', lembretes: {} })!;
  sincronizarVisitaDoLead(a.leadId, agora);
  return novo;
}

export function mudarStatusAgendamento(id: string, status: AgendaStatus, por: string, agora = Date.now()): Agendamento {
  const a = getAgendamento(id);
  if (!a) throw new AgendaErro('Visita não encontrada.', 404);
  const t = Date.parse(a.inicioEm);
  if (status === 'confirmado' && a.status !== 'agendado') throw new AgendaErro('Só dá para confirmar uma visita que está agendada.');
  if (status === 'agendado') throw new AgendaErro('Para voltar a agendar, use "Remarcar".');
  if (status === 'compareceu' && t - agora > 3 * 3600_000) throw new AgendaErro('Ainda é cedo para marcar "veio" (só nas 3 h antes da visita ou depois).');
  if (status === 'nao_compareceu' && t > agora) throw new AgendaErro('A visita ainda não começou.');
  if (a.status === status) return a;

  const novo = updateAgendamento(id, { status })!;
  const lead = getLead(a.leadId);
  if (lead && !lead.teste) {
    if (status === 'compareceu' && !['comprou', 'optout'].includes(lead.status)) updateLead(lead.id, { status: 'visitou' });
    addEvento({ tipo: 'agenda_status', leadId: lead.id, lojaSlug: a.lojaSlug, meta: { agendamentoId: id, de: a.status, para: status, por } });
  }
  sincronizarVisitaDoLead(a.leadId, agora);
  return novo;
}

export function editarAgendamento(
  id: string,
  d: { tipo?: AgendaTipo; endereco?: string | null; veiculo?: string; observacoes?: string }
): Agendamento {
  const a = getAgendamento(id);
  if (!a) throw new AgendaErro('Visita não encontrada.', 404);
  const tipo = d.tipo ?? a.tipo;
  const endereco = validarLocal(tipo, d.endereco !== undefined ? d.endereco : a.endereco);
  return updateAgendamento(id, {
    tipo,
    endereco,
    ...(d.veiculo !== undefined ? { veiculo: d.veiculo.trim().slice(0, 120) } : {}),
    ...(d.observacoes !== undefined ? { observacoes: d.observacoes.trim().slice(0, 500) } : {}),
  })!;
}

// ───────────────────────── Listagem para o painel ─────────────────────────

export type Periodo = 'hoje' | 'amanha' | 'semana' | 'atrasadas' | 'todas';

export interface ItemAgenda {
  id: string;
  leadId: string;
  nome: string;
  telefone: string;
  lojaSlug: LojaSlug;
  lojaNome: string;
  tipo: AgendaTipo;
  endereco: string | null;
  veiculo: string;
  inicioEm: string;
  dia: string;
  hora: string;
  status: AgendaStatus;
  observacoes: string;
  origem: 'agente' | 'painel';
  /** Passou do horário e ninguém marcou "veio"/"faltou". */
  atrasada: boolean;
  lembretes: Agendamento['lembretes'];
}

function paraItem(a: Agendamento, agora: number): ItemAgenda {
  const lead = getLead(a.leadId);
  return {
    id: a.id,
    leadId: a.leadId,
    nome: lead?.nome || a.nome || `+${a.telefone}`,
    telefone: lead?.telefone ?? a.telefone,
    lojaSlug: a.lojaSlug,
    lojaNome: LOJAS_BY_SLUG[a.lojaSlug]?.nome ?? a.lojaSlug,
    tipo: a.tipo,
    endereco: a.endereco,
    veiculo: a.veiculo,
    inicioEm: a.inicioEm,
    dia: diaBrt(a.inicioEm),
    hora: horaBrt(a.inicioEm),
    status: a.status,
    observacoes: a.observacoes,
    origem: a.origem,
    atrasada: ativo(a) && Date.parse(a.inicioEm) < agora,
    lembretes: a.lembretes,
  };
}

export function listarParaPainel(opts: { escopo: LojaSlug | null; periodo: Periodo; loja?: LojaSlug | null; agora?: number }) {
  const agora = opts.agora ?? Date.now();
  const hoje = diaBrt(agora);
  const base = listAgenda().filter((a) => a.status !== 'cancelado' && agendamentoVisivel(a, opts.escopo) && (!opts.loja || a.lojaSlug === opts.loja));

  const dentro = (a: Agendamento, de: string, ate: string) => {
    const dia = diaBrt(a.inicioEm);
    return dia >= de && dia <= ate;
  };
  const atrasadas = base.filter((a) => ativo(a) && Date.parse(a.inicioEm) < agora);
  const amanha = somaDias(hoje, 1);
  const contagem = {
    hoje: base.filter((a) => ativo(a) && dentro(a, hoje, hoje) && Date.parse(a.inicioEm) >= agora - 2 * 3600_000).length,
    amanha: base.filter((a) => ativo(a) && dentro(a, amanha, amanha)).length,
    semana: base.filter((a) => ativo(a) && dentro(a, hoje, somaDias(hoje, 6)) && Date.parse(a.inicioEm) >= agora - 2 * 3600_000).length,
    atrasadas: atrasadas.length,
    todas: base.length,
  };

  let itens: Agendamento[];
  if (opts.periodo === 'todas') itens = base;
  else if (opts.periodo === 'atrasadas') itens = atrasadas;
  else if (opts.periodo === 'amanha') itens = base.filter((a) => dentro(a, amanha, amanha));
  else if (opts.periodo === 'semana') itens = base.filter((a) => dentro(a, hoje, somaDias(hoje, 6)));
  else itens = base.filter((a) => dentro(a, hoje, hoje));
  // "todas": dias mais recentes primeiro (hora crescente dentro do dia); os demais, em ordem cronológica
  itens = [...itens].sort((x, y) => (opts.periodo === 'todas' ? diaBrt(y.inicioEm).localeCompare(diaBrt(x.inicioEm)) : 0) || x.inicioEm.localeCompare(y.inicioEm));

  return { hoje, periodo: opts.periodo, contagem, itens: itens.slice(0, 500).map((a) => paraItem(a, agora)) };
}

// ───────────────────────── Lembretes ─────────────────────────

const PRIORIDADE: AgendaLembrete[] = ['h2', 'no_dia', 'h24']; // do mais urgente ao menos

/** Qual lembrete está na hora (o mais urgente ainda não enviado)? null = nenhum. */
export function lembreteDevido(a: Pick<Agendamento, 'inicioEm' | 'status' | 'lembretes'>, agora = Date.now()): AgendaLembrete | null {
  if (!ativo(a)) return null;
  const t = Date.parse(a.inicioEm);
  if (agora >= t) return null; // a visita já começou
  const mesmoDia = diaBrt(agora) === diaBrt(t);
  const horaAgora = Number(horaBrt(agora).slice(0, 2));
  const devido: Record<AgendaLembrete, boolean> = {
    h24: agora >= t - 24 * 3600_000,
    no_dia: mesmoDia && horaAgora >= HORA_DO_DIA,
    h2: agora >= t - 2 * 3600_000,
  };
  return PRIORIDADE.find((e) => devido[e] && !a.lembretes[e]) ?? null;
}

/** Os anteriores a `etapa` que ficaram pendentes (dados como enviados quando um mais urgente sai). */
function anterioresPendentes(a: Agendamento, etapa: AgendaLembrete): AgendaLembrete[] {
  const ordem: AgendaLembrete[] = ['h24', 'no_dia', 'h2'];
  return ordem.slice(0, ordem.indexOf(etapa)).filter((e) => !a.lembretes[e]);
}

function blocoLocal(a: Agendamento): string {
  if (a.tipo === 'externa') return `📍 Nosso consultor vai até você: ${a.endereco ?? ''}`;
  // depois do feirão cada carro está na sua loja, e só o endereço da V3 está cadastrado
  if (fasePosFeirao(Date.parse(a.inicioEm)) && a.lojaSlug !== 'v3-automoveis') return `📍 ${LOJAS_BY_SLUG[a.lojaSlug].nome}, em Rio do Sul (o consultor confirma o endereço)`;
  const l = FEIRAO_CONFIG.localPrincipal;
  return `📍 ${l.endereco}\n🗺️ ${l.mapsUrl}`;
}

export function textoLembreteCliente(a: Agendamento, etapa: AgendaLembrete, agora = new Date()): string {
  const nome = a.nome ? a.nome.split(/\s+/)[0] : '';
  const oi = nome ? `Oi, ${nome}!` : 'Oi!';
  const quando = quandoRelativo(a.inicioEm, agora);
  const carro = a.veiculo ? ` para ver ${a.veiculo}` : '';
  if (etapa === 'h2') {
    return `${oi} Falta pouco: sua visita${carro} é ${quando}. ${a.tipo === 'externa' ? 'Nosso consultor já está se organizando pra chegar até você' : 'Já estamos te esperando'} 🚗\n\n${blocoLocal(a)}\n\nSe tiver qualquer imprevisto, me avisa por aqui.`;
  }
  return `${oi} Passando pra lembrar da sua visita${carro}: *${quando}*.\n\n${blocoLocal(a)}\n\nTraga seus documentos e, se tiver usado na troca, o documento do carro. Se precisar remarcar, é só me avisar por aqui 😉`;
}

export function textoLembreteLoja(a: Agendamento, etapa: AgendaLembrete, agora = new Date()): string {
  const titulo = etapa === 'h2' ? '⏰ *Visita daqui a pouco*' : etapa === 'no_dia' ? '📅 *Visita hoje*' : '🔔 *Visita amanhã*';
  return [
    `${titulo} — ${LOJAS_BY_SLUG[a.lojaSlug].nome}`,
    `🕒 ${quandoRelativo(a.inicioEm, agora)} · ${a.tipo === 'externa' ? 'EXTERNA' : 'na loja'}`,
    `👤 ${a.nome || 'Cliente'} — wa.me/${a.telefone}`,
    a.veiculo ? `🚗 ${a.veiculo}` : '',
    a.tipo === 'externa' && a.endereco ? `📍 ${a.endereco}` : '',
    a.status === 'confirmado' ? '✅ Confirmada' : '⚠️ Ainda não confirmada',
    a.observacoes ? `📝 ${a.observacoes}` : '',
    `👉 ${FEIRAO_CONFIG.siteUrl}/admin/conversas?lead=${a.leadId}`,
  ]
    .filter(Boolean)
    .join('\n');
}

/** Número que recebe o aviso da visita: o da loja (se o lead já foi liberado a ela) ou, na falta, o do gerente. */
function destinoDaLoja(a: Agendamento, lead: Lead | undefined): string {
  const s = getSettings();
  const liberado = lead ? liberadoParaLoja(lead, a.lojaSlug) : false;
  return (liberado && s.lojaTelefones[a.lojaSlug]) || s.gerenteTelefone || '';
}

const gt = globalThis as unknown as { __feiraoLembretes?: Map<string, { n: number; proxima: number }> };
const tentativas = () => (gt.__feiraoLembretes ??= new Map());

/**
 * Envia o lembrete devido de uma visita. Só grava a flag quando o envio ao cliente deu certo: se falhar,
 * o próximo ciclo tenta de novo (no máximo 5 vezes, a cada 10 min). Avisar a loja nunca trava.
 */
async function enviarLembrete(a: Agendamento, etapa: AgendaLembrete, agora: Date): Promise<boolean> {
  const chave = `${a.id}:${etapa}`;
  const ctl = tentativas().get(chave);
  if (ctl && agora.getTime() < ctl.proxima) return false;

  const lead = getLead(a.leadId);
  const clienteRecebe = Boolean(lead) && !lead!.teste && !lead!.humano && lead!.agenteAtivo && lead!.status !== 'optout' && etapa !== 'no_dia';
  if (clienteRecebe) {
    const r = await enviarTexto(lead!, textoLembreteCliente(a, etapa, agora), { autor: 'agente' });
    if (!r.ok) {
      const n = (ctl?.n ?? 0) + 1;
      tentativas().set(chave, { n, proxima: agora.getTime() + ESPERA_ENTRE_TENTATIVAS_MS });
      if (n < MAX_TENTATIVAS_LEMBRETE) return false; // tenta de novo no próximo ciclo
      console.error(`[agenda] desisti do lembrete ${etapa} da visita ${a.id} depois de ${n} falhas`);
    }
  }
  tentativas().delete(chave);

  const destino = destinoDaLoja(a, lead);
  if (destino && !lead?.teste) await enviarAvisoInterno(destino, textoLembreteLoja(a, etapa, agora)).catch(() => false);

  const ts = agora.toISOString();
  const lembretes = { ...a.lembretes, [etapa]: ts };
  for (const e of anterioresPendentes(a, etapa)) lembretes[e] = ts;
  updateAgendamento(a.id, { lembretes });
  if (lead && !lead.teste) addEvento({ tipo: 'lembrete_visita', leadId: lead.id, lojaSlug: a.lojaSlug, meta: { agendamentoId: a.id, etapa, iso: a.inicioEm } });
  return true;
}

/**
 * Visitas antigas (anteriores à agenda) que só existem em lead.visita ganham seu agendamento.
 * Idempotente: não recria a visita que já tem agendamento (de qualquer status) no mesmo horário.
 */
export function importarVisitasDosLeads(agora = Date.now()): number {
  let n = 0;
  const todas = listAgenda();
  for (const lead of listLeads()) {
    const iso = lead.visita.iso;
    if (!iso || lead.teste || lead.status === 'optout' || Date.parse(iso) <= agora) continue;
    if (todas.some((a) => a.leadId === lead.id && Math.abs(Date.parse(a.inicioEm) - Date.parse(iso)) < 60_000)) continue;
    addAgendamento({
      leadId: lead.id,
      telefone: lead.telefone,
      nome: lead.nome,
      lojaSlug: lead.visita.lojaSlug ?? lead.lojaSlug ?? lead.lojaSugerida ?? 'v3-automoveis',
      tipo: 'loja',
      endereco: null,
      veiculo: veiculoDoLead(lead),
      inicioEm: new Date(iso).toISOString(),
      observacoes: '',
      origem: 'agente',
      criadoPor: 'agente',
    });
    n++;
  }
  return n;
}

/** Visita criada pelo agente antes do roteamento: quando o lead ganha loja, a visita acompanha. */
function alinharLojaDasVisitasDoAgente(): void {
  for (const a of listAgenda()) {
    if (a.origem !== 'agente' || !ativo(a)) continue;
    const lead = getLead(a.leadId);
    if (lead?.roteadoEm && lead.lojaSlug && lead.lojaSlug !== a.lojaSlug) updateAgendamento(a.id, { lojaSlug: lead.lojaSlug });
  }
}

/** Chamado a cada minuto pelo tick (só na instância líder, dentro do horário comercial). Devolve quantos lembretes saíram. */
export async function executarLembretesAgenda(agora = new Date()): Promise<number> {
  importarVisitasDosLeads(agora.getTime());
  alinharLojaDasVisitasDoAgente();
  let enviados = 0;
  const limite = agora.getTime() + 48 * 3600_000;
  for (const a of listAgenda()) {
    if (a.teste || !ativo(a) || Date.parse(a.inicioEm) > limite) continue;
    const etapa = lembreteDevido(a, agora.getTime());
    if (!etapa) continue;
    if (await enviarLembrete(a, etapa, agora).catch((e) => (console.error('[agenda] lembrete', a.id, e), false))) enviados++;
  }
  return enviados;
}

/**
 * Confirmação imediata ao cliente (opcional, ao marcar pelo painel). Só dentro do horário comercial.
 * Devolve o que aconteceu, para o painel mostrar.
 */
export async function confirmarAoCliente(a: Agendamento, agora = new Date()): Promise<'enviada' | 'fora_do_horario' | 'nao_enviada'> {
  const lead = getLead(a.leadId);
  if (!lead || lead.teste || lead.status === 'optout') return 'nao_enviada';
  if (!dentroDoHorarioComercial(agora)) return 'fora_do_horario';
  const nome = a.nome ? a.nome.split(/\s+/)[0] : '';
  const texto =
    `${nome ? `Oi, ${nome}!` : 'Oi!'} Sua visita${a.veiculo ? ` para ver ${a.veiculo}` : ''} está marcada: *${quandoRelativo(a.inicioEm, agora)}* — ${LOJAS_BY_SLUG[a.lojaSlug].nome}.\n\n` +
    `${blocoLocal(a)}\n\nQualquer imprevisto, é só me avisar por aqui 😉`;
  const r = await enviarTexto(lead, texto, { autor: lead.humano ? 'humano' : 'agente' });
  return r.ok ? 'enviada' : 'nao_enviada';
}

/** Aviso à loja de que uma visita foi marcada por outra pessoa (ex.: admin marcando para a loja). */
export async function avisarLojaDaNovaVisita(a: Agendamento): Promise<boolean> {
  const lead = getLead(a.leadId);
  if (!lead || lead.teste) return false;
  const destino = destinoDaLoja(a, lead);
  if (!destino) return false;
  const texto = [
    `📅 *Visita agendada* — ${LOJAS_BY_SLUG[a.lojaSlug].nome}`,
    `🕒 ${textoQuando(a.inicioEm)} · ${a.tipo === 'externa' ? 'EXTERNA' : 'na loja'}`,
    `👤 ${a.nome || 'Cliente'} — wa.me/${a.telefone}`,
    a.veiculo ? `🚗 ${a.veiculo}` : '',
    a.tipo === 'externa' && a.endereco ? `📍 ${a.endereco}` : '',
    a.observacoes ? `📝 ${a.observacoes}` : '',
    `👉 ${FEIRAO_CONFIG.siteUrl}/admin/conversas?lead=${a.leadId}`,
  ]
    .filter(Boolean)
    .join('\n');
  return enviarAvisoInterno(destino, texto).catch(() => false);
}
