import type { LojaSigla, LojaSlug } from '../types';

export type LeadStatus =
  | 'novo'
  | 'em_atendimento'
  | 'qualificado'
  | 'visita_agendada'
  | 'visitou'
  | 'comprou'
  | 'perdido'
  | 'optout';

export type Temperatura = 'frio' | 'morno' | 'quente';

export interface Origem {
  /** Canal que trouxe o lead */
  canal: 'site' | 'whatsapp_direto' | 'anuncio_ctwa' | 'lista_vip' | 'saida_site' | 'reativacao' | 'outro';
  ref: string;
  sid: string;
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  utm_content: string;
  fbclid: string;
  /** Click-to-WhatsApp: id do anúncio e do clique */
  ad_id: string;
  ctwa_clid: string;
  ad_headline: string;
  /**
   * Como o lead foi ligado ao anúncio quando o WhatsApp não mandou os dados do anúncio:
   * 'horario' = chegou na mesma hora de uma conversa que a Meta contou; 'manual' = o admin ligou no painel.
   */
  atribuicao?: 'manual' | 'horario';
  /** anúncios que o admin disse que NÃO trouxeram este lead (não volta a sugerir) */
  ad_descartados?: string[];
}

export interface Perfil {
  veiculosInteresse: string[]; // códigos NA-001...
  categoria: string | null; // suv, sedan, hatch, picape...
  marca_modelo: string | null;
  orcamento: number | null; // valor total que quer pagar
  entrada: number | null;
  parcelaDesejada: number | null;
  formaPagamento: 'financiamento' | 'avista' | 'consorcio' | null;
  temTroca: boolean | null;
  trocaModelo: string | null;
  trocaAno: string | null;
  trocaKm: string | null;
  prazoCompra: 'imediato' | 'ate_7_dias' | 'ate_30_dias' | 'mais_30_dias' | null;
  nomeConfirmado: boolean;
  cidade: string | null;
  observacoes: string | null;
}

export interface Visita {
  quando: string | null; // texto amigável, ex: "terça 16/12 às 10h30"
  iso: string | null; // ISO 8601 quando o horário é exato
  confirmada: boolean;
  lojaSlug: LojaSlug | null;
}

export interface Lead {
  id: string;
  /** Somente dígitos, formato 55DDDNUMERO. Chave de identidade. */
  telefone: string;
  nome: string;
  status: LeadStatus;
  score: number; // 0-100
  temperatura: Temperatura;
  /**
   * Loja responsável (coluna loja_slug no banco = "loja_responsavel").
   * Só é preenchida pelo Agente Roteador, DEPOIS da triagem do SDR. Enquanto o lead está
   * em triagem fica null e nenhuma loja vê ou é avisada.
   */
  lojaSlug: LojaSlug | null;
  /** Pista de loja vinda da origem (ref do site, formulário de uma loja). Não dá acesso à loja. */
  lojaSugerida?: LojaSlug | null;
  /** Quando o Agente Roteador atribuiu a loja (liberou o lead no painel dela). */
  roteadoEm?: string | null;
  /** Por que/como foi roteado: veiculo | loja_escolhida | rodizio | admin | lista_espera */
  roteamentoMotivo?: string;
  /** Aviso de lista de espera enviado ao cliente e ainda sem resposta (contexto para o SDR). */
  esperaAviso?: { esperaId: string; codigo: string; ts: string } | null;
  origem: Origem;
  perfil: Perfil;
  visita: Visita;
  resumo: string; // resumo gerado pelo agente para a loja
  notas: string; // anotações humanas
  /** Agente pausado: loja assumiu a conversa */
  humano: boolean;
  humanoMotivo: string;
  agenteAtivo: boolean;
  /** Controle de follow-up */
  followupsEnviados: number;
  proximoFollowupEm: string | null;
  optoutEm: string | null;
  qualificadoEm: string | null;
  lojaNotificadaEm: string | null;
  conviteEnviadoEm: string | null;
  criadoEm: string;
  atualizadoEm: string;
  ultimaMensagemEm: string | null;
  ultimaMensagemLeadEm: string | null;
  naoLidas: number;
  totalMensagensLead: number;
  /** Lead criado pelo simulador do admin: fora de métricas e notificações. */
  teste?: boolean;
  /** Instância do servidor que gravou esta versão no banco (sincronização entre instâncias). */
  instancia?: string;
  /** Códigos de carros que o cliente RECUSOU: nunca mais citados em follow-up nem oferecidos de novo. */
  veiculosDescartados?: string[];
  /** Cliente pediu espaço ("só me chame se…", "para de insistir"): sem follow-ups. Avisos combinados (lista de espera) continuam. */
  naoPerturbar?: { em: string; motivo: string } | null;
  /** Controle de cadência: quando saiu o último follow-up e quantos já saíram no total. */
  ultimoFollowupEm?: string | null;
  followupsTotal?: number;
  /** Quando saiu o agradecimento de fim de ano (uma única vez por cliente; ver src/lib/agent/fim-de-ano.ts). */
  fimDeAnoEm?: string | null;
  /** Conversa arquivada no painel (não interessa): fora da lista padrão, sem follow-up. Volta sozinha se o cliente escrever. */
  arquivadoEm?: string | null;
  /** Cliente quer só VENDER o carro dele: fica em triagem (sem loja) para o admin decidir. Nunca roteado automaticamente. */
  somenteVendaEm?: string | null;
  /** Carro que o cliente ESCOLHEU de fato (pediu visita/simulação/vendedor ou veio do link do carro). Só ele decide a loja. */
  veiculoEscolhido?: string | null;
  /** Código do carro de outra loja já avisado ao admin (evita repetir o alerta). */
  avisoOutraLoja?: string | null;
  /** Pediu atendimento humano sem ter visto carro: o agente já perguntou qual é (pergunta uma vez só). */
  perguntouCarroHumanoEm?: string | null;
  /**
   * Cliente antigo da Manos Veículos convidado para o feirão pelo CRM da Manos (canal "reativacao").
   * Fica sempre com a Manos e, sem resposta, recebe um único lembrete.
   */
  reativacao?: { filaId: string; crmLeadUid: string; carro: string; enviadaEm: string | null } | null;
}

export type MensagemAutor = 'lead' | 'agente' | 'humano' | 'sistema';

export interface Mensagem {
  id: string;
  leadId: string;
  autor: MensagemAutor;
  texto: string;
  midias: string[];
  /** id da mensagem no WhatsApp (dedupe e eco) */
  waId: string;
  ts: string;
}

export type EventoTipo =
  | 'site_click_whatsapp'
  | 'site_form'
  | 'lead_criado'
  | 'primeira_resposta'
  | 'qualificado'
  | 'visita_agendada'
  | 'handoff_humano'
  | 'fotos_enviadas'
  | 'convite_enviado'
  | 'followup'
  | 'lembrete_visita'
  | 'optout'
  | 'lead_status'
  | 'roteado'
  | 'espera_cadastro'
  | 'espera_match'
  | 'agenda_status'
  | 'reativacao_enviada';

export interface Evento {
  id: string;
  tipo: EventoTipo;
  leadId: string | null;
  lojaSlug: LojaSlug | null;
  meta: Record<string, string | number | boolean | null>;
  ts: string;
}

/** Clique no site (sem telefone) guardado para atribuição quando a mensagem chegar. */
export interface Clique {
  sid: string;
  ref: string;
  lojaSigla: LojaSigla | null;
  origem: Origem;
  ts: string;
  usado: boolean;
  /** Texto que o site abriu no WhatsApp (sem códigos): usado para casar a 1ª mensagem com este clique. */
  mensagem?: string;
}

/** Preço por 1 milhão de tokens, em dólar. */
export interface PrecoModelo {
  entrada: number;
  saida: number;
  cacheEscrita: number;
  cacheLeitura: number;
}

/** Configuração da aba Custos (editável pelo admin). */
export interface ConfigCustos {
  cotacaoUsdBrl: number;
  precos: Record<string, PrecoModelo>;
  /** Custos mensais fixos em reais (hospedagem, Evolution, Supabase, domínio…) */
  fixos: Array<{ nome: string; valorMensalBrl: number }>;
}

/**
 * Correção manual de um carro do estoque (painel admin). Fica nas configurações, e não no
 * data/estoque.json, para sobreviver às sincronizações com os sites das lojas e aos deploys.
 */
export interface AjusteVeiculo {
  excluido?: boolean;
  titulo?: string;
  preco?: number | null;
  km?: number | null;
  anoTexto?: string;
  cambio?: string;
  combustivel?: string;
  cor?: string;
  categoria?: string;
  descricao?: string;
  fotoCapa?: string;
  fotosOcultas?: string[];
}

export interface Settings {
  /** Painel zerado: o que é anterior a esta data (ISO) foi apagado e não volta dos arquivos locais. */
  zeradoEm?: string;
  /** Por urlOriginal (o id se repete em anúncios de título longo). */
  estoqueAjustes?: Record<string, AjusteVeiculo>;
  custos?: ConfigCustos;
  agenteLigado: boolean;
  /** Mensagem proativa para quem deixa o WhatsApp no site */
  boasVindasProativas: boolean;
  followupsAtivos: boolean;
  maxFollowups: number;
  /** Horas de espera para cada follow-up; o último valor se repete até a loja atender ou o cliente não querer contato */
  followupHoras: number[];
  modelo: string;
  /** Nome da consultora virtual (ex.: "Val") */
  nomeAgente: string;
  instrucoesExtras: string;
  /** Telefones (55DDD...) que recebem aviso de lead qualificado, por loja */
  lojaTelefones: Partial<Record<LojaSlug, string>>;
  /** Telefone do gerente geral: recebe todos os qualificados */
  gerenteTelefone: string;
  scoreQualificado: number;
  atualizadoEm: string;
}

// ───────────────────────── Lista de espera ─────────────────────────

export type EsperaStatus = 'aguardando' | 'notificado' | 'em_atendimento' | 'encerrado';

/** Desejo de compra que o estoque atual não atende (tabela av3_lista_espera). */
export interface EsperaItem {
  id: string;
  leadId: string;
  telefone: string;
  nome: string;
  marca: string | null;
  modelo: string | null;
  categoria: string | null;
  anoMinimo: number | null;
  precoMaximo: number | null;
  cambio: 'automatico' | 'manual' | null;
  temTroca: boolean | null;
  observacoes: string;
  status: EsperaStatus;
  matchedVehicleId: string | null;
  matchedCodigo: string | null;
  /** IDs de veículos já avisados para este registro (anti-spam: nunca o mesmo carro duas vezes). */
  veiculosAvisados: string[];
  createdAt: string;
  notifiedAt: string | null;
  atualizadoEm: string;
  teste?: boolean;
}

/** Controle do motor de match: quais veículos já foram vistos e quais novos aguardam processamento. */
export interface EsperaControle {
  /** IDs do estoque já conhecidos (para detectar veículo novo após cada sincronização). */
  conhecidos: string[];
  /** Veículos novos detectados e ainda não cruzados (ex.: chegaram fora do horário comercial). */
  pendentes: Array<{ id: string; detectadoEm: string }>;
  ultimaVerificacao: string | null;
}

// ───────────────────────── Agenda de visitas ─────────────────────────

export type AgendaTipo = 'loja' | 'externa';
export type AgendaStatus = 'agendado' | 'confirmado' | 'compareceu' | 'nao_compareceu' | 'cancelado';
/** Lembretes automáticos de cada visita: 24h antes, manhã do dia (a partir das 8h) e 2h antes. */
export type AgendaLembrete = 'h24' | 'no_dia' | 'h2';

/** Visita marcada (tabela av3_agendamentos). Um lead pode ter várias ao longo do tempo. */
export interface Agendamento {
  id: string;
  leadId: string;
  telefone: string;
  nome: string;
  lojaSlug: LojaSlug;
  /** loja = cliente vai até a loja · externa = vendedor vai até o cliente (exige endereço) */
  tipo: AgendaTipo;
  endereco: string | null;
  /** Carro de interesse (texto livre ou "Marca Modelo Ano") */
  veiculo: string;
  /** Início, em ISO UTC (exibido sempre no horário de Brasília) */
  inicioEm: string;
  status: AgendaStatus;
  observacoes: string;
  origem: 'agente' | 'painel';
  criadoPor: string;
  /** Quando cada lembrete saiu. Ausente = ainda não enviado (a falha de envio não grava, então tenta de novo). */
  lembretes: Partial<Record<AgendaLembrete, string>>;
  criadoEm: string;
  atualizadoEm: string;
  teste?: boolean;
}

export const SETTINGS_PADRAO: Settings = {
  agenteLigado: true,
  boasVindasProativas: true,
  followupsAtivos: true,
  maxFollowups: 3,
  followupHoras: [2, 24, 72],
  modelo: 'claude-sonnet-5-5',
  nomeAgente: 'Val',
  instrucoesExtras: '',
  lojaTelefones: {},
  gerenteTelefone: '',
  scoreQualificado: 60,
  atualizadoEm: new Date(0).toISOString(),
};

export function perfilVazio(): Perfil {
  return {
    veiculosInteresse: [],
    categoria: null,
    marca_modelo: null,
    orcamento: null,
    entrada: null,
    parcelaDesejada: null,
    formaPagamento: null,
    temTroca: null,
    trocaModelo: null,
    trocaAno: null,
    trocaKm: null,
    prazoCompra: null,
    nomeConfirmado: false,
    cidade: null,
    observacoes: null,
  };
}

export function origemVazia(): Origem {
  return {
    canal: 'outro',
    ref: '',
    sid: '',
    utm_source: '',
    utm_medium: '',
    utm_campaign: '',
    utm_content: '',
    fbclid: '',
    ad_id: '',
    ctwa_clid: '',
    ad_headline: '',
  };
}
