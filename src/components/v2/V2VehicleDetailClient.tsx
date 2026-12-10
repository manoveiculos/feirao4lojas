'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Calculator,
  Check,
  CheckCircle2,
  Maximize2,
  Share2,
  ShieldCheck,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useLeadCapture } from '@/components/lead/LeadCaptureProvider';
import { WhatsappIcon } from '@/components/WhatsappIcon';
import { CAMPAIGN_COPY } from '@/lib/campaign';
import { FEIRAO_CONFIG, FOTO_EM_BREVE, getSiglaFromCodigo, usarFotoEmBreve } from '@/lib/config';
import { formatKmDisplay } from '@/lib/filters';
import { trackViewContent } from '@/lib/tracking';
import type { Veiculo } from '@/lib/types';
import { estimateInstallment, formatBrlShort } from './v2-utils';
import { V2FloatingWhatsapp } from './V2FloatingWhatsapp';
import { V2Footer } from './V2Footer';
import { V2LeadSplitModal } from './V2LeadSplitModal';
import { V2ModelNotFoundSection } from './V2ModelNotFoundSection';
import { V2Navbar } from './V2Navbar';
import { V2VehicleCard } from './V2VehicleCard';

const SECTIONS = [
  { id: 'fotos', label: 'Galeria' },
  { id: 'especificacoes', label: 'Especificações' },
  { id: 'opcionais', label: 'Opcionais' },
  { id: 'condicoes', label: 'Simular Parcela' },
];

export function V2VehicleDetailClient({
  vehicle,
  related,
  totalVeiculos,
}: {
  vehicle: Veiculo;
  related: Veiculo[];
  totalVeiculos: number;
}) {
  const { abrirSimulador } = useLeadCapture();
  const heroRef = useRef<HTMLElement | null>(null);
  const photos =
    vehicle.fotos.length > 0 ? vehicle.fotos : vehicle.fotoCapa ? [vehicle.fotoCapa] : [];

  const [activeSlide, setActiveSlide] = useState(0);
  const [activeSection, setActiveSection] = useState('fotos');
  const [heroVisible, setHeroVisible] = useState(true);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [leadModalOpen, setLeadModalOpen] = useState(false);
  const [leadModalHeadline, setLeadModalHeadline] = useState('CONFIRMAR DISPONIBILIDADE');
  const [leadModalSubtitle, setLeadModalSubtitle] = useState(
    'Fale direto com a equipe do Acelera V3 no WhatsApp e garanta a condição de 1ª parcela só depois do Carnaval.'
  );
  const [leadCustomMessage, setLeadCustomMessage] = useState<string | undefined>(undefined);
  const [ctaClicked, setCtaClicked] = useState(false);

  // Simulador interativo real-time da ficha
  const [entradaPct, setEntradaPct] = useState(20);
  const [parcelas, setParcelas] = useState<36 | 48 | 60>(48);

  const sim = useMemo(
    () => estimateInstallment(vehicle.preco, entradaPct, parcelas),
    [vehicle.preco, entradaPct, parcelas]
  );

  const kmLabel = formatKmDisplay(vehicle.km, vehicle.kmFormatado);

  // Dispara ViewContent no Meta Pixel e GA4 igual à V1
  useEffect(() => {
    trackViewContent(vehicle);
  }, [vehicle]);

  // Observa visibilidade do Hero para exibir barra fixa mobile sem duplicar CTAs
  useEffect(() => {
    const el = heroRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      ([entry]) => setHeroVisible(entry.intersectionRatio > 0.25),
      { threshold: [0, 0.25, 1] }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Scroll spy para o trilho lateral sticky
  useEffect(() => {
    const observers: IntersectionObserver[] = [];
    SECTIONS.forEach((sec) => {
      const el = document.getElementById(sec.id);
      if (!el) return;
      const obs = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) setActiveSection(sec.id);
          });
        },
        { rootMargin: '-25% 0px -60% 0px' }
      );
      obs.observe(el);
      observers.push(obs);
    });
    return () => observers.forEach((o) => o.disconnect());
  }, []);

  // Gatilho comportamental de 40 segundos (cookie de 7 dias)
  useEffect(() => {
    if (ctaClicked) return;
    if (typeof document !== 'undefined' && document.cookie.includes('av3_v2_modal_40s=true')) {
      return;
    }

    const timer = setTimeout(() => {
      if (!ctaClicked && lightboxIdx === null) {
        const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toUTCString();
        document.cookie = `av3_v2_modal_40s=true; expires=${expires}; path=/; SameSite=Lax`;
        setLeadCustomMessage(undefined);
        setLeadModalHeadline('FICOU COM ALGUMA DÚVIDA?');
        setLeadModalSubtitle(
          `Quer saber a parcela exata ou avaliar seu usado na troca pelo ${vehicle.marca} ${vehicle.modelo}? Respondemos rápido no WhatsApp.`
        );
        setLeadModalOpen(true);
      }
    }, 40000);

    return () => clearTimeout(timer);
  }, [ctaClicked, lightboxIdx, vehicle.marca, vehicle.modelo]);

  // Teclado no Lightbox
  useEffect(() => {
    if (lightboxIdx === null) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setLightboxIdx(null);
      if (e.key === 'ArrowRight' && photos.length > 0) {
        setLightboxIdx((i) => (i === null ? null : (i + 1) % photos.length));
      }
      if (e.key === 'ArrowLeft' && photos.length > 0) {
        setLightboxIdx((i) => (i === null ? null : (i - 1 + photos.length) % photos.length));
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIdx, photos.length]);

  function openLeadModal(customMsg?: string, customTitle?: string) {
    setCtaClicked(true);
    setLeadCustomMessage(customMsg);
    setLeadModalHeadline(customTitle || 'CONFIRMAR DISPONIBILIDADE');
    setLeadModalSubtitle(
      `Atendimento prioritário sobre o ${vehicle.marca} ${vehicle.modelo} (${vehicle.codigo}) com 1ª parcela só depois do Carnaval.`
    );
    setLeadModalOpen(true);
  }

  function handleOpenSimulatorDrawer() {
    setCtaClicked(true);
    abrirSimulador({
      origem: 'card',
      loja_sigla: getSiglaFromCodigo(vehicle.codigo),
      veiculo: {
        codigo: vehicle.codigo,
        modelo: vehicle.titulo,
        ano: vehicle.anoTexto,
        preco: vehicle.precoFormatado,
      },
    });
  }

  function handleSendLiveSimulation() {
    if (!sim) {
      handleOpenSimulatorDrawer();
      return;
    }
    const msg = `Olá! Simulei o ${vehicle.titulo} ${vehicle.anoTexto} (${vehicle.precoFormatado}) no Acelera V3 com entrada de ${formatBrlShort(sim.entradaValor)} (${entradaPct}%) em ${parcelas}x. Pode confirmar a taxa real no C6 Bank / Viacredi?`;
    openLeadModal(msg, 'VALIDAR MINHA SIMULAÇÃO');
  }

  async function handleShare() {
    const url = typeof window !== 'undefined' ? window.location.href : '';
    const title = `${vehicle.marca} ${vehicle.modelo} ${vehicle.anoTexto} — ${vehicle.precoFormatado}`;
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({ title, text: `${title} no Feirão Acelera V3`, url });
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(url);
        toast.success('Link do veículo copiado!');
      }
    } catch {
      // usuário cancelou compartilhamento
    }
  }

  const nextSlide = () => setActiveSlide((s) => (photos.length ? (s + 1) % photos.length : 0));
  const prevSlide = () =>
    setActiveSlide((s) => (photos.length ? (s - 1 + photos.length) % photos.length : 0));

  const specs = [
    { label: 'Ano', value: vehicle.anoTexto || 'Consulte' },
    { label: 'Quilometragem', value: kmLabel },
    { label: 'Câmbio', value: vehicle.cambio || 'Consulte' },
    { label: 'Combustível', value: vehicle.combustivel || 'Consulte' },
    { label: 'Cor', value: vehicle.cor || 'Consulte' },
    { label: 'Categoria', value: vehicle.categoria || 'Consulte' },
    { label: 'Portas', value: vehicle.portas ? `${vehicle.portas} portas` : 'Consulte' },
    { label: 'Final da Placa', value: vehicle.finalPlaca || 'Consulte' },
    { label: 'Loja Responsável', value: vehicle.lojaNome },
  ];

  return (
    <div className="min-h-screen bg-white pb-20 text-[#090b0e] lg:pb-0">
      <V2Navbar totalVeiculos={totalVeiculos} />

      {/* HERO 2 COLUNAS ABOVE-THE-FOLD (STUDIO WHITE) */}
      <section
        ref={heroRef}
        className="relative border-b border-[#090b0e]/[0.08] bg-white pb-12 pt-7 sm:pb-16 sm:pt-10"
      >
        <div className="mx-auto max-w-[1380px] px-4 sm:px-8 lg:px-10">
          <div className="flex items-center justify-between gap-4">
            <Link
              href="/teste-v2/estoque"
              className="v2-font-mono inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#5b6472] transition hover:text-[#f97316]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Voltar ao estoque
            </Link>

            <button
              type="button"
              onClick={handleShare}
              className="v2-font-mono inline-flex items-center gap-1.5 border border-[#090b0e]/15 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#051f29] transition hover:border-[#f97316] hover:text-[#f97316]"
            >
              <Share2 className="h-3.5 w-3.5" />
              Compartilhar
            </button>
          </div>

          <div className="mt-6 grid items-start gap-8 lg:grid-cols-12 lg:gap-10">
            {/* Esquerda (~45%): Identidade, Métricas, Preço e CTAs */}
            <div className="lg:col-span-5">
              <div className="flex flex-wrap items-center gap-2">
                {vehicle.pronta_entrega && (
                  <span className="v2-font-mono inline-flex items-center gap-1 bg-[#f97316] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-white">
                    <CheckCircle2 className="h-3 w-3" />
                    Pronta Entrega
                  </span>
                )}
                <span className="v2-font-mono border border-[#090b0e]/15 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#051f29]">
                  {vehicle.lojaNome}
                </span>
                <span className="v2-font-mono bg-[#f4f6f8] px-2.5 py-1 text-[10px] uppercase tracking-[0.16em] text-[#5b6472]">
                  {vehicle.codigo}
                </span>
              </div>

              <p className="mt-5 text-xs font-bold uppercase tracking-[0.3em] text-[#f97316]">
                {vehicle.marca}
              </p>
              <h1 className="v2-font-display mt-1 text-4xl font-bold uppercase leading-[0.94] tracking-[0.01em] text-[#090b0e] sm:text-5xl lg:text-[56px]">
                {vehicle.modelo}
              </h1>
              {vehicle.versao && (
                <p className="mt-2 text-sm font-medium text-[#5b6472] sm:text-base">
                  {vehicle.versao}
                </p>
              )}

              {/* 3 Métricas limpas */}
              <div className="mt-5 grid grid-cols-3 gap-4 border-y border-[#090b0e]/10 py-4">
                <div>
                  <p className="v2-font-mono text-[10px] uppercase tracking-[0.18em] text-[#5b6472]">
                    Ano
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-[#090b0e]">
                    {vehicle.anoTexto || 'Consulte'}
                  </p>
                </div>
                <div>
                  <p className="v2-font-mono text-[10px] uppercase tracking-[0.18em] text-[#5b6472]">
                    KM
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-[#090b0e]">{kmLabel}</p>
                </div>
                <div>
                  <p className="v2-font-mono text-[10px] uppercase tracking-[0.18em] text-[#5b6472]">
                    Câmbio
                  </p>
                  <p className="mt-0.5 truncate text-sm font-bold text-[#090b0e]">
                    {vehicle.cambio || 'Consulte'}
                  </p>
                </div>
              </div>

              {/* Preço Monumental + estimativa clicável */}
              <div className="mt-5">
                <p className="v2-font-mono text-[10px] uppercase tracking-[0.2em] text-[#5b6472]">
                  Valor de oferta no feirão
                </p>
                <p className="v2-font-display mt-1 text-5xl font-bold leading-none tracking-[0.02em] text-[#090b0e]">
                  {vehicle.precoFormatado}
                </p>
                {sim && sim.parcelaEstimada > 0 ? (
                  <a
                    href="#condicoes"
                    className="v2-font-mono mt-2 inline-flex items-center gap-1.5 text-xs text-[#051f29] underline decoration-[#f97316] underline-offset-4 hover:text-[#f97316]"
                  >
                    Est. {parcelas}x ~{formatBrlShort(sim.parcelaEstimada)}/mês (ajustar entrada ↓)
                  </a>
                ) : (
                  <p className="mt-1.5 text-xs font-medium text-[#f97316]">
                    1ª parcela só depois do Carnaval • Taxas C6 Bank e Viacredi
                  </p>
                )}
              </div>

              {/* CTAs de Alta Conversão */}
              <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={() => openLeadModal()}
                  className="v2-btn-chamfer flex flex-1 items-center justify-center gap-2 bg-[#f97316] px-7 py-4 text-xs font-bold text-white hover:bg-[#ea580c]"
                >
                  <WhatsappIcon className="h-4 w-4" />
                  Tenho interesse
                </button>

                <button
                  type="button"
                  onClick={handleOpenSimulatorDrawer}
                  className="v2-btn-chamfer flex items-center justify-center gap-2 bg-[#051f29] px-6 py-4 text-xs font-bold text-white hover:bg-[#082e3d]"
                >
                  <Calculator className="h-4 w-4" />
                  Simular parcela
                </button>
              </div>
            </div>

            {/* Direita (~55%): Foto Principal com Setas Diretas + Miniaturas */}
            <div className="lg:col-span-7">
              {photos.length > 0 ? (
                <>
                  <div className="group relative aspect-[16/10] w-full overflow-hidden border border-[#090b0e]/10 bg-[#f4f6f8]">
                    <img
                      src={photos[activeSlide]}
                      onError={usarFotoEmBreve}
                      alt={`${vehicle.titulo} — foto ${activeSlide + 1}`}
                      onClick={() => setLightboxIdx(activeSlide)}
                      className="h-full w-full cursor-zoom-in object-cover transition-transform duration-500 group-hover:scale-[1.015]"
                    />

                    {photos.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={prevSlide}
                          aria-label="Foto anterior"
                          className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center bg-[#090b0e]/70 text-white backdrop-blur-sm transition hover:bg-[#f97316]"
                        >
                          <ArrowLeft className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={nextSlide}
                          aria-label="Próxima foto"
                          className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center bg-[#090b0e]/70 text-white backdrop-blur-sm transition hover:bg-[#f97316]"
                        >
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => setLightboxIdx(activeSlide)}
                      className="v2-font-mono absolute bottom-3 right-3 inline-flex items-center gap-1.5 bg-[#090b0e]/80 px-3 py-1.5 text-[10px] uppercase tracking-[0.16em] text-white backdrop-blur-sm transition hover:bg-[#f97316]"
                    >
                      <Maximize2 className="h-3.5 w-3.5" />
                      Tela cheia ({activeSlide + 1}/{photos.length})
                    </button>
                  </div>

                  {photos.length > 1 && (
                    <div className="thin-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1">
                      {photos.slice(0, 12).map((src, idx) => (
                        <button
                          key={src}
                          type="button"
                          onClick={() => setActiveSlide(idx)}
                          className={`relative h-16 w-24 shrink-0 overflow-hidden border-2 transition ${
                            idx === activeSlide
                              ? 'border-[#f97316]'
                              : 'border-transparent opacity-65 hover:opacity-100'
                          }`}
                        >
                          <img
                            src={src}
                            onError={usarFotoEmBreve}
                            alt={`Miniatura ${idx + 1}`}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <img
                  src={FOTO_EM_BREVE}
                  alt={`${vehicle.titulo} — novidade chegando, fotos em breve`}
                  className="aspect-[16/10] w-full object-cover"
                />
              )}
            </div>
          </div>
        </div>
      </section>

      {/* CORPO COM TRILHO LATERAL STICKY */}
      <section className="mx-auto max-w-[1380px] px-4 py-14 sm:px-8 sm:py-16 lg:px-10">
        <div className="grid gap-12 lg:grid-cols-12">
          {/* Trilho Sticky Esquerdo */}
          <aside className="hidden lg:col-span-3 lg:block">
            <div className="sticky top-32">
              <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-[#f97316]">
                {vehicle.marca}
              </p>
              <p className="v2-font-display mt-0.5 text-2xl font-bold uppercase leading-tight text-[#090b0e]">
                {vehicle.modelo}
              </p>
              <p className="v2-font-display mt-1 text-xl font-bold text-[#051f29]">
                {vehicle.precoFormatado}
              </p>

              <nav className="mt-8 space-y-3 border-l border-[#090b0e]/10 pl-4">
                {SECTIONS.map((sec) => {
                  const isActive = activeSection === sec.id;
                  return (
                    <a
                      key={sec.id}
                      href={`#${sec.id}`}
                      className={`v2-font-mono flex items-center gap-2.5 text-[11px] uppercase tracking-[0.18em] transition ${
                        isActive
                          ? 'font-bold text-[#f97316]'
                          : 'text-[#5b6472] hover:text-[#090b0e]'
                      }`}
                    >
                      <span
                        className={`h-[1.5px] transition-all ${
                          isActive ? 'w-5 bg-[#f97316]' : 'w-0 bg-transparent'
                        }`}
                      />
                      {sec.label}
                    </a>
                  );
                })}
              </nav>

              <button
                type="button"
                onClick={() => openLeadModal()}
                className="v2-btn-chamfer mt-8 w-full bg-[#f97316] px-5 py-3.5 text-[11px] font-bold text-white hover:bg-[#ea580c]"
              >
                Solicitar contato
              </button>
            </div>
          </aside>

          {/* Conteúdo Principal à Direita */}
          <div className="space-y-16 sm:space-y-20 lg:col-span-9">
            {/* 1. GALERIA PEEK HORIZONTAL */}
            {photos.length > 0 && (
              <div id="fotos" className="scroll-mt-28">
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <p className="v2-font-mono text-[10px] uppercase tracking-[0.24em] text-[#f97316]">
                      01 • Imagens Reais do Pátio
                    </p>
                    <h2 className="v2-font-display mt-1 text-3xl font-bold uppercase text-[#090b0e] sm:text-4xl">
                      GALERIA COMPLETA
                    </h2>
                  </div>

                  {photos.length > 1 && (
                    <div className="flex items-center gap-3">
                      <span className="v2-font-mono text-xs text-[#5b6472]">
                        {activeSlide + 1} / {photos.length}
                      </span>
                      <div className="v2-btn-chamfer-sm flex overflow-hidden bg-[#f4f6f8]">
                        <button
                          type="button"
                          onClick={prevSlide}
                          aria-label="Foto anterior"
                          className="flex h-10 w-10 items-center justify-center text-[#090b0e] transition hover:bg-[#f97316] hover:text-white"
                        >
                          <ArrowLeft className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={nextSlide}
                          aria-label="Próxima foto"
                          className="flex h-10 w-10 items-center justify-center text-[#090b0e] transition hover:bg-[#f97316] hover:text-white"
                        >
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-6 grid gap-4 md:grid-cols-12">
                  <button
                    type="button"
                    onClick={() => setLightboxIdx(activeSlide)}
                    className="relative aspect-[16/10] overflow-hidden border border-[#090b0e]/10 bg-[#f4f6f8] md:col-span-9"
                  >
                    <img
                      src={photos[activeSlide]}
                      onError={usarFotoEmBreve}
                      alt={`${vehicle.titulo} — foto ${activeSlide + 1}`}
                      className="h-full w-full object-cover"
                    />
                  </button>

                  {photos.length > 1 && (
                    <button
                      type="button"
                      onClick={nextSlide}
                      className="relative hidden aspect-[16/10] overflow-hidden border border-[#090b0e]/10 bg-[#f4f6f8] opacity-75 transition hover:opacity-100 md:col-span-3 md:block md:aspect-auto"
                    >
                      <img
                        src={photos[(activeSlide + 1) % photos.length]}
                        onError={usarFotoEmBreve}
                        alt="Próxima foto"
                        className="h-full w-full object-cover"
                      />
                      <span className="v2-font-mono absolute bottom-3 left-3 bg-[#090b0e]/80 px-2.5 py-1 text-[9px] uppercase tracking-[0.16em] text-white">
                        Próxima →
                      </span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* 2. ESPECIFICAÇÕES EM GRADE 3x3 */}
            <div id="especificacoes" className="scroll-mt-28">
              <p className="v2-font-mono text-[10px] uppercase tracking-[0.24em] text-[#f97316]">
                02 • Ficha Técnica
              </p>
              <h2 className="v2-font-display mt-1 text-3xl font-bold uppercase text-[#090b0e] sm:text-4xl">
                ESPECIFICAÇÕES DO VEÍCULO
              </h2>

              <div className="mt-6 grid grid-cols-2 gap-px border border-[#090b0e]/10 bg-[#090b0e]/10 sm:grid-cols-3">
                {specs.map((item) => (
                  <div key={item.label} className="bg-white p-5">
                    <p className="v2-font-mono text-[10px] uppercase tracking-[0.18em] text-[#5b6472]">
                      {item.label}
                    </p>
                    <p className="mt-1.5 text-sm font-bold text-[#090b0e] sm:text-base">
                      {item.value}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* 3. OPCIONAIS & DESCRIÇÃO */}
            <div id="opcionais" className="scroll-mt-28">
              <p className="v2-font-mono text-[10px] uppercase tracking-[0.24em] text-[#f97316]">
                03 • Equipamentos e Detalhes
              </p>
              <h2 className="v2-font-display mt-1 text-3xl font-bold uppercase text-[#090b0e] sm:text-4xl">
                OPCIONAIS E OBSERVAÇÕES
              </h2>

              {vehicle.descricao && (
                <p className="mt-4 max-w-3xl text-sm leading-relaxed text-[#5b6472]">
                  {vehicle.descricao}
                </p>
              )}

              {vehicle.opcionais.length > 0 ? (
                <ul className="mt-6 grid gap-x-6 gap-y-3 border-t border-[#090b0e]/10 pt-6 sm:grid-cols-2 lg:grid-cols-3">
                  {vehicle.opcionais.map((op) => (
                    <li
                      key={op}
                      className="flex items-center gap-2.5 text-sm text-[#090b0e]/85"
                    >
                      <Check className="h-4 w-4 shrink-0 text-[#f97316]" />
                      <span>{op}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-4 text-sm text-[#5b6472]">
                  Consulte a lista completa de equipamentos com nossa equipe pelo WhatsApp.
                </p>
              )}
            </div>

            {/* 4. SIMULADOR INTERATIVO REAL-TIME DESTE VEÍCULO */}
            <div
              id="condicoes"
              className="scroll-mt-28 bg-[#051f29] p-6 text-white sm:p-10"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="v2-font-mono text-[10px] uppercase tracking-[0.24em] text-[#f97316]">
                    04 • Simulação Transparente
                  </p>
                  <h2 className="v2-font-display mt-1 text-3xl font-bold uppercase sm:text-4xl">
                    SIMULE A PARCELA DESTE CARRO
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  {FEIRAO_CONFIG.bancosParceiros.map((banco) => (
                    <div
                      key={banco.id}
                      className="flex h-10 items-center justify-center rounded px-3"
                      style={{ backgroundColor: banco.bgColor }}
                    >
                      <img
                        src={banco.logoPath}
                        alt={banco.nome}
                        className="max-h-6 w-auto object-contain"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {sim ? (
                <div className="mt-7 grid gap-8 md:grid-cols-12 md:items-center">
                  <div className="space-y-6 md:col-span-7">
                    {/* Slider de entrada */}
                    <div>
                      <div className="flex items-baseline justify-between">
                        <label
                          htmlFor="v2-entrada-slider"
                          className="v2-font-mono text-[10px] uppercase tracking-[0.2em] text-white/65"
                        >
                          Entrada ou carro na troca ({entradaPct}%)
                        </label>
                        <span className="v2-font-display text-2xl font-bold text-orange-300">
                          {formatBrlShort(sim.entradaValor)}
                        </span>
                      </div>
                      <input
                        id="v2-entrada-slider"
                        type="range"
                        min={0}
                        max={60}
                        step={5}
                        value={entradaPct}
                        onChange={(e) => setEntradaPct(Number(e.target.value))}
                        className="mt-3 w-full cursor-pointer accent-[#f97316]"
                      />
                      <div className="v2-font-mono mt-1 flex justify-between text-[10px] text-white/45">
                        <span>Sem entrada</span>
                        <span>30%</span>
                        <span>60%</span>
                      </div>
                    </div>

                    {/* Seletor de parcelas */}
                    <div>
                      <p className="v2-font-mono text-[10px] uppercase tracking-[0.2em] text-white/65">
                        Prazo desejado
                      </p>
                      <div className="mt-2.5 grid grid-cols-3 gap-2">
                        {([36, 48, 60] as const).map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setParcelas(p)}
                            className={`v2-font-mono py-2.5 text-xs font-bold uppercase tracking-[0.14em] transition ${
                              parcelas === p
                                ? 'bg-[#f97316] text-white'
                                : 'border border-white/15 bg-white/5 text-white/75 hover:text-white'
                            }`}
                          >
                            {p}x
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Resultado da estimativa */}
                  <div className="border border-white/15 bg-[#090b0e]/60 p-6 md:col-span-5">
                    <p className="v2-font-mono text-[10px] uppercase tracking-[0.2em] text-white/60">
                      Parcela estimada ({parcelas}x)
                    </p>
                    <p className="v2-font-display mt-1 text-4xl font-bold text-white sm:text-5xl">
                      ~{formatBrlShort(sim.parcelaEstimada)}
                      <span className="text-lg font-medium text-white/60">/mês</span>
                    </p>
                    <p className="v2-font-mono mt-2 text-[11px] text-orange-300">
                      1ª parcela só depois do Carnaval
                    </p>
                    <p className="mt-2 text-[11px] text-white/55">
                      Financiado: {formatBrlShort(sim.valorFinanciado)}
                    </p>

                    <button
                      type="button"
                      onClick={handleSendLiveSimulation}
                      className="v2-btn-chamfer mt-5 flex w-full items-center justify-center gap-2 bg-[#f97316] px-6 py-4 text-[11px] font-bold text-white hover:bg-[#ea580c]"
                    >
                      <WhatsappIcon className="h-4 w-4" />
                      Validar taxa real no WhatsApp
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-6">
                  <button
                    type="button"
                    onClick={handleOpenSimulatorDrawer}
                    className="v2-btn-chamfer inline-flex items-center gap-2 bg-[#f97316] px-8 py-4 text-xs font-bold text-white hover:bg-[#ea580c]"
                  >
                    <Calculator className="h-4 w-4" />
                    Solicitar simulação deste veículo
                  </button>
                </div>
              )}

              <p className="mt-6 flex items-start gap-2 border-t border-white/10 pt-4 text-[11px] leading-relaxed text-white/50">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#f97316]" />
                <span>
                  Valores acima são estimativas de referência. {CAMPAIGN_COPY.legal}
                </span>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* VEÍCULOS RELACIONADOS */}
      {related.length > 0 && (
        <section className="border-t border-[#090b0e]/10 bg-white py-20">
          <div className="mx-auto max-w-[1380px] px-4 sm:px-8 lg:px-10">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-sm font-light text-[#5b6472]">Outras opções parecidas.</p>
                <h2 className="v2-font-display mt-1 text-4xl font-bold uppercase leading-none text-[#090b0e] sm:text-5xl">
                  VEJA OUTROS MODELOS.
                </h2>
              </div>
              <Link
                href="/teste-v2/estoque"
                className="v2-btn-chamfer bg-[#051f29] px-7 py-3.5 text-[11px] font-bold text-white hover:bg-[#f97316]"
              >
                Ver todo o estoque
              </Link>
            </div>

            <div className="mt-12 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((v) => (
                <V2VehicleCard key={v.id} vehicle={v} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* BARRA FIXA INFERIOR MOBILE (aparece quando o Hero sai da tela) */}
      {!heroVisible && (
        <div className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-[#090b0e]/15 bg-white/95 px-4 py-3 shadow-2xl backdrop-blur-md lg:hidden">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-[10px] font-bold uppercase tracking-[0.16em] text-[#5b6472]">
                {vehicle.marca} {vehicle.modelo}
              </p>
              <p className="v2-font-display text-2xl font-bold leading-none text-[#090b0e]">
                {vehicle.precoFormatado}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={handleOpenSimulatorDrawer}
                className="border border-[#051f29] px-3.5 py-2.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#051f29]"
              >
                Simular
              </button>
              <button
                type="button"
                onClick={() => openLeadModal()}
                className="v2-btn-chamfer-sm inline-flex items-center gap-1.5 bg-[#f97316] px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.12em] text-white"
              >
                <WhatsappIcon className="h-3.5 w-3.5" />
                Interesse
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox Fullscreen */}
      {lightboxIdx !== null && photos[lightboxIdx] && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 p-4"
          onClick={() => setLightboxIdx(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxIdx(null)}
            aria-label="Fechar galeria"
            className="absolute right-5 top-5 flex h-11 w-11 items-center justify-center bg-white/10 text-white transition hover:bg-[#f97316]"
          >
            <X className="h-5 w-5" />
          </button>

          {photos.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIdx((lightboxIdx - 1 + photos.length) % photos.length);
                }}
                aria-label="Foto anterior"
                className="absolute left-4 top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center bg-white/10 text-white transition hover:bg-[#f97316]"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIdx((lightboxIdx + 1) % photos.length);
                }}
                aria-label="Próxima foto"
                className="absolute right-4 top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center bg-white/10 text-white transition hover:bg-[#f97316]"
              >
                <ArrowRight className="h-5 w-5" />
              </button>
            </>
          )}

          <div
            className="flex max-h-[88vh] max-w-6xl flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={photos[lightboxIdx]}
              onError={usarFotoEmBreve}
              alt={`${vehicle.titulo} — foto ${lightboxIdx + 1}`}
              className="max-h-[82vh] w-auto max-w-full object-contain"
            />
            <p className="v2-font-mono mt-3 text-xs uppercase tracking-[0.2em] text-white/70">
              {lightboxIdx + 1} / {photos.length} • {vehicle.titulo}
            </p>
          </div>
        </div>
      )}

      <V2LeadSplitModal
        open={leadModalOpen}
        onClose={() => setLeadModalOpen(false)}
        vehicle={vehicle}
        headline={leadModalHeadline}
        subtitle={leadModalSubtitle}
        customMessage={leadCustomMessage}
        origin="card"
      />

      <V2ModelNotFoundSection />
      <V2Footer />

      {/* No desktop mostra o WhatsApp flutuante; no mobile a Barra Fixa assume */}
      <div className="hidden lg:block">
        <V2FloatingWhatsapp vehicle={vehicle} />
      </div>
    </div>
  );
}
