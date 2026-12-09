import Link from 'next/link';
import { ArrowUpRight, MapPin } from 'lucide-react';
import { CAMPAIGN_COPY } from '@/lib/campaign';
import { FEIRAO_CONFIG, FEIRAO_LOCAL, LOJAS } from '@/lib/config';

export function V2Footer() {
  return (
    <footer className="bg-[#090b0e] text-white">
      <div className="mx-auto max-w-[1380px] px-4 py-16 sm:px-8 lg:px-10">
        {/* Topo editorial com hairline */}
        <div className="flex flex-col items-start justify-between gap-6 border-b border-white/10 pb-10 md:flex-row md:items-center">
          <div>
            <p className="v2-font-display text-3xl font-bold uppercase tracking-[0.06em] sm:text-4xl">
              ACELERA <span className="text-[#f97316]">V3</span>
            </p>
            <p className="mt-1.5 text-sm text-white/60">
              {CAMPAIGN_COPY.periodoCurto} • {CAMPAIGN_COPY.cidade} • 4 lojas reunidas em um só endereço.
            </p>
          </div>
          <Link
            href="/teste-v2/estoque"
            className="v2-btn-chamfer inline-flex items-center gap-2 bg-[#f97316] px-8 py-4 text-[11px] font-bold text-white hover:bg-[#ea580c]"
          >
            Ver estoque completo
          </Link>
        </div>

        {/* Meio: Endereço + Lojas + Links */}
        <div className="grid gap-10 py-12 md:grid-cols-12">
          <div className="md:col-span-5">
            <p className="v2-font-mono text-[10px] uppercase tracking-[0.24em] text-[#f97316]">
              Local Único do Feirão Presencial
            </p>
            <p className="mt-2 text-base font-semibold text-white">
              {FEIRAO_LOCAL.referencia}
            </p>
            <p className="mt-1 text-sm text-white/65">{FEIRAO_LOCAL.endereco}</p>
            <a
              href={FEIRAO_LOCAL.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="v2-font-mono mt-4 inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.16em] text-orange-300 transition hover:text-white"
            >
              <MapPin className="h-3.5 w-3.5" />
              Abrir rota no Google Maps
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </div>

          <div className="md:col-span-4">
            <p className="v2-font-mono text-[10px] uppercase tracking-[0.24em] text-[#f97316]">
              Lojas Participantes
            </p>
            <ul className="mt-3 space-y-2 text-sm text-white/75">
              {LOJAS.map((loja) => (
                <li key={loja.slug}>
                  <Link
                    href={`/teste-v2/estoque?loja=${loja.slug}`}
                    className="transition hover:text-[#f97316]"
                  >
                    {loja.nome}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-3">
            <p className="v2-font-mono text-[10px] uppercase tracking-[0.24em] text-[#f97316]">
              Navegação
            </p>
            <ul className="mt-3 space-y-2 text-sm text-white/75">
              <li>
                <Link href="/teste-v2" className="transition hover:text-[#f97316]">
                  Início (Teste V2)
                </Link>
              </li>
              <li>
                <Link href="/teste-v2/estoque" className="transition hover:text-[#f97316]">
                  Estoque Completo
                </Link>
              </li>
              <li>
                <Link href="/privacidade" className="transition hover:text-[#f97316]">
                  Política de Privacidade
                </Link>
              </li>
              <li>
                <Link href="/" className="text-orange-300 transition hover:text-white">
                  Comparar com a V1 (Site Atual)
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Base legal */}
        <div className="border-t border-white/10 pt-6 text-[11px] leading-relaxed text-white/45">
          <p>{CAMPAIGN_COPY.legal}</p>
          <p className="mt-2">
            © {new Date().getFullYear()} {FEIRAO_CONFIG.nome} — {FEIRAO_CONFIG.cidade}.
          </p>
        </div>
      </div>
    </footer>
  );
}
