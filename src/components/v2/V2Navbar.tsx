'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeftRight, Menu, Search, X } from 'lucide-react';
import { useLeadCapture } from '@/components/lead/LeadCaptureProvider';
import { CAMPAIGN_COPY } from '@/lib/campaign';

export function V2Navbar({ totalVeiculos }: { totalVeiculos?: number }) {
  const { abrirSimulador } = useLeadCapture();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-[#090b0e]/10 bg-white/95 backdrop-blur-md">
      {/* Barra superior limpa e responsiva */}
      <div className="bg-[#051f29] text-white">
        <div className="mx-auto flex max-w-[1380px] items-center justify-between gap-2 px-4 py-2 text-[10px] sm:px-8 sm:text-[11px] lg:px-10">
          <div className="flex min-w-0 items-center gap-2">
            <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-[#f97316]" />
            <span className="v2-font-mono truncate uppercase tracking-[0.14em] text-white/90">
              {CAMPAIGN_COPY.periodoCurto} • {CAMPAIGN_COPY.cidade}
              <span className="hidden md:inline"> • 1ª parcela só depois do Carnaval</span>
            </span>
          </div>
          <Link
            href="/"
            className="v2-font-mono inline-flex shrink-0 items-center gap-1.5 bg-white/10 px-2.5 py-0.5 text-[10px] uppercase tracking-[0.14em] text-orange-300 transition hover:bg-white/20 hover:text-white"
          >
            <ArrowLeftRight className="h-3 w-3" />
            <span>V2 → V1</span>
          </Link>
        </div>
      </div>

      {/* Navegação principal enxuta focada em conversão */}
      <div className="mx-auto flex h-16 max-w-[1380px] items-center justify-between px-4 sm:h-[72px] sm:px-8 lg:px-10">
        <Link href="/teste-v2" className="group flex items-baseline gap-2.5">
          <span className="v2-font-display text-2xl font-bold uppercase tracking-[0.06em] text-[#051f29] sm:text-3xl">
            ACELERA <span className="text-[#f97316]">V3</span>
          </span>
          <span className="v2-font-mono hidden text-[10px] uppercase tracking-[0.22em] text-[#5b6472] sm:inline">
            4 Lojas • Rio do Sul
          </span>
        </Link>

        <nav className="hidden items-center gap-7 text-xs font-semibold uppercase tracking-[0.16em] text-[#090b0e]/80 lg:flex">
          <Link href="/teste-v2/estoque" className="transition hover:text-[#f97316]">
            Estoque{typeof totalVeiculos === 'number' ? ` (${totalVeiculos})` : ''}
          </Link>
          <Link href="/teste-v2#lojas" className="transition hover:text-[#f97316]">
            4 Lojas &amp; Local
          </Link>
          <Link href="/teste-v2#simulador" className="transition hover:text-[#f97316]">
            Simular &amp; Troca
          </Link>
        </nav>

        <div className="flex items-center gap-2.5 sm:gap-3">
          <Link
            href="/teste-v2/estoque"
            aria-label="Buscar no estoque"
            className="flex h-10 w-10 items-center justify-center border border-[#090b0e]/10 text-[#090b0e] transition hover:border-[#f97316] hover:text-[#f97316]"
          >
            <Search className="h-4 w-4" />
          </Link>

          <button
            type="button"
            onClick={() => abrirSimulador({ origem: 'header' })}
            className="v2-btn-chamfer hidden bg-[#f97316] px-6 py-3 text-[11px] font-bold text-white hover:bg-[#ea580c] sm:inline-flex"
          >
            Simular crédito
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Abrir menu"
            className="flex h-10 w-10 items-center justify-center border border-[#090b0e]/10 text-[#090b0e] lg:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Menu Mobile */}
      {mobileOpen && (
        <div className="border-t border-[#090b0e]/10 bg-[#051f29] px-5 py-6 text-white lg:hidden">
          <div className="flex flex-col gap-4 text-sm font-semibold uppercase tracking-[0.16em]">
            <Link
              href="/teste-v2/estoque"
              onClick={() => setMobileOpen(false)}
              className="border-b border-white/10 pb-3 hover:text-[#f97316]"
            >
              Ver Todo o Estoque{typeof totalVeiculos === 'number' ? ` (${totalVeiculos})` : ''}
            </Link>
            <Link
              href="/teste-v2#lojas"
              onClick={() => setMobileOpen(false)}
              className="border-b border-white/10 pb-3 hover:text-[#f97316]"
            >
              4 Lojas &amp; Local do Feirão
            </Link>
            <Link
              href="/teste-v2#simulador"
              onClick={() => setMobileOpen(false)}
              className="border-b border-white/10 pb-3 hover:text-[#f97316]"
            >
              Simular Financiamento &amp; Troca
            </Link>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                abrirSimulador({ origem: 'header' });
              }}
              className="v2-btn-chamfer mt-2 w-full bg-[#f97316] px-6 py-3.5 text-center text-xs font-bold text-white"
            >
              Simular e sair rodando
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
