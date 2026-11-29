'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { RegistrarApp } from './RegistrarApp';

type Item = { href: string; label: string };

/** Quantos itens ficam na barra inferior do celular; o resto vai para "Mais". */
const NA_BARRA = 4;

export function Shell({
  titulo,
  subtitulo,
  nav,
  acoes,
  children,
}: {
  titulo: string;
  subtitulo: string;
  nav: Item[];
  acoes?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [maisAberto, setMaisAberto] = useState(false);

  useEffect(() => setMaisAberto(false), [pathname]);

  async function sair() {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.href = '/login';
  }

  const estaAtivo = (n: Item) => n.href === pathname || (n.href.split('/').length > 2 && pathname.startsWith(n.href));
  const principais = nav.slice(0, NA_BARRA);
  const extras = nav.slice(NA_BARRA);
  const extraAtivo = extras.some(estaAtivo);

  return (
    <div className="min-h-dvh bg-slate-100">
      <RegistrarApp />
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-[#062835] pt-[env(safe-area-inset-top)] text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-1 px-4 py-2.5">
          <div className="min-w-0 flex-1 md:flex-none">
            <div className="text-[10px] font-extrabold uppercase tracking-widest text-orange-400">{subtitulo}</div>
            <div className="truncate text-base font-extrabold leading-tight">{titulo}</div>
          </div>
          {/* Desktop: navegação no topo */}
          <nav className="hidden flex-1 flex-wrap gap-1 md:flex" aria-label="Seções do painel">
            {nav.map((n) => (
              <Link key={n.href} href={n.href}
                className={`rounded-lg px-3 py-1.5 text-sm font-bold ${estaAtivo(n) ? 'bg-white/15 text-white' : 'text-slate-300 hover:bg-white/10'}`}>
                {n.label}
              </Link>
            ))}
          </nav>
          {acoes}
          <button onClick={sair} className="hidden rounded-lg px-3 py-1.5 text-sm font-bold text-slate-300 hover:bg-white/10 cursor-pointer md:block">Sair</button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl p-3 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:p-4 md:pb-4">{children}</main>

      {/* Celular: barra de abas fixa embaixo, alcançável com o polegar */}
      <nav aria-label="Seções do painel"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[#062835] pb-[env(safe-area-inset-bottom)] md:hidden">
        <ul className="mx-auto grid max-w-xl" style={{ gridTemplateColumns: `repeat(${principais.length + (extras.length ? 1 : 0)}, minmax(0, 1fr))` }}>
          {principais.map((n) => (
            <li key={n.href}>
              <Link href={n.href} aria-current={estaAtivo(n) ? 'page' : undefined}
                className={`flex min-h-14 items-center justify-center px-1 text-center text-[11px] font-extrabold leading-tight ${estaAtivo(n) ? 'text-orange-400' : 'text-slate-300'}`}>
                {n.label}
              </Link>
            </li>
          ))}
          {extras.length > 0 && (
            <li>
              <button type="button" onClick={() => setMaisAberto(true)} aria-haspopup="dialog"
                className={`flex min-h-14 w-full items-center justify-center text-[11px] font-extrabold ${extraAtivo ? 'text-orange-400' : 'text-slate-300'}`}>
                Mais ···
              </button>
            </li>
          )}
        </ul>
      </nav>

      {maisAberto && (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="Mais seções">
          <button type="button" aria-label="Fechar" onClick={() => setMaisAberto(false)} className="absolute inset-0 bg-black/50" />
          <div className="absolute inset-x-0 bottom-0 rounded-t-2xl bg-white p-3 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-300" />
            <ul className="grid gap-1">
              {extras.map((n) => (
                <li key={n.href}>
                  <Link href={n.href}
                    className={`block rounded-xl px-4 py-3.5 text-base font-bold ${estaAtivo(n) ? 'bg-orange-50 text-orange-700' : 'text-slate-800 active:bg-slate-100'}`}>
                    {n.label}
                  </Link>
                </li>
              ))}
              <li>
                <button type="button" onClick={sair}
                  className="block w-full rounded-xl px-4 py-3.5 text-left text-base font-bold text-rose-700 active:bg-rose-50">
                  Sair
                </button>
              </li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
