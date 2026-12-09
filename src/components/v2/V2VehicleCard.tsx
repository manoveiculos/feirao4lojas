'use client';

import Link from 'next/link';
import { ArrowUpRight, Camera, CheckCircle2, Sparkles } from 'lucide-react';
import { formatKmDisplay } from '@/lib/filters';
import type { Veiculo } from '@/lib/types';
import { estimateInstallment, formatBrlShort } from './v2-utils';

export function V2VehicleCard({ vehicle }: { vehicle: Veiculo }) {
  const kmLabel = formatKmDisplay(vehicle.km, vehicle.kmFormatado);
  const versaoCurta = vehicle.versao
    ? vehicle.versao.split(' ').slice(0, 3).join(' ')
    : '';
  const est = estimateInstallment(vehicle.preco, 20, 48);

  return (
    <Link
      href={`/teste-v2/carro/${encodeURIComponent(vehicle.codigo)}`}
      className="group flex flex-col bg-white transition-all duration-300"
    >
      {/* Frame fotográfico editorial uniforme — funciona com fotos reais de pátio */}
      <div className="relative aspect-[16/10] w-full overflow-hidden border border-[#090b0e]/[0.08] bg-[#f4f6f8]">
        {vehicle.fotoCapa ? (
          <img
            src={vehicle.fotoCapa}
            alt={`${vehicle.titulo} ${vehicle.anoTexto}`}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.045]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-xs text-[#5b6472]">
            Foto em atualização
          </div>
        )}

        {/* Badges limpos no topo */}
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2.5">
          <div className="flex flex-wrap gap-1.5">
            {vehicle.pronta_entrega && (
              <span className="v2-font-mono inline-flex items-center gap-1 bg-[#f97316] px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.18em] text-white shadow-sm">
                <CheckCircle2 className="h-3 w-3" />
                Pronta Entrega
              </span>
            )}
            {vehicle.km === 0 && (
              <span className="v2-font-mono inline-flex items-center gap-1 bg-[#051f29] px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.18em] text-white shadow-sm">
                <Sparkles className="h-3 w-3 text-[#f97316]" />
                0 km
              </span>
            )}
          </div>
          <span className="v2-font-mono bg-[#090b0e]/80 px-2 py-1 text-[9px] font-medium uppercase tracking-[0.16em] text-white backdrop-blur-sm">
            {vehicle.codigo}
          </span>
        </div>

        {/* Contador de fotos */}
        {vehicle.fotos.length > 1 && (
          <span className="v2-font-mono absolute bottom-2 right-2 inline-flex items-center gap-1 bg-[#090b0e]/75 px-2 py-0.5 text-[10px] text-white/95 backdrop-blur-sm">
            <Camera className="h-3 w-3" />
            {vehicle.fotos.length}
          </span>
        )}
      </div>

      {/* Micro-telemetria editorial */}
      <div className="mt-3.5 flex items-center justify-between border-b border-[#090b0e]/[0.07] pb-2.5">
        <span className="v2-font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#051f29]">
          {vehicle.lojaNome}
        </span>
        <span className="v2-font-mono text-[10px] uppercase tracking-[0.14em] text-[#5b6472]">
          {vehicle.cambio || 'Consulte'}
        </span>
      </div>

      {/* Tipografia de galeria */}
      <div className="mt-3 flex flex-1 flex-col">
        <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-[#f97316]">
          {vehicle.marca}
        </p>
        <h3 className="v2-font-display mt-0.5 line-clamp-2 text-[26px] font-bold uppercase leading-[1.03] tracking-[0.01em] text-[#090b0e] transition-colors group-hover:text-[#f97316]">
          {vehicle.modelo}{' '}
          {versaoCurta && (
            <span className="font-medium text-[#090b0e]/70">{versaoCurta}</span>
          )}
        </h3>

        {/* Régua arquitetural expansível */}
        <div className="my-3.5 h-[2px] w-9 bg-[#f97316] transition-all duration-300 group-hover:w-16" />

        {/* Especificações essenciais */}
        <div className="v2-font-mono flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#5b6472]">
          <span>{vehicle.anoTexto || 'Consulte'}</span>
          <span className="text-[#090b0e]/20">•</span>
          <span>{kmLabel}</span>
          {vehicle.combustivel && (
            <>
              <span className="text-[#090b0e]/20">•</span>
              <span>{vehicle.combustivel}</span>
            </>
          )}
        </div>

        {/* Preço + estimativa transparente de parcela + ação */}
        <div className="mt-auto pt-4">
          <div className="flex items-baseline justify-between gap-2">
            <p className="v2-font-display text-[28px] font-bold leading-none tracking-[0.02em] text-[#090b0e]">
              {vehicle.precoFormatado}
            </p>
            <span className="v2-font-mono inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#5b6472] transition group-hover:text-[#f97316]">
              Ver ficha
              <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </span>
          </div>
          {est && est.parcelaEstimada > 0 && (
            <p className="v2-font-mono mt-1.5 text-[10px] text-[#5b6472]">
              Est. 48x{' '}
              <strong className="font-semibold text-[#051f29]">
                ~{formatBrlShort(est.parcelaEstimada)}/mês
              </strong>{' '}
              <span className="text-[#5b6472]/80">• 1ª após Carnaval</span>
            </p>
          )}
        </div>
      </div>
    </Link>
  );
}
