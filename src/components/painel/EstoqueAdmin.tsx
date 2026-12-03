'use client';

import { useState } from 'react';
import { api, Card, usePolling } from './ui';
import type { Veiculo } from '@/lib/types';

interface Item {
  veiculo: Veiculo;
  todasFotos: string[];
  excluido: boolean;
  editado: boolean;
}

const CAMPOS = [
  ['titulo', 'Título'],
  ['preco', 'Preço (R$, só números)'],
  ['km', 'Quilometragem (só números)'],
  ['anoTexto', 'Ano'],
  ['cambio', 'Câmbio'],
  ['combustivel', 'Combustível'],
  ['cor', 'Cor'],
  ['categoria', 'Categoria'],
] as const;

const BOTAO = 'min-h-10 rounded-lg border px-3 text-sm font-bold cursor-pointer disabled:opacity-50';

export function EstoqueAdmin() {
  const { data, carregando, erro, recarregar } = usePolling<{ itens: Item[] }>('/api/painel/estoque', 30000);
  const [busca, setBusca] = useState('');
  const [loja, setLoja] = useState('');
  const [filtro, setFiltro] = useState<'ativos' | 'sem_foto' | 'editados' | 'excluidos'>('ativos');
  const [editando, setEditando] = useState<Item | null>(null);
  const [aviso, setAviso] = useState('');

  const itens = data?.itens ?? [];
  const lojas = [...new Map(itens.map((i) => [i.veiculo.lojaSlug, i.veiculo.lojaNome]))];
  const termo = busca.trim().toLowerCase();
  const visiveis = itens.filter(({ veiculo: v, excluido, editado }) => {
    if (filtro === 'excluidos' ? !excluido : excluido) return false;
    if (filtro === 'sem_foto' && v.fotoCapa) return false;
    if (filtro === 'editados' && !editado) return false;
    if (loja && v.lojaSlug !== loja) return false;
    return !termo || `${v.codigo} ${v.titulo} ${v.anoTexto} ${v.cor}`.toLowerCase().includes(termo);
  });

  async function enviar(codigo: string, patch: object) {
    setAviso('');
    const r = await api<{ erro?: string }>(`/api/painel/estoque/${encodeURIComponent(codigo)}`, 'PATCH', patch);
    if (!r.ok) setAviso(`Não foi possível salvar: ${r.data.erro ?? 'erro'}`);
    await recarregar();
    return r.ok;
  }

  async function excluir({ veiculo: v }: Item) {
    if (!window.confirm(`Excluir ${v.codigo} · ${v.titulo} do site, do catálogo e do agente?\n\nDá para trazer de volta no filtro "Excluídos".`)) return;
    await enviar(v.codigo, { excluido: true });
  }

  return (
    <Card titulo={`Estoque · ${visiveis.length} carro(s)`}>
      <div className="mb-3 flex flex-wrap gap-2">
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por código, modelo, cor…"
          aria-label="Buscar no estoque" className="min-h-10 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-sm" />
        <select value={loja} onChange={(e) => setLoja(e.target.value)} aria-label="Loja" className="min-h-10 rounded-lg border border-slate-300 px-2 text-sm">
          <option value="">Todas as lojas</option>
          {lojas.map(([slug, nome]) => <option key={slug} value={slug}>{nome}</option>)}
        </select>
        <select value={filtro} onChange={(e) => setFiltro(e.target.value as typeof filtro)} aria-label="Situação" className="min-h-10 rounded-lg border border-slate-300 px-2 text-sm">
          <option value="ativos">No ar</option>
          <option value="sem_foto">Sem foto</option>
          <option value="editados">Editados à mão</option>
          <option value="excluidos">Excluídos</option>
        </select>
      </div>
      {(aviso || erro) && <p role="alert" className="mb-2 text-sm font-bold text-rose-700">{aviso || `Falha ao carregar: ${erro}`}</p>}
      {carregando && !data && <p className="text-sm text-slate-500">Carregando…</p>}

      <ul className="divide-y divide-slate-100">
        {visiveis.map((i) => {
          const v = i.veiculo;
          return (
            <li key={v.codigo} className="flex flex-wrap items-center gap-3 py-3">
              {v.fotoCapa ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={v.fotoCapa} alt="" loading="lazy" className="h-16 w-20 rounded-lg object-cover" />
              ) : (
                <div className="flex h-16 w-20 items-center justify-center rounded-lg bg-slate-200 text-[10px] font-bold text-slate-500">sem foto</div>
              )}
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-extrabold text-slate-900">{v.codigo} · {v.titulo}</div>
                <div className="text-xs text-slate-500">
                  {v.lojaNome} · {v.anoTexto} · {v.kmFormatado} · {v.cor} · <strong className="text-slate-800">{v.precoFormatado}</strong>
                  {i.editado && <span className="ml-1 rounded-full bg-amber-100 px-2 py-0.5 font-bold text-amber-800">editado</span>}
                </div>
                <a href={v.urlOriginal} target="_blank" rel="noreferrer" className="text-xs font-bold text-sky-700 underline">ver no site da loja</a>
              </div>
              <div className="flex gap-2">
                {i.excluido ? (
                  <button type="button" className={`${BOTAO} border-emerald-300 text-emerald-800`} onClick={() => void enviar(v.codigo, { excluido: false })}>Trazer de volta</button>
                ) : (
                  <>
                    <button type="button" className={`${BOTAO} border-slate-300 text-slate-800`} onClick={() => setEditando(i)}>Editar</button>
                    <button type="button" className={`${BOTAO} border-rose-300 text-rose-700`} onClick={() => void excluir(i)}>Excluir</button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {data && !visiveis.length && <p className="py-4 text-sm text-slate-500">Nenhum carro neste filtro.</p>}

      {editando && <Editor key={editando.veiculo.codigo} item={editando} enviar={enviar} fechar={() => setEditando(null)} />}
    </Card>
  );
}

function Editor({ item, enviar, fechar }: { item: Item; enviar: (codigo: string, patch: object) => Promise<boolean>; fechar: () => void }) {
  const v = item.veiculo;
  const inicial: Record<string, string> = {
    ...Object.fromEntries(CAMPOS.map(([k]) => [k, String(v[k] ?? '')])),
    descricao: v.descricao,
  };
  const ocultasInicial = item.todasFotos.filter((f) => !v.fotos.includes(f));
  const [form, setForm] = useState(inicial);
  const [ocultas, setOcultas] = useState(ocultasInicial);
  const [capa, setCapa] = useState(v.fotoCapa);
  const [salvando, setSalvando] = useState(false);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    // Só vai o que mudou: o resto continua acompanhando o site da loja.
    const patch: Record<string, unknown> = {};
    for (const [k, valor] of Object.entries(form)) {
      if (valor === inicial[k]) continue;
      if (k === 'preco' || k === 'km') {
        const n = valor.replace(/\D/g, '');
        patch[k] = n ? Number(n) : null;
      } else patch[k] = valor;
    }
    if (ocultas.join() !== ocultasInicial.join()) patch.fotosOcultas = ocultas;
    if (capa !== v.fotoCapa && capa) patch.fotoCapa = capa;
    if (!Object.keys(patch).length) return fechar();
    setSalvando(true);
    const ok = await enviar(v.codigo, patch);
    setSalvando(false);
    if (ok) fechar();
  }

  async function restaurar() {
    if (!window.confirm('Descartar as edições deste carro e voltar ao que está no site da loja?')) return;
    if (await enviar(v.codigo, { restaurarOriginal: true })) fechar();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={`Editar ${v.codigo}`}>
      <button type="button" aria-label="Fechar" onClick={fechar} className="absolute inset-0 bg-black/50" />
      <form onSubmit={salvar} className="relative max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-white p-4 sm:rounded-2xl">
        <h3 className="mb-3 text-base font-extrabold text-slate-900">Editar {v.codigo} · {v.lojaNome}</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          {CAMPOS.map(([k, rotulo]) => (
            <label key={k} className={`text-xs font-bold text-slate-600 ${k === 'titulo' ? 'sm:col-span-2' : ''}`}>
              {rotulo}
              <input value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} required={k !== 'preco' && k !== 'km'}
                inputMode={k === 'preco' || k === 'km' ? 'numeric' : undefined}
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal text-slate-900" />
            </label>
          ))}
          <label className="text-xs font-bold text-slate-600 sm:col-span-2">
            Descrição
            <textarea value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} rows={3}
              className="mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm font-normal text-slate-900" />
          </label>
        </div>

        <div className="mt-3 text-xs font-bold text-slate-600">Fotos ({item.todasFotos.length - ocultas.length} no ar)</div>
        {!item.todasFotos.length && <p className="text-xs text-slate-500">A loja ainda não publicou fotos deste carro.</p>}
        <ul className="mt-1 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {item.todasFotos.map((f) => {
            const oculta = ocultas.includes(f);
            return (
              <li key={f} className={`rounded-lg border-2 p-1 ${capa === f && !oculta ? 'border-orange-500' : 'border-transparent'}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f} alt="" loading="lazy" className={`aspect-[4/3] w-full rounded object-cover ${oculta ? 'opacity-25' : ''}`} />
                <div className="mt-1 flex justify-between text-[11px] font-bold">
                  <button type="button" className="cursor-pointer text-slate-700 disabled:opacity-40" disabled={oculta} onClick={() => setCapa(f)}>
                    {capa === f && !oculta ? 'Capa ✓' : 'Capa'}
                  </button>
                  <button type="button" className={`cursor-pointer ${oculta ? 'text-emerald-700' : 'text-rose-700'}`}
                    onClick={() => setOcultas(oculta ? ocultas.filter((x) => x !== f) : [...ocultas, f])}>
                    {oculta ? 'Mostrar' : 'Remover'}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>

        <div className="mt-4 flex flex-wrap justify-end gap-2">
          {item.editado && <button type="button" onClick={() => void restaurar()} className={`${BOTAO} mr-auto border-slate-300 text-slate-700`}>Voltar ao original</button>}
          <button type="button" onClick={fechar} className={`${BOTAO} border-slate-300 text-slate-700`}>Cancelar</button>
          <button type="submit" disabled={salvando} className={`${BOTAO} border-orange-500 bg-orange-500 text-white`}>{salvando ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </form>
    </div>
  );
}
