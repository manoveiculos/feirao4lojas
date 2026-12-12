import { headers } from 'next/headers';
import { after } from 'next/server';
import { FeiraoCatalog } from '@/components/FeiraoCatalog';
import { registrarChegada } from '@/lib/acessos/chegada';
import { resolveEffectiveDate } from '@/lib/campaign';
import { getEstoqueFacets, loadEstoque } from '@/lib/estoque';

export const dynamic = 'force-dynamic';

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const h = await headers();
  after(() => registrarChegada(h, params));
  const sp = new URLSearchParams();
  if (typeof params.modo === 'string') sp.set('modo', params.modo);
  if (typeof params.data === 'string') sp.set('data', params.data);

  const carro = typeof params.carro === 'string' ? params.carro.trim().toLowerCase() : '';

  const initialDate = resolveEffectiveDate(sp, 0);
  const db = loadEstoque();
  const facets = getEstoqueFacets(db.veiculos);

  return (
    <FeiraoCatalog
      veiculos={db.veiculos}
      lojas={db.lojas}
      carroDoAnuncio={(carro && db.veiculos.find((v) => v.codigo.toLowerCase() === carro)?.codigo) || null}
      metadata={db.metadata}
      facets={facets}
      initialNowIso={initialDate.nowBrt.toISOString()}
      initialIsSimulated={initialDate.isSimulated}
      initialSimulationLabel={initialDate.simulationLabel}
    />
  );
}
