import { Suspense } from 'react';
import { V2CatalogClient } from '@/components/v2/V2CatalogClient';
import { loadEstoque } from '@/lib/estoque';

export const dynamic = 'force-dynamic';

export default function TesteV2EstoquePage() {
  const db = loadEstoque();

  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-white text-sm text-[#5b6472]">
          Carregando estoque do feirão...
        </div>
      }
    >
      <V2CatalogClient veiculos={db.veiculos} lojas={db.lojas} />
    </Suspense>
  );
}
