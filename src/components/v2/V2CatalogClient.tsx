'use client';

import { useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { filterVeiculos, isMoto, normalizeSearch } from '@/lib/filters';
import type { FiltroVeiculos, LojaInfo, Veiculo } from '@/lib/types';
import { V2_PRICE_RANGES } from './v2-utils';
import { V2FloatingWhatsapp } from './V2FloatingWhatsapp';
import { V2Footer } from './V2Footer';
import { V2ModelNotFoundSection } from './V2ModelNotFoundSection';
import { V2Navbar } from './V2Navbar';
import { V2VehicleCard } from './V2VehicleCard';

interface FilterState {
  q: string;
  tipo: 'carros' | 'motos' | 'todos';
  loja: string;
  marca: string;
  modelo: string;
  categoria: string;
  cambio: string;
  precoMax: string;
  pronta: boolean;
  ordenar: NonNullable<FiltroVeiculos['ordenar']>;
}

const PER_PAGE = 15;

export function V2CatalogClient({
  veiculos,
  lojas,
}: {
  veiculos: Veiculo[];
  lojas: LojaInfo[];
}) {
  const router = useRouter();
  const sp = useSearchParams();

  const [filters, setFilters] = useState<FilterState>({
    q: sp.get('q') || '',
    tipo: (sp.get('tipo') as FilterState['tipo']) || 'carros',
    loja: sp.get('loja') || 'todas',
    marca: sp.get('marca') || 'todas',
    modelo: sp.get('modelo') || 'todos',
    categoria: sp.get('categoria') || 'todas',
    cambio: sp.get('cambio') || 'todos',
    precoMax: sp.get('preco_max') || '',
    pronta: sp.get('pronta') === '1',
    ordenar: (sp.get('ordenar') as FilterState['ordenar']) || 'destaque',
  });

  const [page, setPage] = useState(Math.max(1, Number(sp.get('pagina') || 1)));
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const totalMotos = useMemo(() => veiculos.filter((v) => isMoto(v)).length, [veiculos]);

  function syncUrl(next: FilterState, nextPage: number) {
    const params = new URLSearchParams();
    if (next.q.trim()) params.set('q', next.q.trim());
    if (next.tipo !== 'carros') params.set('tipo', next.tipo);
    if (next.loja !== 'todas') params.set('loja', next.loja);
    if (next.marca !== 'todas') params.set('marca', next.marca);
    if (next.modelo !== 'todos') params.set('modelo', next.modelo);
    if (next.categoria !== 'todas') params.set('categoria', next.categoria);
    if (next.cambio !== 'todos') params.set('cambio', next.cambio);
    if (next.precoMax) params.set('preco_max', next.precoMax);
    if (next.pronta) params.set('pronta', '1');
    if (next.ordenar !== 'destaque') params.set('ordenar', next.ordenar);
    if (nextPage > 1) params.set('pagina', String(nextPage));

    router.replace(`/teste-v2/estoque${params.toString() ? `?${params.toString()}` : ''}`, {
      scroll: false,
    });
  }

  function updateFilters(patch: Partial<FilterState>, resetPage = true) {
    const next = { ...filters, ...patch };
    setFilters(next);
    const nextPage = resetPage ? 1 : page;
    if (resetPage) setPage(1);
    syncUrl(next, nextPage);
  }

  function resetAll() {
    const clean: FilterState = {
      q: '',
      tipo: 'carros',
      loja: 'todas',
      marca: 'todas',
      modelo: 'todos',
      categoria: 'todas',
      cambio: 'todos',
      precoMax: '',
      pronta: false,
      ordenar: 'destaque',
    };
    setFilters(clean);
    setPage(1);
    syncUrl(clean, 1);
  }

  function goToPage(nextPage: number) {
    setPage(nextPage);
    syncUrl(filters, nextPage);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  // Facetas dinâmicas em cascata
  const baseTipo = useMemo(() => {
    if (filters.tipo === 'motos') return veiculos.filter((v) => isMoto(v));
    if (filters.tipo === 'carros') return veiculos.filter((v) => !isMoto(v));
    return veiculos;
  }, [veiculos, filters.tipo]);

  const marcas = useMemo(() => {
    return Array.from(new Set(baseTipo.map((v) => v.marca).filter(Boolean))).sort((a, b) =>
      a.localeCompare(b, 'pt-BR')
    );
  }, [baseTipo]);

  const modelos = useMemo(() => {
    const base =
      filters.marca === 'todas'
        ? baseTipo
        : baseTipo.filter((v) => v.marca === filters.marca);
    return Array.from(new Set(base.map((v) => v.modelo).filter(Boolean))).sort((a, b) =>
      a.localeCompare(b, 'pt-BR')
    );
  }, [baseTipo, filters.marca]);

  const categorias = useMemo(() => {
    return Array.from(new Set(baseTipo.map((v) => v.categoria).filter(Boolean))).sort((a, b) =>
      a.localeCompare(b, 'pt-BR')
    );
  }, [baseTipo]);

  const cambios = useMemo(() => {
    return Array.from(new Set(baseTipo.map((v) => v.cambio).filter(Boolean))).sort((a, b) =>
      a.localeCompare(b, 'pt-BR')
    );
  }, [baseTipo]);

  const filtered = useMemo(() => {
    return filterVeiculos(veiculos, {
      q: filters.q || undefined,
      loja: filters.loja,
      marca: filters.marca,
      modelo: filters.modelo !== 'todos' ? filters.modelo : undefined,
      categoria: filters.tipo === 'motos' ? 'todas' : filters.categoria,
      cambio: filters.cambio,
      prontaEntrega: filters.pronta,
      apenasMotos: filters.tipo === 'motos',
      excluirMotos: filters.tipo === 'carros',
      precoMax: filters.precoMax ? Number(filters.precoMax) : undefined,
      ordenar: filters.ordenar,
    });
  }, [veiculos, filters]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(
    () => filtered.slice((safePage - 1) * PER_PAGE, safePage * PER_PAGE),
    [filtered, safePage]
  );

  // Chips de filtros ativos removíveis com 1 clique
  const activeChips = useMemo(() => {
    const chips: { key: string; label: string; onRemove: () => void }[] = [];
    if (filters.q.trim()) {
      chips.push({
        key: 'q',
        label: `Busca: "${filters.q.trim()}"`,
        onRemove: () => updateFilters({ q: '' }),
      });
    }
    if (filters.tipo === 'motos') {
      chips.push({
        key: 'tipo',
        label: 'Motos',
        onRemove: () => updateFilters({ tipo: 'carros' }),
      });
    }
    if (filters.pronta) {
      chips.push({
        key: 'pronta',
        label: 'Pronta Entrega',
        onRemove: () => updateFilters({ pronta: false }),
      });
    }
    if (filters.loja !== 'todas') {
      const l = lojas.find((x) => x.slug === filters.loja);
      chips.push({
        key: 'loja',
        label: l ? l.nome : filters.loja,
        onRemove: () => updateFilters({ loja: 'todas' }),
      });
    }
    if (filters.marca !== 'todas') {
      chips.push({
        key: 'marca',
        label: filters.marca,
        onRemove: () => updateFilters({ marca: 'todas', modelo: 'todos' }),
      });
    }
    if (filters.modelo !== 'todos') {
      chips.push({
        key: 'modelo',
        label: filters.modelo,
        onRemove: () => updateFilters({ modelo: 'todos' }),
      });
    }
    if (filters.precoMax) {
      chips.push({
        key: 'precoMax',
        label: `Até R$ ${Math.round(Number(filters.precoMax) / 1000)} mil`,
        onRemove: () => updateFilters({ precoMax: '' }),
      });
    }
    if (filters.categoria !== 'todas') {
      chips.push({
        key: 'categoria',
        label: filters.categoria,
        onRemove: () => updateFilters({ categoria: 'todas' }),
      });
    }
    if (filters.cambio !== 'todos') {
      chips.push({
        key: 'cambio',
        label: filters.cambio,
        onRemove: () => updateFilters({ cambio: 'todos' }),
      });
    }
    return chips;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, lojas]);

  const activeFilterCount = activeChips.length;

  const isAutoActive = normalizeSearch(filters.cambio).includes('automatico');
  const isSuvActive = normalizeSearch(filters.categoria).includes('suv');

  const filterSidebarContent = (
    <div className="space-y-6">
      {/* Busca texto */}
      <div>
        <label className="v2-font-mono block text-[10px] uppercase tracking-[0.2em] text-[#5b6472]">
          Buscar por nome ou código
        </label>
        <div className="relative mt-2">
          <Search className="pointer-events-none absolute left-0 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5b6472]" />
          <input
            type="text"
            value={filters.q}
            onChange={(e) => updateFilters({ q: e.target.value })}
            placeholder="Ex: Onix, Civic, NA-001..."
            className="w-full border-b border-[#090b0e]/20 bg-transparent pb-2 pl-6 text-sm text-[#090b0e] placeholder:text-[#5b6472]/60 focus:border-[#f97316] focus:outline-none"
          />
        </div>
      </div>

      {/* Abas Carros / Motos */}
      {totalMotos > 0 && (
        <div>
          <p className="v2-font-mono text-[10px] uppercase tracking-[0.2em] text-[#5b6472]">
            Segmento
          </p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {(
              [
                { id: 'carros', label: 'Carros' },
                { id: 'motos', label: `Motos (${totalMotos})` },
              ] as const
            ).map((seg) => (
              <button
                key={seg.id}
                type="button"
                onClick={() =>
                  updateFilters({
                    tipo: seg.id,
                    marca: 'todas',
                    modelo: 'todos',
                    categoria: 'todas',
                  })
                }
                className={`v2-font-mono py-2 text-[10px] font-semibold uppercase tracking-[0.16em] transition ${
                  filters.tipo === seg.id
                    ? 'bg-[#051f29] text-white'
                    : 'bg-[#f4f6f8] text-[#5b6472] hover:text-[#090b0e]'
                }`}
              >
                {seg.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Toggle Pronta Entrega */}
      <label className="flex cursor-pointer items-center justify-between border border-[#090b0e]/10 bg-[#f4f6f8] px-3.5 py-3">
        <span className="v2-font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#051f29]">
          Apenas Pronta Entrega
        </span>
        <input
          type="checkbox"
          checked={filters.pronta}
          onChange={(e) => updateFilters({ pronta: e.target.checked })}
          className="h-4 w-4 accent-[#f97316]"
        />
      </label>

      {/* Loja */}
      <div>
        <label className="v2-font-mono block text-[10px] uppercase tracking-[0.2em] text-[#5b6472]">
          Loja
        </label>
        <select
          value={filters.loja}
          onChange={(e) => updateFilters({ loja: e.target.value })}
          className="mt-2 w-full border-b border-[#090b0e]/20 bg-transparent pb-2 text-sm font-medium text-[#090b0e] focus:border-[#f97316] focus:outline-none"
        >
          <option value="todas">Todas as 4 lojas</option>
          {lojas.map((l) => (
            <option key={l.slug} value={l.slug}>
              {l.nome}
            </option>
          ))}
        </select>
      </div>

      {/* Marca */}
      <div>
        <label className="v2-font-mono block text-[10px] uppercase tracking-[0.2em] text-[#5b6472]">
          Marca
        </label>
        <select
          value={filters.marca}
          onChange={(e) => updateFilters({ marca: e.target.value, modelo: 'todos' })}
          className="mt-2 w-full border-b border-[#090b0e]/20 bg-transparent pb-2 text-sm font-medium text-[#090b0e] focus:border-[#f97316] focus:outline-none"
        >
          <option value="todas">Todas as marcas</option>
          {marcas.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>

      {/* Modelo em cascata */}
      <div>
        <label className="v2-font-mono block text-[10px] uppercase tracking-[0.2em] text-[#5b6472]">
          Modelo
        </label>
        <select
          value={filters.modelo}
          onChange={(e) => updateFilters({ modelo: e.target.value })}
          className="mt-2 w-full border-b border-[#090b0e]/20 bg-transparent pb-2 text-sm font-medium text-[#090b0e] focus:border-[#f97316] focus:outline-none"
        >
          <option value="todos">Todos os modelos</option>
          {modelos.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>

      {/* Valor máximo */}
      <div>
        <label className="v2-font-mono block text-[10px] uppercase tracking-[0.2em] text-[#5b6472]">
          Valor máximo
        </label>
        <select
          value={filters.precoMax}
          onChange={(e) => updateFilters({ precoMax: e.target.value })}
          className="mt-2 w-full border-b border-[#090b0e]/20 bg-transparent pb-2 text-sm font-medium text-[#090b0e] focus:border-[#f97316] focus:outline-none"
        >
          {V2_PRICE_RANGES.map((opt) => (
            <option key={opt.label} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {/* Categoria */}
      {filters.tipo !== 'motos' && categorias.length > 0 && (
        <div>
          <label className="v2-font-mono block text-[10px] uppercase tracking-[0.2em] text-[#5b6472]">
            Carroceria
          </label>
          <select
            value={filters.categoria}
            onChange={(e) => updateFilters({ categoria: e.target.value })}
            className="mt-2 w-full border-b border-[#090b0e]/20 bg-transparent pb-2 text-sm font-medium text-[#090b0e] focus:border-[#f97316] focus:outline-none"
          >
            <option value="todas">Todas</option>
            {categorias.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Câmbio */}
      {cambios.length > 0 && (
        <div>
          <label className="v2-font-mono block text-[10px] uppercase tracking-[0.2em] text-[#5b6472]">
            Câmbio
          </label>
          <select
            value={filters.cambio}
            onChange={(e) => updateFilters({ cambio: e.target.value })}
            className="mt-2 w-full border-b border-[#090b0e]/20 bg-transparent pb-2 text-sm font-medium text-[#090b0e] focus:border-[#f97316] focus:outline-none"
          >
            <option value="todos">Todos</option>
            {cambios.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Botão limpar */}
      {activeFilterCount > 0 && (
        <button
          type="button"
          onClick={resetAll}
          className="v2-font-mono flex w-full items-center justify-center gap-2 border border-[#090b0e]/15 py-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#5b6472] transition hover:border-[#f97316] hover:text-[#f97316]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Limpar filtros ({activeFilterCount})
        </button>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-white text-[#090b0e]">
      <V2Navbar totalVeiculos={veiculos.length} />

      <main className="mx-auto max-w-[1380px] px-4 py-10 sm:px-8 sm:py-14 lg:px-10">
        {/* Topo Editorial do Catálogo */}
        <div className="flex flex-col justify-between gap-6 border-b border-[#090b0e]/10 pb-7 md:flex-row md:items-end">
          <div>
            <p className="v2-font-mono text-[10px] font-semibold uppercase tracking-[0.26em] text-[#f97316]">
              Feirão Acelera V3 • 4 Lojas Integradas
            </p>
            <h1 className="v2-font-display mt-1.5 text-4xl font-bold uppercase leading-[0.95] text-[#090b0e] sm:text-6xl">
              ESTOQUE DO FEIRÃO
            </h1>
            <p className="v2-font-mono mt-2 text-xs uppercase tracking-[0.16em] text-[#5b6472]">
              {filtered.length}{' '}
              {filtered.length === 1 ? 'veículo encontrado' : 'veículos encontrados'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(true)}
              className="v2-btn-chamfer-sm inline-flex items-center gap-2 bg-[#051f29] px-5 py-3 text-[11px] font-bold uppercase tracking-[0.14em] text-white lg:hidden"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Filtros{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
            </button>

            <div className="flex items-center gap-2 border-b border-[#090b0e]/20 pb-2">
              <span className="v2-font-mono text-[10px] uppercase tracking-[0.18em] text-[#5b6472]">
                Ordenar:
              </span>
              <select
                value={filters.ordenar}
                onChange={(e) =>
                  updateFilters({ ordenar: e.target.value as FilterState['ordenar'] })
                }
                className="bg-transparent text-xs font-bold uppercase tracking-wide text-[#090b0e] focus:outline-none"
              >
                <option value="destaque">Destaques</option>
                <option value="preco_asc">Menor preço</option>
                <option value="preco_desc">Maior preço</option>
                <option value="ano_desc">Mais novo</option>
                <option value="km_asc">Menor KM</option>
              </select>
            </div>
          </div>
        </div>

        {/* Atalhos rápidos de 1 toque (excelente no mobile para usuário apressado) */}
        <div className="no-scrollbar mt-5 flex gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => updateFilters({ pronta: !filters.pronta })}
            className={`v2-font-mono shrink-0 px-3.5 py-2 text-[10px] font-semibold uppercase tracking-[0.16em] transition ${
              filters.pronta
                ? 'bg-[#f97316] text-white'
                : 'bg-[#f4f6f8] text-[#051f29] hover:bg-[#051f29]/10'
            }`}
          >
            Pronta Entrega
          </button>
          <button
            type="button"
            onClick={() =>
              updateFilters({ precoMax: filters.precoMax === '80000' ? '' : '80000' })
            }
            className={`v2-font-mono shrink-0 px-3.5 py-2 text-[10px] font-semibold uppercase tracking-[0.16em] transition ${
              filters.precoMax === '80000'
                ? 'bg-[#f97316] text-white'
                : 'bg-[#f4f6f8] text-[#051f29] hover:bg-[#051f29]/10'
            }`}
          >
            Até R$ 80 mil
          </button>
          <button
            type="button"
            onClick={() =>
              updateFilters({ cambio: isAutoActive ? 'todos' : 'automatico' })
            }
            className={`v2-font-mono shrink-0 px-3.5 py-2 text-[10px] font-semibold uppercase tracking-[0.16em] transition ${
              isAutoActive
                ? 'bg-[#f97316] text-white'
                : 'bg-[#f4f6f8] text-[#051f29] hover:bg-[#051f29]/10'
            }`}
          >
            Automáticos
          </button>
          <button
            type="button"
            onClick={() =>
              updateFilters({
                tipo: 'carros',
                categoria: isSuvActive ? 'todas' : 'SUV',
              })
            }
            className={`v2-font-mono shrink-0 px-3.5 py-2 text-[10px] font-semibold uppercase tracking-[0.16em] transition ${
              isSuvActive
                ? 'bg-[#f97316] text-white'
                : 'bg-[#f4f6f8] text-[#051f29] hover:bg-[#051f29]/10'
            }`}
          >
            SUVs
          </button>
        </div>

        {/* Chips de filtros ativos removíveis com 1 toque */}
        {activeChips.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {activeChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={chip.onRemove}
                className="v2-font-mono inline-flex items-center gap-1.5 border border-[#051f29]/20 bg-[#051f29]/5 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#051f29] transition hover:border-[#f97316] hover:text-[#f97316]"
              >
                <span>{chip.label}</span>
                <X className="h-3 w-3" />
              </button>
            ))}
            <button
              type="button"
              onClick={resetAll}
              className="v2-font-mono px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#5b6472] underline hover:text-[#f97316]"
            >
              Limpar tudo
            </button>
          </div>
        )}

        {/* Corpo: Sidebar Sticky (Desktop) + Grid 3 Colunas */}
        <div className="mt-8 grid gap-12 lg:grid-cols-12">
          <aside className="hidden lg:col-span-3 lg:block">
            <div className="sticky top-32 border-r border-[#090b0e]/[0.08] pr-8">
              {filterSidebarContent}
            </div>
          </aside>

          <div className="lg:col-span-9">
            {paginated.length === 0 ? (
              <div className="border border-[#090b0e]/10 bg-[#f4f6f8] px-6 py-16 text-center">
                <p className="v2-font-display text-3xl font-bold uppercase text-[#090b0e]">
                  Nenhum veículo com esses filtros
                </p>
                <p className="mt-2 text-sm text-[#5b6472]">
                  Remova um filtro ou use a busca abaixo para nossa equipe procurar nas 4 lojas.
                </p>
                <button
                  type="button"
                  onClick={resetAll}
                  className="v2-btn-chamfer mt-6 bg-[#f97316] px-8 py-3.5 text-[11px] font-bold text-white hover:bg-[#ea580c]"
                >
                  Limpar todos os filtros
                </button>
              </div>
            ) : (
              <>
                <div className="grid gap-x-7 gap-y-12 sm:grid-cols-2 xl:grid-cols-3">
                  {paginated.map((v) => (
                    <V2VehicleCard key={v.id} vehicle={v} />
                  ))}
                </div>

                {/* Paginação geométrica */}
                {totalPages > 1 && (
                  <div className="mt-16 flex items-center justify-center gap-6 border-t border-[#090b0e]/10 pt-8">
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => goToPage(safePage - 1)}
                      className="flex h-10 w-10 items-center justify-center border border-[#090b0e]/15 text-[#090b0e] transition hover:border-[#f97316] hover:text-[#f97316] disabled:opacity-30"
                      aria-label="Página anterior"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>

                    <p className="v2-font-mono text-xs uppercase tracking-[0.2em] text-[#5b6472]">
                      Página <strong className="text-[#f97316]">{safePage}</strong> de {totalPages}
                    </p>

                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => goToPage(safePage + 1)}
                      className="flex h-10 w-10 items-center justify-center border border-[#090b0e]/15 text-[#090b0e] transition hover:border-[#f97316] hover:text-[#f97316] disabled:opacity-30"
                      aria-label="Próxima página"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </main>

      {/* Drawer de Filtros Mobile */}
      {mobileFiltersOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileFiltersOpen(false)}
        >
          <div
            className="flex h-full w-full max-w-sm flex-col bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#090b0e]/10 pb-4">
              <p className="v2-font-display text-2xl font-bold uppercase text-[#090b0e]">
                Filtrar Estoque
              </p>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                aria-label="Fechar filtros"
                className="flex h-9 w-9 items-center justify-center border border-[#090b0e]/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-5 flex-1 overflow-y-auto pr-1">{filterSidebarContent}</div>
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(false)}
              className="v2-btn-chamfer mt-5 w-full bg-[#f97316] py-4 text-xs font-bold text-white"
            >
              Ver {filtered.length} resultados
            </button>
          </div>
        </div>
      )}

      <V2ModelNotFoundSection />
      <V2Footer />
      <V2FloatingWhatsapp />
    </div>
  );
}
