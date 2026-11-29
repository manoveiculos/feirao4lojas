'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ResponsiveSheet } from '@/components/ui/ResponsiveSheet';
import { api, Card, Kpi, usePolling } from './ui';

interface Item {
  id: string; leadId: string; nome: string; telefone: string; lojaSlug: string; lojaNome: string;
  tipo: 'loja' | 'externa'; endereco: string | null; veiculo: string; inicioEm: string; dia: string; hora: string;
  status: 'agendado' | 'confirmado' | 'compareceu' | 'nao_compareceu' | 'cancelado';
  observacoes: string; origem: 'agente' | 'painel'; atrasada: boolean;
}
interface Resp {
  hoje: string;
  periodo: Periodo;
  contagem: { hoje: number; amanha: number; semana: number; atrasadas: number; todas: number };
  itens: Item[];
}
type Periodo = 'hoje' | 'amanha' | 'semana' | 'atrasadas' | 'todas';

const LOJAS: Array<[string, string]> = [
  ['manos-veiculos', 'Manos Veículos'],
  ['nenem-autos', 'Neném Autos'],
  ['rosa-automoveis', 'Rosa Automóveis'],
  ['v3-automoveis', 'V3 Automóveis'],
];

const STATUS: Record<string, { label: string; cor: string }> = {
  agendado: { label: 'Agendado', cor: 'bg-amber-100 text-amber-800' },
  confirmado: { label: 'Confirmado', cor: 'bg-emerald-100 text-emerald-800' },
  compareceu: { label: 'Veio', cor: 'bg-indigo-100 text-indigo-800' },
  nao_compareceu: { label: 'Faltou', cor: 'bg-rose-100 text-rose-800' },
  cancelado: { label: 'Cancelado', cor: 'bg-zinc-200 text-zinc-700' },
};

const ativo = (i: Item) => i.status === 'agendado' || i.status === 'confirmado';

function rotuloDia(dia: string, hoje: string): string {
  const d = new Date(`${dia}T12:00:00Z`);
  const txt = d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', timeZone: 'UTC' });
  const amanha = new Date(`${hoje}T12:00:00Z`);
  amanha.setUTCDate(amanha.getUTCDate() + 1);
  if (dia === hoje) return `Hoje · ${txt}`;
  if (dia === amanha.toISOString().slice(0, 10)) return `Amanhã · ${txt}`;
  return txt.charAt(0).toUpperCase() + txt.slice(1);
}

export function Agenda({ admin = true, baseConversas }: { admin?: boolean; baseConversas: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const periodo = (['hoje', 'amanha', 'semana', 'atrasadas', 'todas'].includes(sp.get('periodo') ?? '') ? sp.get('periodo') : 'hoje') as Periodo;
  const loja = admin ? sp.get('loja') || '' : '';
  const [msg, setMsg] = useState('');
  const [modal, setModal] = useState<{ prefill?: Prefill } | null>(null);
  const [remarcando, setRemarcando] = useState<Item | null>(null);

  const qs = new URLSearchParams({ periodo });
  if (loja) qs.set('loja', loja);
  const { data, recarregar } = usePolling<Resp>(`/api/painel/agenda?${qs}`, 15000);

  // chega com o formulário preenchido: /agenda?novo=1&nome=…&tel=…&veiculo=…&lead=…
  const abriuPrefill = useRef(false);
  useEffect(() => {
    if (abriuPrefill.current || sp.get('novo') !== '1') return;
    abriuPrefill.current = true;
    setModal({ prefill: { nome: sp.get('nome') ?? '', telefone: sp.get('tel') ?? '', veiculo: sp.get('veiculo') ?? '', leadId: sp.get('lead') ?? '', loja: sp.get('lojaLead') ?? '' } });
    const n = new URLSearchParams(sp.toString());
    for (const k of ['novo', 'nome', 'tel', 'veiculo', 'lead', 'lojaLead']) n.delete(k);
    router.replace(n.size ? `${pathname}?${n}` : pathname, { scroll: false });
  }, [sp, pathname, router]);

  function mudar(p: Record<string, string>) {
    const n = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(p)) (v ? n.set(k, v) : n.delete(k));
    router.replace(`${pathname}?${n}`, { scroll: false });
  }

  async function atualizar(i: Item, corpo: Record<string, unknown>, ok: string) {
    const r = await api<{ erro?: string }>(`/api/painel/agenda/${i.id}`, 'PATCH', corpo);
    setMsg(r.ok ? ok : `Erro: ${r.data.erro ?? 'falha ao salvar'}`);
    void recarregar();
  }

  async function cancelar(i: Item) {
    if (!window.confirm(`Cancelar a visita de ${i.nome} (${i.hora})? Ela some da agenda e os lembretes param.`)) return;
    const r = await api<{ erro?: string }>(`/api/painel/agenda/${i.id}`, 'DELETE');
    setMsg(r.ok ? 'Visita cancelada.' : `Erro: ${r.data.erro ?? 'falha'}`);
    void recarregar();
  }

  const agora = Date.now();
  const grupos = new Map<string, Item[]>();
  for (const i of data?.itens ?? []) grupos.set(i.dia, [...(grupos.get(i.dia) ?? []), i]);
  const c = data?.contagem;

  const ABAS: Array<[Periodo, string, number | undefined]> = [
    ['hoje', 'Hoje', c?.hoje],
    ['amanha', 'Amanhã', c?.amanha],
    ['semana', 'Semana', c?.semana],
    ['atrasadas', 'Atrasadas', c?.atrasadas],
    ['todas', 'Todas', c?.todas],
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {ABAS.filter(([v]) => v !== 'todas').map(([v, l, n]) => (
          <button key={v} onClick={() => mudar({ periodo: v === 'hoje' ? '' : v })} className="text-left cursor-pointer" aria-pressed={periodo === v}>
            <Kpi label={l} valor={n ?? '—'} destaque={periodo === v} sub={v === 'atrasadas' ? 'sem "veio" ou "faltou"' : 'visitas em aberto'} />
          </button>
        ))}
      </div>

      <Card
        titulo="Agenda de visitas"
        acao={
          <button onClick={() => setModal({})} className="rounded-lg bg-orange-500 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-orange-600 cursor-pointer">
            + Nova visita
          </button>
        }
      >
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-slate-300 p-0.5" role="tablist" aria-label="Período">
            {ABAS.map(([v, l]) => (
              <button key={v} role="tab" aria-selected={periodo === v} onClick={() => mudar({ periodo: v === 'hoje' ? '' : v })}
                className={`rounded-md px-3 py-1 text-xs font-bold cursor-pointer ${periodo === v ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
                {l}
              </button>
            ))}
          </div>
          {admin && (
            <select value={loja} onChange={(e) => mudar({ loja: e.target.value })} aria-label="Filtrar por loja" className="h-8 rounded-lg border border-slate-300 px-2 text-xs font-bold">
              <option value="">Todas as lojas</option>
              {LOJAS.map(([s, n]) => <option key={s} value={s}>{n}</option>)}
            </select>
          )}
        </div>
        {msg && <p className="mb-2 text-sm font-semibold text-slate-700" role="status">{msg}</p>}

        {!data && <p className="py-6 text-center text-sm text-slate-400">Carregando…</p>}
        {data && data.itens.length === 0 && (
          <p className="py-8 text-center text-sm text-slate-400">
            {periodo === 'todas' ? 'Nenhuma visita registrada ainda.' : periodo === 'atrasadas' ? 'Nenhuma visita esperando "veio" ou "faltou". 👏' : 'Nenhuma visita neste período.'}
          </p>
        )}

        <div className="space-y-5">
          {[...grupos.entries()].map(([dia, itens]) => (
            <section key={dia}>
              <h3 className="mb-2 text-xs font-extrabold uppercase tracking-wide text-slate-500">{rotuloDia(dia, data!.hoje)}</h3>
              <ul className="space-y-2">
                {itens.map((i) => {
                  const falta = Date.parse(i.inicioEm) - agora;
                  const podeVeio = ativo(i) && falta <= 3 * 3600_000;
                  const podeFaltou = ativo(i) && falta <= 0;
                  const st = STATUS[i.status];
                  return (
                    <li key={i.id} className={`flex gap-3 rounded-xl border p-3 ${i.atrasada ? 'border-rose-300 bg-rose-50/60' : 'border-slate-200 bg-white'}`}>
                      <div className="w-16 shrink-0 text-center">
                        <div className="text-2xl font-extrabold tabular-nums leading-none text-slate-900">{i.hora}</div>
                        {i.atrasada && <div className="mt-1 text-[10px] font-bold uppercase text-rose-600">passou</div>}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Link href={`${baseConversas}?lead=${i.leadId}`} className="font-bold text-slate-900 hover:underline">{i.nome}</Link>
                          <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${st.cor}`}>{st.label}</span>
                          <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${i.tipo === 'externa' ? 'bg-sky-100 text-sky-800' : 'bg-slate-100 text-slate-700'}`}>
                            {i.tipo === 'externa' ? '🚗 Externa' : '🏬 Loja'}
                          </span>
                          {admin && <span className="text-[11px] font-semibold text-slate-500">{i.lojaNome}</span>}
                        </div>
                        <div className="mt-0.5 text-sm text-slate-700">{i.veiculo ? `🚙 ${i.veiculo}` : <span className="text-slate-400">Sem carro definido</span>}</div>
                        {i.tipo === 'externa' && i.endereco && <div className="text-xs text-slate-600">📍 {i.endereco}</div>}
                        {i.observacoes && <div className="text-xs text-slate-500">📝 {i.observacoes}</div>}
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {i.status === 'agendado' && <Botao onClick={() => void atualizar(i, { status: 'confirmado' }, 'Visita confirmada.')} cor="verde">Confirmar</Botao>}
                          {podeVeio && <Botao onClick={() => void atualizar(i, { status: 'compareceu' }, 'Marcado: veio.')} cor="verde">Veio</Botao>}
                          {podeFaltou && <Botao onClick={() => void atualizar(i, { status: 'nao_compareceu' }, 'Marcado: faltou.')} cor="vermelho">Faltou</Botao>}
                          {(ativo(i) || i.status === 'nao_compareceu') && <Botao onClick={() => setRemarcando(i)}>Remarcar</Botao>}
                          <a href={`https://wa.me/${i.telefone}`} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center rounded-lg border border-slate-300 px-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50">WhatsApp</a>
                          {ativo(i) && <Botao onClick={() => void cancelar(i)} cor="vermelho-claro">Cancelar</Botao>}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      </Card>

      {modal && (
        <NovaVisita
          admin={admin}
          hoje={data?.hoje ?? ''}
          prefill={modal.prefill}
          onFechar={() => setModal(null)}
          onSalvo={(t) => { setMsg(t); setModal(null); void recarregar(); }}
        />
      )}
      {remarcando && (
        <Remarcar
          item={remarcando}
          hoje={data?.hoje ?? ''}
          onFechar={() => setRemarcando(null)}
          onSalvo={() => { setMsg('Visita remarcada. Os lembretes voltam a valer para o novo horário.'); setRemarcando(null); void recarregar(); }}
        />
      )}
    </div>
  );
}

function Botao({ children, onClick, cor }: { children: React.ReactNode; onClick: () => void; cor?: 'verde' | 'vermelho' | 'vermelho-claro' }) {
  const estilo =
    cor === 'verde' ? 'bg-emerald-600 text-white hover:bg-emerald-700 border-transparent'
      : cor === 'vermelho' ? 'bg-rose-600 text-white hover:bg-rose-700 border-transparent'
      : cor === 'vermelho-claro' ? 'border-rose-200 text-rose-700 hover:bg-rose-50'
      : 'border-slate-300 text-slate-700 hover:bg-slate-50';
  return <button onClick={onClick} className={`h-8 rounded-lg border px-2.5 text-xs font-bold cursor-pointer ${estilo}`}>{children}</button>;
}

// ───────────────────────── Nova visita ─────────────────────────

/** `loja` = loja responsável do lead (vazio = ainda em triagem). */
interface Prefill { nome: string; telefone: string; veiculo: string; leadId: string; loja: string }
interface LeadBusca { id: string; nome: string; telefone: string; lojaSlug: string | null; lojaSugerida: string | null; roteado: boolean; carro: string }

const campo = 'mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm normal-case focus:border-orange-500 focus:outline-none';
const rotulo = 'block text-[11px] font-bold uppercase text-slate-500';

function NovaVisita({ admin, hoje, prefill, onFechar, onSalvo }: {
  admin: boolean; hoje: string; prefill?: Prefill; onFechar: () => void; onSalvo: (msg: string) => void;
}) {
  const [lead, setLead] = useState<{ id: string; nome: string; telefone: string; roteado: boolean; lojaSlug: string | null } | null>(
    prefill?.leadId ? { id: prefill.leadId, nome: prefill.nome, telefone: prefill.telefone, roteado: Boolean(prefill.loja), lojaSlug: prefill.loja || null } : null
  );
  const [busca, setBusca] = useState('');
  const [achados, setAchados] = useState<LeadBusca[]>([]);
  const [nome, setNome] = useState(prefill?.leadId ? '' : (prefill?.nome ?? ''));
  const [telefone, setTelefone] = useState(prefill?.leadId ? '' : (prefill?.telefone ?? ''));
  const [lojaSlug, setLojaSlug] = useState('');
  const [data, setData] = useState('');
  const [hora, setHora] = useState('');
  const [tipo, setTipo] = useState<'loja' | 'externa'>('loja');
  const [endereco, setEndereco] = useState('');
  const [veiculo, setVeiculo] = useState(prefill?.veiculo ?? '');
  const [obs, setObs] = useState('');
  const [confirmar, setConfirmar] = useState(true);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  // autocomplete de cliente (com pausa para não consultar a cada tecla)
  useEffect(() => {
    if (lead || busca.trim().length < 2) { setAchados([]); return; }
    const t = setTimeout(async () => {
      const r = await fetch(`/api/painel/agenda/buscar-lead?q=${encodeURIComponent(busca)}`, { cache: 'no-store' }).catch(() => null);
      if (r?.ok) setAchados(((await r.json()) as { leads: LeadBusca[] }).leads);
    }, 250);
    return () => clearTimeout(t);
  }, [busca, lead]);

  function escolher(l: LeadBusca) {
    setLead({ id: l.id, nome: l.nome, telefone: l.telefone, roteado: l.roteado, lojaSlug: l.lojaSlug });
    if (l.carro && !veiculo) setVeiculo(l.carro);
    if (!l.roteado && l.lojaSugerida) setLojaSlug(l.lojaSugerida);
    setBusca('');
    setAchados([]);
  }

  const precisaLoja = admin && (!lead || !lead.roteado);

  async function salvar() {
    setErro('');
    if (!data || !hora) return setErro('Escolha o dia e a hora.');
    if (tipo === 'externa' && endereco.trim().length < 5) return setErro('Visita externa exige o endereço.');
    if (!lead && (nome.trim().length < 2 || telefone.replace(/\D/g, '').length < 10)) return setErro('Escolha um cliente da lista ou informe nome e telefone.');
    if (precisaLoja && !lojaSlug) return setErro('Escolha a loja da visita.');
    setSalvando(true);
    const r = await api<{ erro?: string; confirmacao?: string }>('/api/painel/agenda', 'POST', {
      ...(lead ? { leadId: lead.id } : { nome: nome.trim(), telefone }),
      ...(precisaLoja ? { lojaSlug } : {}),
      data, hora, tipo,
      endereco: tipo === 'externa' ? endereco.trim() : null,
      veiculo: veiculo.trim(),
      observacoes: obs.trim(),
      confirmarCliente: confirmar,
    });
    setSalvando(false);
    if (!r.ok) return setErro(r.data.erro ?? 'Não foi possível salvar.');
    const c = r.data.confirmacao;
    onSalvo(`Visita marcada.${c === 'enviada' ? ' Confirmação enviada ao cliente no WhatsApp.' : c === 'fora_do_horario' ? ' Confirmação ao cliente não enviada (fora do horário comercial, 8h–20h).' : ''}`);
  }

  return (
    <ResponsiveSheet open onOpenChange={(o) => { if (!o) onFechar(); }} title="Nova visita" description="O cliente recebe lembretes automáticos no WhatsApp (24 h antes, de manhã e 2 h antes).">
      <div className="space-y-3 pb-4">
        <div>
          <label className={rotulo}>Cliente
            {lead ? (
              <div className="mt-1 flex items-center justify-between rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm normal-case">
                <span><b>{lead.nome || 'Sem nome'}</b> · +{lead.telefone}</span>
                <button type="button" onClick={() => setLead(null)} className="text-xs font-bold text-sky-700 cursor-pointer">trocar</button>
              </div>
            ) : (
              <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome ou telefone" className={campo} autoComplete="off" />
            )}
          </label>
          {!lead && achados.length > 0 && (
            <ul className="mt-1 divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white text-sm">
              {achados.map((l) => (
                <li key={l.id}>
                  <button type="button" onClick={() => escolher(l)} className="flex w-full items-center justify-between px-3 py-2 text-left hover:bg-slate-50 cursor-pointer">
                    <span className="font-semibold">{l.nome || 'Sem nome'}</span>
                    <span className="text-xs text-slate-500">+{l.telefone}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {!lead && (
          <div className="grid grid-cols-2 gap-2">
            <label className={rotulo}>Ou cliente novo: nome
              <input value={nome} onChange={(e) => setNome(e.target.value)} className={campo} autoComplete="off" />
            </label>
            <label className={rotulo}>Telefone
              <input value={telefone} onChange={(e) => setTelefone(e.target.value)} inputMode="tel" placeholder="47 99999-0000" className={campo} autoComplete="off" />
            </label>
          </div>
        )}

        {precisaLoja && (
          <label className={rotulo}>Loja da visita
            <select value={lojaSlug} onChange={(e) => setLojaSlug(e.target.value)} className={campo}>
              <option value="">Escolha…</option>
              {LOJAS.map(([s, n]) => <option key={s} value={s}>{n}</option>)}
            </select>
            <span className="mt-1 block text-[11px] font-normal normal-case text-slate-500">Cliente ainda sem loja: ao marcar, ele é liberado para essa loja e ela recebe o aviso.</span>
          </label>
        )}

        <div className="grid grid-cols-2 gap-2">
          <label className={rotulo}>Dia
            <input type="date" value={data} min={hoje || undefined} onChange={(e) => setData(e.target.value)} className={campo} />
          </label>
          <label className={rotulo}>Hora
            <input type="time" value={hora} onChange={(e) => setHora(e.target.value)} className={campo} />
          </label>
        </div>

        <fieldset>
          <legend className={rotulo}>Onde</legend>
          <div className="mt-1 grid grid-cols-2 gap-2">
            {([['loja', '🏬 Na loja'], ['externa', '🚗 Externa (vamos até o cliente)']] as const).map(([v, l]) => (
              <button key={v} type="button" onClick={() => setTipo(v)} aria-pressed={tipo === v}
                className={`rounded-lg border px-2 py-2 text-xs font-bold cursor-pointer ${tipo === v ? 'border-orange-500 bg-orange-50 text-orange-800' : 'border-slate-300 text-slate-600'}`}>
                {l}
              </button>
            ))}
          </div>
        </fieldset>
        {tipo === 'externa' && (
          <label className={rotulo}>Endereço
            <input value={endereco} onChange={(e) => setEndereco(e.target.value)} placeholder="Rua, número, bairro, cidade" className={campo} />
          </label>
        )}

        <label className={rotulo}>Carro de interesse
          <input value={veiculo} onChange={(e) => setVeiculo(e.target.value)} placeholder="Ex.: Onix 2022 (opcional)" className={campo} />
        </label>
        <label className={rotulo}>Observações
          <textarea value={obs} onChange={(e) => setObs(e.target.value)} rows={2} maxLength={500} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm normal-case focus:border-orange-500 focus:outline-none" />
        </label>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={confirmar} onChange={(e) => setConfirmar(e.target.checked)} className="h-4 w-4" />
          Enviar a confirmação ao cliente agora, no WhatsApp
        </label>

        {erro && <p className="text-sm font-semibold text-rose-700" role="alert">{erro}</p>}
        <button onClick={() => void salvar()} disabled={salvando} className="h-11 w-full rounded-xl bg-orange-500 text-sm font-extrabold text-white hover:bg-orange-600 disabled:opacity-50 cursor-pointer">
          {salvando ? 'Salvando…' : 'Marcar visita'}
        </button>
      </div>
    </ResponsiveSheet>
  );
}

// ───────────────────────── Remarcar ─────────────────────────

function Remarcar({ item, hoje, onFechar, onSalvo }: { item: Item; hoje: string; onFechar: () => void; onSalvo: () => void }) {
  const [data, setData] = useState(item.dia >= hoje ? item.dia : '');
  const [hora, setHora] = useState(item.hora);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  async function salvar() {
    setErro('');
    if (!data || !hora) return setErro('Escolha o dia e a hora.');
    setSalvando(true);
    const r = await api<{ erro?: string }>(`/api/painel/agenda/${item.id}`, 'PATCH', { data, hora });
    setSalvando(false);
    if (!r.ok) return setErro(r.data.erro ?? 'Não foi possível remarcar.');
    onSalvo();
  }

  return (
    <ResponsiveSheet open onOpenChange={(o) => { if (!o) onFechar(); }} title="Remarcar visita" description={`${item.nome}${item.veiculo ? ` · ${item.veiculo}` : ''}`}>
      <div className="space-y-3 pb-4">
        <div className="grid grid-cols-2 gap-2">
          <label className={rotulo}>Novo dia
            <input type="date" value={data} min={hoje || undefined} onChange={(e) => setData(e.target.value)} className={campo} />
          </label>
          <label className={rotulo}>Hora
            <input type="time" value={hora} onChange={(e) => setHora(e.target.value)} className={campo} />
          </label>
        </div>
        <p className="text-xs text-slate-500">A visita volta para "agendado" e os lembretes recomeçam para o novo horário.</p>
        {erro && <p className="text-sm font-semibold text-rose-700" role="alert">{erro}</p>}
        <button onClick={() => void salvar()} disabled={salvando} className="h-11 w-full rounded-xl bg-slate-900 text-sm font-extrabold text-white disabled:opacity-50 cursor-pointer">
          {salvando ? 'Salvando…' : 'Remarcar'}
        </button>
      </div>
    </ResponsiveSheet>
  );
}
