'use client';

import Link from 'next/link';
import { Fragment, useState } from 'react';
import { Card, Kpi, TempBadge, api, brl, hora, usePolling } from './ui';

interface Ads {
  configurado: boolean; erro?: string; periodo: string; atualizadoEm: string;
  campanhas: Array<{
    campanhaId: string; campanha: string; gasto: number; impressoes: number; cliques: number; ctr: number; cpc: number;
    conversasMeta: number; leads: number; qualificados: number; visitas: number; cpl: number | null; cpq: number | null;
    ativa: boolean; cliquesLink: number; visitasSite: number;
    anuncios: Array<{ adId: string; nome: string; ativo: boolean; gasto: number; leads: number; qualificados: number }>;
  }>;
  contatos: Contato[];
  provaveis: Array<Contato & { adId: string }>;
  conversas: { meta: number; identificadas: number; provaveis: number };
  totais: { gasto: number; leads: number; qualificados: number; visitas: number; cpl: number | null; cpq: number | null };
  semAtribuicao: { leads: number; qualificados: number };
}
interface Contato { id: string; nome: string; telefone: string; campanha: string; anuncio: string; temperatura: string; score: number; qualificado: boolean; criadoEm: string; manual?: boolean }
interface Status { urls: { feedMeta: string; feedMetaVeiculos: string; feedMetaCsv: string; webhookEvolution: string; webhookMeta: string } }

const PERIODOS: Array<[string, string]> = [
  ['today', 'Hoje'], ['yesterday', 'Ontem'], ['last_7d', '7 dias'], ['last_14d', '14 dias'], ['last_30d', '30 dias'], ['maximum', 'Tudo'],
];

export function AdsPanel({ admin = true }: { admin?: boolean } = {}) {
  const [periodo, setPeriodo] = useState('last_7d');
  const { data: a, erro, recarregar } = usePolling<Ads>(`/api/admin/ads?periodo=${periodo}`, 30000);
  const [salvando, setSalvando] = useState<string | null>(null);

  async function decidir(l: Contato & { adId: string }, acao: 'confirmar' | 'descartar') {
    setSalvando(l.id);
    const r = await api<{ erro?: string }>(`/api/painel/leads/${l.id}`, 'PATCH', { anuncio: { acao, adId: l.adId, titulo: l.anuncio } });
    setSalvando(null);
    if (!r.ok) alert(r.data?.erro || 'Não foi possível salvar.');
    await recarregar();
  }
  const { data: st } = usePolling<Status>(admin ? '/api/admin/status' : null, 600000);
  const [aberta, setAberta] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {PERIODOS.map(([v, l]) => (
          <button key={v} onClick={() => setPeriodo(v)}
            className={`rounded-full px-3 py-1.5 text-xs font-bold cursor-pointer ${periodo === v ? 'bg-orange-500 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100'}`}>{l}</button>
        ))}
        <span className="ml-auto text-xs text-slate-500">Atualiza a cada 30 s</span>
      </div>

      {a && !a.configurado && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <b>Meta Ads não conectado.</b> Defina <code>META_ADS_TOKEN</code> e <code>META_AD_ACCOUNT_ID</code> no ambiente para ver gasto,
          cliques e custo por lead qualificado aqui. Enquanto isso, os leads já aparecem por UTM/anúncio.
        </div>
      )}
      {a?.erro && <div className="rounded-2xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-800">Erro na Meta: {a.erro}</div>}
      {erro && <p className="text-sm text-rose-600">Falha ao carregar: {erro}</p>}

      {a && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <Kpi label="Investido" valor={brl(a.totais.gasto)} />
            <Kpi label="Leads dos anúncios" valor={a.totais.leads} sub={`CPL ${brl(a.totais.cpl)}`} />
            <Kpi label="Qualificados" valor={a.totais.qualificados} sub={`CPQ ${brl(a.totais.cpq)}`} destaque />
            <Kpi label="Visitas agendadas" valor={a.totais.visitas} />
            <Kpi label="Fora dos anúncios" valor={a.semAtribuicao.leads} sub="não entram no custo" />
          </div>

          {a.configurado && (a.conversas.meta > 0 || a.conversas.identificadas > 0) && (
            <div className={`rounded-2xl border p-4 text-sm ${a.conversas.meta > a.conversas.identificadas ? 'border-amber-300 bg-amber-50 text-amber-900' : 'border-emerald-200 bg-emerald-50 text-emerald-900'}`}>
              <b>Conversas no WhatsApp pelos anúncios:</b> a Meta conta <b>{a.conversas.meta}</b> · chegaram com o anúncio identificado <b>{a.conversas.identificadas}</b>
              {a.conversas.provaveis > 0 && <> · prováveis pelo horário <b>{a.conversas.provaveis}</b></>}
              {a.conversas.meta > a.conversas.identificadas && (
                <p className="mt-1 text-xs">
                  A diferença é de quem chamou sem usar a mensagem pronta do anúncio (ou chamou depois de ver o anúncio): o WhatsApp não manda de qual anúncio veio.
                  {admin && a.conversas.provaveis > 0 && ' Confira os prováveis em "Quem veio dos anúncios".'}
                </p>
              )}
            </div>
          )}

          <Card titulo="Campanhas">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-sm">
                <thead className="text-left text-[11px] uppercase text-slate-500">
                  <tr><th className="py-1">Campanha</th><th>Gasto</th><th>Cliques no link</th><th>Visitas ao site</th><th>Conversas</th><th>Leads</th><th>Qualif.</th><th title="Leads ÷ cliques no link">Conversão</th><th>CPL</th><th>CPQ</th></tr>
                </thead>
                <tbody>
                  {a.campanhas.length === 0 && <tr><td colSpan={10} className="py-4 text-slate-400">Nenhuma campanha ativa ou com gasto no período.</td></tr>}
                  {a.campanhas.map((c) => (
                    <Fragment key={c.campanhaId}>
                      <tr onClick={() => setAberta(aberta === c.campanhaId ? null : c.campanhaId)} className="cursor-pointer border-t border-slate-100 hover:bg-slate-50">
                        <td className="max-w-[18rem] py-2 font-semibold">
                          {aberta === c.campanhaId ? '▾' : '▸'} {c.campanha}
                          <span className={`ml-2 rounded-full px-2 text-[10px] font-bold ${c.ativa ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'}`}>{c.ativa ? 'ativa' : 'pausada'}</span>
                        </td>
                        <td className="tabular-nums">{brl(c.gasto)}</td>
                        <td className="tabular-nums">{c.cliquesLink}</td>
                        <td className="tabular-nums">{c.visitasSite}</td>
                        <td className="tabular-nums">{c.conversasMeta}</td>
                        <td className="tabular-nums">{c.leads}</td>
                        <td className="tabular-nums font-bold text-emerald-700">{c.qualificados}</td>
                        <td className="tabular-nums">{c.cliquesLink ? `${((c.leads / c.cliquesLink) * 100).toFixed(1)}%` : '—'}</td>
                        <td className="tabular-nums">{brl(c.cpl)}</td>
                        <td className="tabular-nums font-bold">{brl(c.cpq)}</td>
                      </tr>
                      {aberta === c.campanhaId && c.anuncios.map((ad) => (
                        <tr key={ad.adId} className="bg-slate-50 text-xs text-slate-600">
                          <td className="max-w-[18rem] truncate py-1.5 pl-6" title={ad.nome}>{ad.nome}{!ad.ativo && ' (pausado)'}</td>
                          <td className="tabular-nums">{brl(ad.gasto)}</td><td colSpan={3} />
                          <td className="tabular-nums">{ad.leads}</td><td className="tabular-nums">{ad.qualificados}</td><td />
                          <td className="tabular-nums">{ad.leads ? brl(ad.gasto / ad.leads) : '—'}</td>
                          <td className="tabular-nums">{ad.qualificados ? brl(ad.gasto / ad.qualificados) : '—'}</td>
                        </tr>
                      ))}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-slate-500">
              <b>CPL</b> = gasto ÷ leads reais no nosso CRM. <b>CPQ</b> = gasto ÷ leads qualificados pelo agente. Leads são ligados à campanha
              pelo anúncio click-to-WhatsApp ou pelo <code>utm_campaign</code> (use o ID ou o nome exato da campanha).
            </p>
          </Card>

          {admin && (
            <Card titulo="Quem veio dos anúncios">
              {a.provaveis.length > 0 && (
                <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 p-3">
                  <p className="text-xs font-bold uppercase text-amber-900">Prováveis — chegaram na mesma hora de uma conversa do anúncio, sem os dados do anúncio</p>
                  <ul className="mt-1 divide-y divide-amber-100">
                    {a.provaveis.map((l) => (
                      <li key={l.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
                        <b>{l.nome || `+${l.telefone}`}</b>
                        <TempBadge t={l.temperatura} score={l.score} />
                        <span className="min-w-0 flex-1 text-xs text-slate-600">provável: {l.campanha} · anúncio &quot;{l.anuncio}&quot; · {hora(l.criadoEm)}</span>
                        <button disabled={salvando === l.id} onClick={() => decidir(l, 'confirmar')}
                          className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer">Confirmar</button>
                        <button disabled={salvando === l.id} onClick={() => decidir(l, 'descartar')}
                          className="rounded-lg bg-white px-3 py-1 text-xs font-bold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-100 disabled:opacity-50 cursor-pointer">Não é</button>
                        <Link href={`/admin/conversas?lead=${l.id}`} className="rounded-lg bg-orange-500 px-3 py-1 text-xs font-bold text-white hover:bg-orange-600">Conversa</Link>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-1 text-[11px] text-amber-800">Só entram nos números das campanhas depois de confirmados.</p>
                </div>
              )}
              {a.contatos.length === 0 && <p className="text-sm text-slate-400">Nenhum lead de anúncio no período.</p>}
              <ul className="divide-y divide-slate-100">
                {a.contatos.map((l) => (
                  <li key={l.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
                    <b>{l.nome || `+${l.telefone}`}</b>
                    <TempBadge t={l.temperatura} score={l.score} />
                    {l.qualificado && <span className="text-xs font-bold text-emerald-700">✓ qualificado</span>}
                    <span className="min-w-0 flex-1 text-xs text-slate-500">{l.campanha}{l.anuncio && ` · anúncio "${l.anuncio}"`} · {hora(l.criadoEm)}{l.manual && ' · confirmado no painel'}</span>
                    <Link href={`/admin/conversas?lead=${l.id}`} className="rounded-lg bg-orange-500 px-3 py-1 text-xs font-bold text-white hover:bg-orange-600">Conversa</Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}

      {admin && (
      <Card titulo="Estoque integrado ao catálogo da Meta">
        <p className="text-sm text-slate-600">
          Feed com todos os carros (foto, preço, km, loja) que atualiza sozinho a cada hora. Cadastre no Gerenciador de Comércio → Catálogo →
          Fontes de dados → <i>Feed agendado</i> (XML, a cada hora). Os grupos <code>custom_label_0..4</code> já separam por loja,
          categoria, faixa de preço, pronta entrega e ano — prontos para conjuntos de produtos.
        </p>
        {([
          ['XML — catálogo de comércio (padrão)', st?.urls.feedMeta],
          ['XML — catálogo de veículos (anúncios automotivos)', st?.urls.feedMetaVeiculos],
          ['CSV (alternativo)', st?.urls.feedMetaCsv],
        ] as const).map(([rotulo, url]) => (
          <label key={rotulo} className="mt-3 block text-[11px] font-bold uppercase text-slate-500">{rotulo}
            <input readOnly value={url ?? ''} onFocus={(e) => e.target.select()}
              className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 font-mono text-xs normal-case" />
          </label>
        ))}
        <p className="mt-2 text-xs text-slate-500">
          Cada anúncio leva para <code>/?carro=CÓDIGO</code> (abre a ficha do carro) com UTMs do catálogo. Para campanhas click-to-WhatsApp,
          o agente recebe o ID do anúncio automaticamente.
        </p>
      </Card>
      )}
    </div>
  );
}
