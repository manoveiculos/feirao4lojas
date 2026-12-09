'use client';

import { useState } from 'react';
import { WhatsappIcon } from '@/components/WhatsappIcon';
import type { Veiculo } from '@/lib/types';
import { V2LeadSplitModal } from './V2LeadSplitModal';

export function V2FloatingWhatsapp({ vehicle }: { vehicle?: Veiculo | null }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Falar no WhatsApp do Acelera V3"
        className="v2-wa-pulse fixed bottom-5 right-5 z-40 flex h-14 items-center gap-2.5 rounded-full bg-[#22c55e] px-5 text-white shadow-xl transition hover:scale-[1.03] hover:bg-[#16a34a]"
      >
        <WhatsappIcon className="h-6 w-6" />
        <span className="hidden text-xs font-bold uppercase tracking-[0.12em] sm:inline">
          WhatsApp
        </span>
      </button>

      <V2LeadSplitModal
        open={open}
        onClose={() => setOpen(false)}
        vehicle={vehicle}
        origin="flutuante"
        headline={vehicle ? 'FALAR SOBRE ESSE CARRO' : 'ATENDIMENTO ACELERA V3'}
        subtitle={
          vehicle
            ? `Fale agora sobre o ${vehicle.marca} ${vehicle.modelo} (${vehicle.codigo}) e simule sua entrada ou troca.`
            : 'Nossa equipe das 4 lojas responde rápido para simular seu financiamento ou avaliar seu usado.'
        }
      />
    </>
  );
}
