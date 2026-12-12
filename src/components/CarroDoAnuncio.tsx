'use client';

import { useEffect, useRef, useState, type Ref } from 'react';
import { Camera, ChevronDown, ChevronRight } from 'lucide-react';
import { finalizarVisaoVeiculo, iniciarVisaoVeiculo, registrarInteracaoVeiculo } from '@/lib/acessos/cliente';
import { CAMPAIGN_COPY } from '@/lib/campaign';
import { buildVehicleWhatsappMessage, FOTO_EM_BREVE, usarFotoEmBreve } from '@/lib/config';
import { formatKmDisplay } from '@/lib/filters';
import { fotoOtimizada } from '@/lib/fotos';
import { trackViewContent } from '@/lib/tracking';
import type { Veiculo } from '@/lib/types';
import { BotaoWhatsapp } from './BotaoWhatsapp';

/**
 * Primeira tela de quem clicou num carro no anúncio (/?carro=NA-001).
 * Já vem pronta do servidor: foto, preço e WhatsApp aparecem antes de o JavaScript carregar.
 */
export function CarroDoAnuncio({
  veiculo,
  parecidos,
  encerrado,
  ctaRef,
  onWhatsapp,
  onAbrirFicha,
}: {
  veiculo: Veiculo;
  parecidos: Veiculo[];
  encerrado: boolean;
  ctaRef: Ref<HTMLDivElement>;
  onWhatsapp: () => void;
  onAbrirFicha: (v: Veiculo) => void;
}) {
  const fotos = veiculo.fotos.length ? veiculo.fotos : [FOTO_EM_BREVE];
  const [foto, setFoto] = useState(0);
  const trilho = useRef<HTMLDivElement | null>(null);

  // mesma telemetria da ficha: o carro do anúncio conta como carro visto
  useEffect(() => {
    iniciarVisaoVeiculo({ codigo: veiculo.codigo, titulo: veiculo.titulo, preco: veiculo.preco });
    registrarInteracaoVeiculo('foto', 0);
    trackViewContent(veiculo);
    return () => finalizarVisaoVeiculo();
  }, [veiculo]);

  const aoDeslizar = () => {
    const el = trilho.current;
    if (!el || !el.clientWidth) return;
    const i = Math.round(el.scrollLeft / el.clientWidth);
    if (i === foto) return;
    setFoto(i);
    registrarInteracaoVeiculo('foto', i);
  };

  const dados = [
    veiculo.anoTexto,
    formatKmDisplay(veiculo.km, veiculo.kmFormatado),
    veiculo.cambio,
    veiculo.combustivel,
    veiculo.cor,
  ].filter(Boolean);

  return (
    <section aria-label="Carro do anúncio" className="bg-white">
      <div className="mx-auto max-w-7xl md:grid md:grid-cols-2 md:gap-8 md:px-6 md:py-8">
        <div className="relative">
          <div
            ref={trilho}
            onScroll={aoDeslizar}
            className="no-scrollbar flex aspect-[16/11] snap-x snap-mandatory overflow-x-auto bg-slate-200 md:rounded-2xl"
          >
            {fotos.map((url, i) => (
              <button
                key={url}
                type="button"
                onClick={() => onAbrirFicha(veiculo)}
                aria-label={`Ampliar foto ${i + 1} de ${fotos.length}`}
                className="h-full w-full shrink-0 snap-center cursor-pointer"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={fotoOtimizada(url, 828)}
                  alt={`${veiculo.titulo} — foto ${i + 1} de ${fotos.length}`}
                  loading={i === 0 ? 'eager' : 'lazy'}
                  fetchPriority={i === 0 ? 'high' : 'auto'}
                  onError={usarFotoEmBreve}
                  className="h-full w-full object-cover"
                />
              </button>
            ))}
          </div>
          {fotos.length > 1 && (
            <span className="pointer-events-none absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-black/70 px-3 py-1 text-xs font-bold text-white">
              <Camera className="h-3.5 w-3.5" />
              {foto + 1} / {fotos.length}
            </span>
          )}
        </div>

        <div className="px-4 pb-5 pt-4 md:px-0 md:pt-0">
          <h1 className="text-xl font-black italic leading-tight text-slate-950 sm:text-3xl">{veiculo.titulo}</h1>
          <p className="mt-1 text-xs font-semibold text-slate-500 sm:text-sm">
            {veiculo.lojaNome} • {veiculo.cidade}
          </p>
          <p className="mt-2 text-3xl font-black tracking-tight text-slate-950">{veiculo.precoFormatado}</p>

          <div ref={ctaRef} className="mt-3">
            <BotaoWhatsapp
              mensagem={buildVehicleWhatsappMessage(veiculo)}
              aoClicar={onWhatsapp}
              className="min-h-[56px] w-full px-5 py-3.5 text-base"
            >
              Chamar no WhatsApp
            </BotaoWhatsapp>
          </div>

          <ul className="mt-4 flex flex-wrap gap-1.5">
            {dados.map((d) => (
              <li key={d} className="rounded-md bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700">
                {d}
              </li>
            ))}
          </ul>

          <button
            type="button"
            onClick={() => onAbrirFicha(veiculo)}
            className="mt-3 flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-[#062835] transition hover:bg-slate-50 active:scale-[0.98] cursor-pointer"
          >
            Ver todas as fotos e opcionais
            <ChevronRight className="h-4 w-4" />
          </button>

          {!encerrado && (
            <p className="mt-3 text-xs leading-relaxed text-slate-600">
              <strong className="text-orange-600">Acelera V3</strong>, 14 a 23 de dezembro em Rio do Sul/SC.
              Financiando, a 1ª parcela fica para depois do Carnaval. {CAMPAIGN_COPY.legal}
            </p>
          )}
        </div>
      </div>

      {parecidos.length > 0 && (
        <div className="border-t border-slate-200 bg-slate-50 py-5">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-black italic text-slate-950 sm:text-xl">Parecidos com este</h2>
              <a href="#estoque" className="inline-flex min-h-[44px] items-center gap-1 text-sm font-bold text-orange-600">
                Ver todos
                <ChevronDown className="h-4 w-4" />
              </a>
            </div>
            <div className="no-scrollbar -mx-4 mt-1 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 sm:mx-0 sm:px-0">
              {parecidos.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => onAbrirFicha(v)}
                  className="w-44 shrink-0 snap-start overflow-hidden rounded-xl border border-slate-200 bg-white text-left active:scale-[0.98] cursor-pointer"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={v.fotoCapa ? fotoOtimizada(v.fotoCapa, 384) : FOTO_EM_BREVE}
                    alt=""
                    loading="lazy"
                    onError={usarFotoEmBreve}
                    className="aspect-[4/3] w-full bg-slate-200 object-cover"
                  />
                  <span className="block p-2.5">
                    <span className="block truncate text-sm font-extrabold text-slate-950">{v.titulo}</span>
                    <span className="block text-xs text-slate-500">{v.anoTexto}</span>
                    <span className="mt-0.5 block text-base font-black text-slate-950">{v.precoFormatado}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
