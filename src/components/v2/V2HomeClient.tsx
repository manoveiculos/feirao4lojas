'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { TZDate } from '@date-fns/tz';
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  MapPin,
  Search,
} from 'lucide-react';
import { useLeadCapture } from '@/components/lead/LeadCaptureProvider';
import {
  CAMPAIGN_COPY,
  CAMPAIGN_TIMEZONE,
  getCampaignState,
  getHeroTitle,
} from '@/lib/campaign';
import { FEIRAO_CONFIG, FEIRAO_LOCAL } from '@/lib/config';
import { isMoto, normalizeSearch } from '@/lib/filters';
import type { EstoqueMetadata, LojaInfo, Veiculo } from '@/lib/types';
import {
  formatUpdatedLabel,
  sortForVitrine,
  V2_PRICE_RANGES,
} from './v2-utils';
import { V2FloatingWhatsapp } from './V2FloatingWhatsapp';
import { V2Footer } from './V2Footer';
import { V2ModelNotFoundSection } from './V2ModelNotFoundSection';
import { V2Navbar } from './V2Navbar';
import { V2TradeAndSimSection } from './V2TradeAndSimSection';
import { V2VehicleCard } from './V2VehicleCard';

type QuickTab = 'destaques' | 'pronta' | 'ate80' | 'suv' | 'automatico';

export function V2HomeClient({
  veiculos,
  lojas,
  metadata,
  initialNowIso,
  initialIsSimulated,
  initialSimulationLabel,
}: {
  veiculos: Veiculo[];
  lojas: LojaInfo[];
  metadata: EstoqueMetadata;
  initialNowIso: string;
  initialIsSimulated: boolean;
  initialSimulationLabel: string | null;
}) {
  const router = useRouter();
  const { abrirSimulador } = useLeadCapture();

  // Countdown determinístico (mesmo motor da V1)
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  useEffect(() => {
    const startedAt = Date.now();
    const interval = setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const campaignState = useMemo(() => {
    const baseMs = new Date(initialNowIso).getTime();
    const currentBrt = new TZDate(baseMs + elapsedSeconds * 1000, CAMPAIGN_TIMEZONE);
    return getCampaignState(currentBrt, initialIsSimulated, initialSimulationLabel);
  }, [initialNowIso, initialIsSimulated, initialSimulationLabel, elapsedSeconds]);

  const carros = useMemo(() => veiculos.filter((v) => !isMoto(v)), [veiculos]);
  const totalPronta = useMemo(
    () => carros.filter((v) => v.pronta_entrega).length,
    [carros]
  );
  const updatedLabel = useMemo(
    () => formatUpdatedLabel(metadata.atualizadoEm),
    [metadata.atualizadoEm]
  );

  // Cascata Marca -> Modelo na Barra Flutuante
  const [marcaSel, setMarcaSel] = useState('');
  const [modeloSel, setModeloSel] = useState('');
  const [precoMaxSel, setPrecoMaxSel] = useState('');

  const marcas = useMemo(() => {
    return Array.from(new Set(veiculos.map((v) => v.marca).filter(Boolean))).sort((a, b) =>
      a.localeCompare(b, 'pt-BR')
    );
  }, [veiculos]);

  const modelosDaMarca = useMemo(() => {
    const base = marcaSel
      ? veiculos.filter((v) => v.marca === marcaSel)
      : veiculos;
    return Array.from(new Set(base.map((v) => v.modelo).filter(Boolean))).sort((a, b) =>
      a.localeCompare(b, 'pt-BR')
    );
  }, [veiculos, marcaSel]);

  function handleQuickSearch(e: React.FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (marcaSel) params.set('marca', marcaSel);
    if (modeloSel) params.set('modelo', modeloSel);
    if (precoMaxSel) params.set('preco_max', precoMaxSel);
    router.push(`/teste-v2/estoque${params.toString() ? `?${params.toString()}` : ''}`);
  }

  // Abas rápidas da vitrine da Home
  const [quickTab, setQuickTab] = useState<QuickTab>('destaques');

  const vitrine = useMemo(() => {
    let base = [...carros];
    if (quickTab === 'pronta') {
      base = base.filter((v) => v.pronta_entrega);
    } else if (quickTab === 'ate80') {
      base = base.filter((v) => v.preco !== null && v.preco <= 80000);
    } else if (quickTab === 'suv') {
      base = base.filter((v) => normalizeSearch(v.categoria).includes('suv'));
    } else if (quickTab === 'automatico') {
      base = base.filter((v) => normalizeSearch(v.cambio).includes('automatico'));
    }
    return sortForVitrine(base).slice(0, 9);
  }, [carros, quickTab]);

  const heroTitle = getHeroTitle(carros.length);

  return (
    <div className="min-h-screen bg-white text-[#090b0e]">
      <V2Navbar totalVeiculos={veiculos.length} />

      {/* ATO 1 — HERO DARK CINEMATOGRÁFICO DE ALTA URGÊNCIA */}
      <section className="relative bg-[#051f29] pb-28 pt-10 text-white sm:pb-36 sm:pt-16">
        <img
          src={FEIRAO_CONFIG.campaignImage}
          alt="Feirão Acelera V3 — 4 Lojas em Rio do Sul"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-30"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#051f29] via-[#051f29]/90 to-[#051f29]/55" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#051f29] via-transparent to-transparent" />

        <div className="relative mx-auto max-w-[1380px] px-4 sm:px-8 lg:px-10">
          <div className="grid items-end gap-10 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <div className="flex flex-wrap items-center gap-3">
                <span className="v2-font-mono inline-flex items-center gap-2 border border-[#f97316]/40 bg-[#f97316]/15 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-orange-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#f97316]" />
                  {CAMPAIGN_COPY.selo}
                </span>
                <span className="v2-font-mono text-[10px] uppercase tracking-[0.2em] text-white/70">
                  {veiculos.length} veículos reais • 4 lojas presenciais
                  {updatedLabel ? ` • Atualizado ${updatedLabel}` : ''}
                </span>
              </div>

              <h1 className="v2-font-display mt-5 text-5xl font-bold uppercase leading-[0.93] tracking-[0.01em] text-white sm:text-6xl lg:text-[76px]">
                {heroTitle}
              </h1>

              <p className="mt-4 max-w-2xl text-base leading-relaxed text-white/80 sm:text-lg">
                {CAMPAIGN_COPY.subtitulo}
              </p>

              {/* 3 Fatos verificáveis que quebram ceticismo logo na 1ª dobra */}
              <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-xs font-medium text-white/85">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#f97316]" />
                  Preço real de pátio (sem pegadinha)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#f97316]" />
                  {totalPronta > 0 ? `${totalPronta} carros a pronta entrega` : 'Documentação pronta'}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#f97316]" />
                  Avaliação do usado na hora
                </span>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => abrirSimulador({ origem: 'hero' })}
                  className="v2-btn-chamfer inline-flex items-center gap-2.5 bg-[#f97316] px-8 py-4 text-xs font-bold text-white hover:bg-[#ea580c]"
                >
                  {CAMPAIGN_COPY.ctaPrincipal}
                  <ArrowRight className="h-4 w-4" />
                </button>

                <Link
                  href="/teste-v2/estoque"
                  className="v2-btn-chamfer inline-flex items-center gap-2.5 border border-white/25 bg-white/5 px-8 py-4 text-xs font-bold text-white backdrop-blur-sm hover:border-[#f97316] hover:bg-white/10"
                >
                  Ver estoque completo ({veiculos.length})
                </Link>
              </div>
            </div>

            {/* Bloco direito: Countdown + Bancos Oficiais */}
            <div className="lg:col-span-4">
              <div className="border border-white/15 bg-[#090b0e]/70 p-6 backdrop-blur-md">
                <div className="flex items-center gap-2 text-orange-300">
                  <Clock className="h-4 w-4" />
                  <p className="v2-font-mono text-[10px] font-semibold uppercase tracking-[0.22em]">
                    {campaignState.mode === 'pre_lancamento'
                      ? 'Contagem para abertura'
                      : campaignState.mode === 'aberto'
                        ? campaignState.isLastCall
                          ? 'Últimos dias do feirão'
                          : 'Feirão acontecendo agora'
                        : 'Campanha encerrada'}
                  </p>
                </div>

                {campaignState.mode !== 'encerrado' && (
                  <div className="mt-4 grid grid-cols-4 gap-2 text-center">
                    {[
                      { label: 'Dias', value: campaignState.days },
                      { label: 'Horas', value: campaignState.hours },
                      { label: 'Min', value: campaignState.minutes },
                      { label: 'Seg', value: campaignState.seconds },
                    ].map((item) => (
                      <div key={item.label} className="border border-white/10 bg-white/5 py-2.5">
                        <p className="v2-font-display text-3xl font-bold leading-none text-white">
                          {String(item.value).padStart(2, '0')}
                        </p>
                        <p className="v2-font-mono mt-1 text-[9px] uppercase tracking-[0.18em] text-white/55">
                          {item.label}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-5 border-t border-white/10 pt-4">
                  <p className="v2-font-mono text-[10px] uppercase tracking-[0.18em] text-white/55">
                    Financiamento oficial no pátio
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-2.5">
                    {FEIRAO_CONFIG.bancosParceiros.map((banco) => (
                      <div
                        key={banco.id}
                        className="flex h-12 items-center justify-center rounded px-3"
                        style={{ backgroundColor: banco.bgColor }}
                      >
                        <img
                          src={banco.logoPath}
                          alt={banco.nome}
                          className="max-h-8 w-auto object-contain"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CARD FLUTUANTE BRANCO DE BUSCA RÁPIDA */}
      <section className="relative z-10 -mt-16 px-4 sm:px-8 lg:px-10">
        <form
          onSubmit={handleQuickSearch}
          className="mx-auto max-w-[1200px] border border-[#090b0e]/10 bg-white p-6 shadow-2xl shadow-black/10 sm:p-8"
        >
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <p className="v2-font-mono text-[10px] font-semibold uppercase tracking-[0.24em] text-[#f97316]">
              Busca Instantânea • Estoque Unificado das 4 Lojas
            </p>
            <p className="v2-font-mono text-[10px] uppercase tracking-[0.16em] text-[#5b6472]">
              {veiculos.length} veículos disponíveis agora
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-12 md:items-end">
            <div className="md:col-span-3">
              <label className="v2-font-mono block text-[10px] uppercase tracking-[0.2em] text-[#5b6472]">
                Marca
              </label>
              <select
                value={marcaSel}
                onChange={(e) => {
                  setMarcaSel(e.target.value);
                  setModeloSel('');
                }}
                className="mt-2 w-full border-b border-[#090b0e]/20 bg-transparent pb-2.5 text-sm font-semibold text-[#090b0e] focus:border-[#f97316] focus:outline-none"
              >
                <option value="">Todas as marcas</option>
                {marcas.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-4">
              <label className="v2-font-mono block text-[10px] uppercase tracking-[0.2em] text-[#5b6472]">
                Modelo
              </label>
              <select
                value={modeloSel}
                onChange={(e) => setModeloSel(e.target.value)}
                className="mt-2 w-full border-b border-[#090b0e]/20 bg-transparent pb-2.5 text-sm font-semibold text-[#090b0e] focus:border-[#f97316] focus:outline-none"
              >
                <option value="">Todos os modelos</option>
                {modelosDaMarca.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <label className="v2-font-mono block text-[10px] uppercase tracking-[0.2em] text-[#5b6472]">
                Valor máximo
              </label>
              <select
                value={precoMaxSel}
                onChange={(e) => setPrecoMaxSel(e.target.value)}
                className="mt-2 w-full border-b border-[#090b0e]/20 bg-transparent pb-2.5 text-sm font-semibold text-[#090b0e] focus:border-[#f97316] focus:outline-none"
              >
                {V2_PRICE_RANGES.map((opt) => (
                  <option key={opt.label} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <button
                type="submit"
                className="v2-btn-chamfer flex w-full items-center justify-center gap-2 bg-[#051f29] px-6 py-3.5 text-[11px] font-bold text-white hover:bg-[#f97316]"
              >
                <Search className="h-3.5 w-3.5" />
                Buscar
              </button>
            </div>
          </div>
        </form>
      </section>

      {/* FAIXA DE AUTORIDADE ARQUITETURAL (4 PILARES) */}
      <section className="mt-12 border-y border-[#090b0e]/[0.08] bg-white">
        <div className="mx-auto grid max-w-[1380px] divide-y divide-[#090b0e]/[0.08] px-4 sm:px-8 md:grid-cols-4 md:divide-x md:divide-y-0 lg:px-10">
          {[
            {
              num: '01',
              title: '1ª Parcela Pós-Carnaval',
              desc: 'Você sai dirigindo em dezembro e só começa a pagar depois do Carnaval.',
            },
            {
              num: '02',
              title: 'Pronta Entrega Real',
              desc: 'Carros revisados e com documentação pronta para transferência imediata.',
            },
            {
              num: '03',
              title: 'Seu Usado na Troca',
              desc: 'Avaliação presencial justa nas 4 lojas para facilitar sua entrada.',
            },
            {
              num: '04',
              title: '4 Lojas em 1 Endereço',
              desc: 'Manos, Neném, Rosa e V3 reunidas no Centro de Rio do Sul.',
            },
          ].map((item) => (
            <div key={item.num} className="py-6 md:px-6 md:first:pl-0 md:last:pr-0">
              <p className="v2-font-mono text-[10px] font-semibold tracking-[0.26em] text-[#f97316]">
                {item.num}
              </p>
              <h2 className="v2-font-display mt-1.5 text-xl font-bold uppercase tracking-wide text-[#090b0e]">
                {item.title}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#5b6472]">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ATO 2 — VITRINE DE DESTAQUES (STUDIO WHITE — 3 COLUNAS) */}
      <section className="bg-white py-20 sm:py-24">
        <div className="mx-auto max-w-[1380px] px-4 sm:px-8 lg:px-10">
          <div className="grid items-end gap-6 md:grid-cols-12">
            <div className="md:col-span-7">
              <p className="text-sm font-light tracking-wide text-[#5b6472] sm:text-base">
                Fotos reais, preço aberto e parcela estimada.
              </p>
              <h2 className="v2-font-display mt-1.5 text-4xl font-bold uppercase leading-[0.96] tracking-[0.01em] text-[#090b0e] sm:text-5xl lg:text-[60px]">
                DESTAQUES DO PÁTIO.
              </h2>
            </div>
            <div className="md:col-span-5">
              <p className="text-sm leading-relaxed text-[#5b6472]">
                Clique em qualquer veículo para ver todas as fotos reais, simular sua entrada na hora e falar direto com a equipe no WhatsApp.
              </p>
            </div>
          </div>

          {/* Abas rápidas de conversão */}
          <div className="mt-8 flex flex-wrap gap-2 border-b border-[#090b0e]/10 pb-5">
            {(
              [
                { id: 'destaques', label: 'Destaques' },
                { id: 'pronta', label: `Pronta Entrega${totalPronta > 0 ? ` (${totalPronta})` : ''}` },
                { id: 'ate80', label: 'Até R$ 80 mil' },
                { id: 'suv', label: 'SUVs' },
                { id: 'automatico', label: 'Automáticos' },
              ] as { id: QuickTab; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setQuickTab(tab.id)}
                className={`v2-font-mono px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.16em] transition ${
                  quickTab === tab.id
                    ? 'bg-[#051f29] text-white'
                    : 'bg-[#f4f6f8] text-[#5b6472] hover:bg-[#051f29]/10 hover:text-[#090b0e]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {vitrine.length === 0 ? (
            <div className="py-16 text-center text-sm text-[#5b6472]">
              Nenhum veículo encontrado nessa seleção rápida.{' '}
              <Link href="/teste-v2/estoque" className="font-semibold text-[#f97316] underline">
                Ver todo o estoque
              </Link>
            </div>
          ) : (
            <div className="mt-12 grid gap-x-8 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
              {vitrine.map((v) => (
                <V2VehicleCard key={v.id} vehicle={v} />
              ))}
            </div>
          )}

          <div className="mt-16 flex flex-wrap items-center justify-between gap-4 border-t border-[#090b0e]/10 pt-8">
            <p className="v2-font-mono text-xs uppercase tracking-[0.16em] text-[#5b6472]">
              Mostrando {vitrine.length} de {veiculos.length} veículos disponíveis no feirão
            </p>
            <Link
              href="/teste-v2/estoque"
              className="v2-btn-chamfer inline-flex items-center gap-2 bg-[#f97316] px-10 py-4 text-[11px] font-bold text-white hover:bg-[#ea580c]"
            >
              Ver todos os {veiculos.length} veículos
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* ATO 3 — BLOCO 4 LOJAS + ENDEREÇO ÚNICO (PETRÓLEO + ABA CHANFRADA) */}
      <section id="lojas" className="scroll-mt-20 bg-white pt-4">
        <div className="mx-auto max-w-[1380px] px-4 sm:px-8 lg:px-10">
          <div className="v2-tab-chamfer-top inline-block bg-[#051f29] px-7 py-3">
            <span className="v2-font-mono text-[10px] font-semibold uppercase tracking-[0.26em] text-[#f97316]">
              4 Lojas Reunidas • Endereço Único
            </span>
          </div>
        </div>

        <div className="bg-[#051f29] py-16 text-white sm:py-20">
          <div className="mx-auto max-w-[1380px] px-4 sm:px-8 lg:px-10">
            <div className="grid items-start gap-12 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <p className="v2-font-mono text-[10px] uppercase tracking-[0.24em] text-[#f97316]">
                  Quem está por trás do Feirão
                </p>
                <h2 className="v2-font-display mt-2 text-4xl font-bold uppercase leading-[0.96] sm:text-5xl">
                  QUATRO LOJAS, UM SÓ PÁTIO.
                </h2>
                <p className="mt-4 text-sm leading-relaxed text-white/75">
                  Em vez de rodar a cidade toda, você compara o estoque de 4 lojas tradicionais de Rio do Sul no mesmo endereço — com atendimento unificado e aprovação de crédito na hora.
                </p>

                <div className="mt-7 border border-white/15 bg-white/[0.04] p-5">
                  <div className="flex items-start gap-3">
                    <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-[#f97316]" />
                    <div>
                      <p className="v2-font-mono text-[10px] uppercase tracking-[0.2em] text-orange-300">
                        {FEIRAO_LOCAL.titulo}
                      </p>
                      <p className="mt-1 font-bold text-white">{FEIRAO_LOCAL.referencia}</p>
                      <p className="mt-0.5 text-xs text-white/70">{FEIRAO_LOCAL.endereco}</p>
                      <a
                        href={FEIRAO_LOCAL.mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="v2-font-mono mt-3 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#f97316] hover:text-orange-300"
                      >
                        Abrir rota no Google Maps
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7">
                <div className="grid gap-4 sm:grid-cols-2">
                  {lojas.map((loja) => {
                    const qtd = metadata.porLoja[loja.slug] ?? 0;
                    return (
                      <Link
                        key={loja.slug}
                        href={`/teste-v2/estoque?loja=${loja.slug}`}
                        className="group flex flex-col justify-between border border-white/10 bg-white/[0.04] p-6 transition hover:border-[#f97316]/60 hover:bg-white/[0.08]"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div
                            className={`flex h-12 items-center px-3 ${
                              loja.logoTheme === 'light' ? 'bg-white' : 'bg-white/10'
                            }`}
                          >
                            <img
                              src={loja.logo}
                              alt={loja.nome}
                              className="max-h-8 w-auto max-w-[130px] object-contain"
                            />
                          </div>
                          <span className="v2-font-mono text-xs font-semibold text-orange-300">
                            {qtd} veículos
                          </span>
                        </div>
                        <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4">
                          <span className="v2-font-display text-xl font-bold uppercase tracking-wide text-white">
                            {loja.nome}
                          </span>
                          <span className="v2-font-mono inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.16em] text-white/60 transition group-hover:text-[#f97316]">
                            Filtrar loja
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ATO 4 — BLOCO COESO SIMULADOR + TROCA V2 */}
      <V2TradeAndSimSection />

      {/* ATO 5 — FAIXA DARK "NÃO ACHOU O MODELO EXATO?" */}
      <V2ModelNotFoundSection />

      {/* ATO 6 — FOOTER PURE BLACK */}
      <V2Footer />
      <V2FloatingWhatsapp />
    </div>
  );
}
