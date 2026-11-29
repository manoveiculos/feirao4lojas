import { Suspense } from 'react';
import { Agenda } from '@/components/painel/Agenda';

export default function AgendaAdmin() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-slate-500">Carregando…</p>}>
      <Agenda baseConversas="/admin/conversas" />
    </Suspense>
  );
}
