import { notFound } from 'next/navigation';
import { V2VehicleDetailClient } from '@/components/v2/V2VehicleDetailClient';
import { loadEstoque } from '@/lib/estoque';

export const dynamic = 'force-dynamic';

export default async function TesteV2CarroPage({
  params,
}: {
  params: Promise<{ codigo: string }>;
}) {
  const { codigo } = await params;
  const decoded = decodeURIComponent(codigo).trim().toLowerCase();
  const db = loadEstoque();

  const vehicle = db.veiculos.find((v) => v.codigo.toLowerCase() === decoded);
  if (!vehicle) {
    notFound();
  }

  // Seleciona até 3 relacionados (mesma categoria ou preço próximo)
  const related = db.veiculos
    .filter((v) => v.id !== vehicle.id)
    .sort((a, b) => {
      const sameCatA = a.categoria === vehicle.categoria ? 1 : 0;
      const sameCatB = b.categoria === vehicle.categoria ? 1 : 0;
      if (sameCatA !== sameCatB) return sameCatB - sameCatA;
      const diffA =
        a.preco !== null && vehicle.preco !== null ? Math.abs(a.preco - vehicle.preco) : 9999999;
      const diffB =
        b.preco !== null && vehicle.preco !== null ? Math.abs(b.preco - vehicle.preco) : 9999999;
      return diffA - diffB;
    })
    .slice(0, 3);

  return (
    <V2VehicleDetailClient
      vehicle={vehicle}
      related={related}
      totalVeiculos={db.veiculos.length}
    />
  );
}
