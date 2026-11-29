'use client';

import Link from 'next/link';
import { usePolling } from './ui';

/** Faixa no topo da visão geral: "Você tem N visita(s) hoje". Some quando não há nenhuma (nem atrasada). */
export function AgendaStrip({ hrefAgenda }: { hrefAgenda: string }) {
  const { data } = usePolling<{ contagem: { hoje: number; atrasadas: number } }>('/api/painel/agenda?periodo=hoje', 60_000);
  const hoje = data?.contagem.hoje ?? 0;
  const atrasadas = data?.contagem.atrasadas ?? 0;
  if (!hoje && !atrasadas) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm">
      <div className="font-bold text-rose-900">
        📅 {hoje > 0 ? `Você tem ${hoje} visita${hoje > 1 ? 's' : ''} hoje` : 'Nenhuma visita pendente hoje'}
        {atrasadas > 0 && <span className="ml-2 font-semibold text-rose-700">· {atrasadas} esperando "veio" ou "faltou"</span>}
      </div>
      <Link href={hrefAgenda} className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-rose-700">Abrir agenda</Link>
    </div>
  );
}
