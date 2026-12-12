'use client';

import type { ReactNode } from 'react';
import { buildWhatsappUrl } from '@/lib/config';
import { WhatsappIcon } from './WhatsappIcon';

/**
 * Botão principal de WhatsApp. É um link de verdade: em celular lento, funciona mesmo antes de o
 * JavaScript da página carregar. Com a página pronta, `aoClicar` registra o contato e abre a conversa.
 */
export function BotaoWhatsapp({
  mensagem,
  aoClicar,
  className = '',
  children,
}: {
  mensagem: string;
  aoClicar: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <a
      href={buildWhatsappUrl(mensagem)}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => {
        e.preventDefault();
        aoClicar();
      }}
      className={`relative isolate inline-flex items-center justify-center gap-2 overflow-hidden rounded-xl bg-orange-500 font-extrabold text-white shadow-lg shadow-orange-600/35 transition hover:bg-orange-600 active:scale-[0.98] ${className}`}
    >
      <span
        aria-hidden="true"
        className="shimmer-sweep pointer-events-none absolute inset-y-0 left-0 -z-10 w-1/3 bg-gradient-to-r from-transparent via-white/45 to-transparent will-change-transform"
      />
      <WhatsappIcon className="h-6 w-6 shrink-0" />
      {children}
    </a>
  );
}
