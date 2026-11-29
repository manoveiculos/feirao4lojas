-- ════════════════════════════════════════════════════════════════════════════
-- Migration av3_agendamentos
-- Acelera V3: agenda de visitas (várias por cliente, com status, tipo loja/externa e lembretes).
--
-- Projeto Supabase compartilhado ("Manos Veiculos"): só toca objetos com prefixo av3_.
-- O servidor Next.js grava com service_role (ignora RLS). As políticas valem para JWT de usuário.
-- Sem esta migração o painel funciona normalmente (agenda só em memória/arquivo); aplicá-la liga o espelho no banco.
-- Idempotente: pode rodar mais de uma vez.
-- ════════════════════════════════════════════════════════════════════════════

create table if not exists public.av3_agendamentos (
  id uuid primary key,
  lead_id uuid not null references public.av3_leads(id) on delete cascade,
  telefone text not null check (telefone ~ '^[0-9]{10,15}$'),
  nome text not null default '',
  loja_slug text not null references public.av3_lojas(slug),
  tipo text not null default 'loja' check (tipo in ('loja','externa')),
  endereco text,
  veiculo text not null default '',
  inicio_em timestamptz not null,
  status text not null default 'agendado' check (status in ('agendado','confirmado','compareceu','nao_compareceu','cancelado')),
  observacoes text not null default '',
  origem text not null default 'painel' check (origem in ('agente','painel')),
  criado_por text not null default '',
  -- quando cada lembrete saiu: {"h24": ts, "no_dia": ts, "h2": ts}. Ausente = ainda não enviado.
  lembretes jsonb not null default '{}'::jsonb,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint av3_agendamentos_externa_ck check (tipo = 'loja' or length(btrim(coalesce(endereco, ''))) >= 5)
);

create index if not exists av3_agendamentos_loja_inicio_idx on public.av3_agendamentos (loja_slug, inicio_em);
create index if not exists av3_agendamentos_lead_idx on public.av3_agendamentos (lead_id);
create index if not exists av3_agendamentos_atualizado_idx on public.av3_agendamentos (atualizado_em);
create index if not exists av3_agendamentos_abertos_idx on public.av3_agendamentos (inicio_em) where status in ('agendado','confirmado');

alter table public.av3_agendamentos enable row level security;

drop policy if exists av3_agendamentos_sem_acesso_anon on public.av3_agendamentos;
create policy av3_agendamentos_sem_acesso_anon on public.av3_agendamentos as restrictive for all to anon using (false) with check (false);

-- authenticated: somente leitura (toda escrita passa pelo servidor); a loja só enxerga as visitas dela
-- cujo lead já foi liberado pelo Agente Roteador (mesma regra de av3_leads).
drop policy if exists av3_agendamentos_leitura on public.av3_agendamentos;
create policy av3_agendamentos_leitura on public.av3_agendamentos for select to authenticated using (
  (select public.av3_papel()) = 'super_admin'
  or (
    (select public.av3_papel()) = 'store_user'
    and loja_slug = (select public.av3_loja_do_usuario())
    and exists (select 1 from public.av3_leads l where l.id = av3_agendamentos.lead_id)
  )
);

revoke all on public.av3_agendamentos from anon, authenticated;
grant select on public.av3_agendamentos to authenticated;
