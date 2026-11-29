import { Suspense } from 'react';
import { Agenda } from '@/components/painel/Agenda';

export default async function AgendaLoja({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return (
    <Suspense fallback={<p className="p-6 text-sm text-slate-500">Carregando…</p>}>
      <Agenda admin={false} baseConversas={`/loja/${slug}/conversas`} />
    </Suspense>
  );
}
