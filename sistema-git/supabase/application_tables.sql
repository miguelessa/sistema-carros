                                                                             
begin;
alter table public.usuarios add column if not exists permissoes jsonb not null default '[]'::jsonb;
alter table public.entregas add column if not exists observacoes text;
alter table public.entregas add column if not exists check_list_completa boolean not null default false;
alter table public.entregas add column if not exists satisfacao_preenchida boolean not null default false;
alter table public.entregas add column if not exists concluida_em timestamptz;
create table public.servicos (
 id uuid primary key default gen_random_uuid(), veiculo_id uuid not null unique references public.veiculos(id) on delete cascade,
 etapas jsonb not null default '{}', pacotes jsonb not null default '{}',
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.notificacoes (
 id uuid primary key default gen_random_uuid(), usuario_id uuid references public.usuarios(id) on delete cascade,
 escopo text not null check (escopo in ('individual','todos','todos_operadores','todos_entregadores')),
 titulo text not null, corpo text, lida boolean not null default false, created_at timestamptz not null default now()
);
create table public.nfe_uploads (
 id uuid primary key default gen_random_uuid(), cliente_id uuid references public.clientes(id),
 veiculo_id uuid references public.veiculos(id), storage_path text not null, url_publica text,
 status text not null default 'pending', erro text, created_at timestamptz not null default now()
);
create table public.entrega_fotos (
 id uuid primary key default gen_random_uuid(), entrega_id uuid not null references public.entregas(id) on delete cascade,
 storage_path text not null, url_publica text, content_type text, size_bytes bigint,
 created_at timestamptz not null default now()
);
create table public.entrega_checklist (
 id uuid primary key default gen_random_uuid(), entrega_id uuid not null references public.entregas(id) on delete cascade,
 topico text not null, item text not null, resposta boolean, observacao text, created_at timestamptz not null default now()
);
create table public.entrega_satisfacao (
 id uuid primary key default gen_random_uuid(), entrega_id uuid not null references public.entregas(id) on delete cascade,
 categoria text not null, nivel integer not null check (nivel between 1 and 5), observacao text,
 created_at timestamptz not null default now()
);
do $$ declare t text; begin
 foreach t in array array['servicos','notificacoes','nfe_uploads','entrega_fotos','entrega_checklist','entrega_satisfacao'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('grant select, insert, update, delete on public.%I to authenticated',t);
 end loop;
 foreach t in array array['entrega_fotos','entrega_checklist','entrega_satisfacao'] loop
  execute format('create policy entrega_vinculada on public.%I for all to authenticated using (public.is_staff() or exists (select 1 from public.entregas e where e.id = entrega_id and e.motorista_id = auth.uid())) with check (public.is_staff() or exists (select 1 from public.entregas e where e.id = entrega_id and e.motorista_id = auth.uid()))',t);
 end loop;
end $$;
create policy staff_servicos on public.servicos for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy supervisor_nfe on public.nfe_uploads for all to authenticated using (public.is_supervisor() or public.is_admin()) with check (public.is_supervisor() or public.is_admin());
create policy usuario_ler_notificacoes on public.notificacoes for select to authenticated using (
 public.is_admin() or usuario_id = auth.uid() or escopo = 'todos'
 or (escopo = 'todos_operadores' and public.is_staff())
 or (escopo = 'todos_entregadores' and public.current_perfil() = 'entregador')
);
create policy admin_enviar_notificacoes on public.notificacoes for insert to authenticated with check (public.is_admin());
create policy usuario_marcar_notificacoes on public.notificacoes for update to authenticated using (
 usuario_id = auth.uid() or escopo = 'todos' or (escopo = 'todos_operadores' and public.is_staff())
 or (escopo = 'todos_entregadores' and public.current_perfil() = 'entregador')
) with check (
 usuario_id = auth.uid() or escopo = 'todos' or (escopo = 'todos_operadores' and public.is_staff())
 or (escopo = 'todos_entregadores' and public.current_perfil() = 'entregador')
);
create policy admin_apagar_notificacoes on public.notificacoes for delete to authenticated using (public.is_admin());
                                                                                
create policy authenticated_private_objects_read on storage.objects for select to authenticated
 using (bucket_id in ('entregas-fotos','nfs'));
commit;
