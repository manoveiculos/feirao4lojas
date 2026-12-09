import { V2HomeClient } from '@/components/v2/V2HomeClient';
import { resolveEffectiveDate } from '@/lib/campaign';
import { loadEstoque } from '@/lib/estoque';

export const dynamic = 'force-dynamic';

export default async function TesteV2HomePage({
  searchParams,
}: {
  searchParams: Promise<{ modo?: string; data?: string }>;
}) {
  const params = await searchParams;
  const sp = new URLSearchParams();
  if (params?.modo) sp.set('modo', params.modo);
  if (params?.data) sp.set('data', params.data);

  const initialDate = resolveEffectiveDate(sp, 0);
  const db = loadEstoque();

  return (
    <V2HomeClient
      veiculos={db.veiculos}
      lojas={db.lojas}
      metadata={db.metadata}
      initialNowIso={initialDate.nowBrt.toISOString()}
      initialIsSimulated={initialDate.isSimulated}
      initialSimulationLabel={initialDate.simulationLabel}
    />
  );
}
