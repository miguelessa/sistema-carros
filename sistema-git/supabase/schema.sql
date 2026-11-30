                                                                        
                                            
                                                     
                                                                        
                                                                      
                                                                     
                                                                       
                                                                        

                                                                          
create extension if not exists "pgcrypto";                       

                                                                       
                                                                             
                                                        
create table if not exists public.admin_emails (
  email text primary key,
  criado_em timestamptz not null default now()
);

                                                                        
create table if not exists public.supervisor_emails (
  email      text primary key,
  criado_em  timestamptz not null default now()
);

                                                                       
create table if not exists public.usuarios (
  id                      uuid primary key references auth.users(id) on delete cascade,
  email                   text unique not null,
  nome                    text,
  telefone                text,
  perfil                  text not null check (perfil in ('operador','entregador','supervisor')),
  nivel                   text not null default 'operador' check (nivel in ('operador','admin')),
  ativo                   boolean not null default true,
  reset_senha_pendente    boolean not null default false,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

                                                                      
create table if not exists public.clientes (
  id            uuid primary key default gen_random_uuid(),
  nome          text not null,
  email         text,
  telefone      text,
  estado        text,
  tipo          text not null check (tipo in ('PF','PJ')),
  status        text not null default 'Ativo' check (status in ('Ativo','Inativo','Prioridade','Interesse')),
  vendedor      text,                                              
  tipo_venda    text check (tipo_venda in ('Direta','Varejo')),
  placa_na_loja boolean not null default false,                                   
  criado_em     date not null default current_date,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

                                                                 
create table if not exists public.clientes_documento (
  cliente_id  uuid primary key references public.clientes(id) on delete cascade,
  cpf_cnpj    text,
  updated_at  timestamptz not null default now()
);

                                                                      
create table if not exists public.veiculos (
  id              uuid primary key default gen_random_uuid(),
  modelo          text not null,
  cor             text,
  ano             integer,
  placa           text,
  chassi          text unique,
  vendedor        text,
  status          text not null default 'Em serviço'
                    check (status in ('Atrasado','Em serviço','Pronto','Entregue')),
  data_entrega    date,
  nome_assinante  text,
  assinado_em     timestamptz,
  assinatura      text,                              
  cliente_id      uuid references public.clientes(id) on delete set null,
  estetica_concluida boolean not null default false,
  pacote          text check (pacote in ('Prata', 'Gold', 'Diamante')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

                                                                      
create table if not exists public.entregas (
  id            uuid primary key default gen_random_uuid(),
  origem        text,
  destino       text,
  motorista     text,                                                          
  placa         text,
  status        text not null default 'Pendente'
                  check (status in ('Pendente','Em preparação','Em rota','Entregue','Atrasado','Cancelado')),
  previsao      date,
  saida         timestamptz,
  distancia     numeric(10,2),
  progresso     integer not null default 0
                  check (progresso between 0 and 100),
  veiculo_id    uuid references public.veiculos(id) on delete set null,
  cliente_id    uuid references public.clientes(id) on delete set null,
  motorista_id  uuid references public.usuarios(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

                                                                      
create table if not exists public.agenda (
  id            uuid primary key default gen_random_uuid(),
  nome          text,
  telefone      text,
  data          date,
  hora          time,
  local         text,
  chassi        text,
  servicos      text,
  data_faturamento date,
  status        text not null default 'pendente'
                  check (status in ('pendente','concluido')),
  entregador_id uuid references public.usuarios(id) on delete set null,
  cliente_id    uuid references public.clientes(id) on delete set null,
  veiculo_id    uuid references public.veiculos(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

                                                                      
create table if not exists public.logs (
  id           uuid primary key default gen_random_uuid(),
  timestamp    timestamptz not null default now(),
  tipo         text not null,                                                                  
  acao         text not null,                                                       
  recurso      text,
  recurso_id   text,
  detalhes     jsonb,
  antes        jsonb,
  depois       jsonb,
  usuario_id   uuid references public.usuarios(id) on delete set null,
  created_at   timestamptz not null default now()
);

                                                                      
create table if not exists public.solicitacoes (
  id              uuid primary key default gen_random_uuid(),
  tipo            text not null
                    check (tipo in ('reagendar','reverter_entrega','corrigir_dados','outro')),
  chassi          text,
  vendedor        text,
  descricao       text not null,
  status          text not null default 'pendente'
                    check (status in ('pendente','aprovado','rejeitado')),
  criado_em       timestamptz not null default now(),
  resolucao       text,
  justificativa   text,
  resolvido_em    timestamptz,
  solicitante_id  uuid references public.usuarios(id) on delete set null,
  recurso_id      uuid,
  recurso_tipo    text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

                                                                     
create or replace function public.tg_set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['usuarios','clientes','veiculos','entregas','agenda','solicitacoes']
  loop
    execute format(
      'drop trigger if exists trg_%1$s_updated_at on public.%1$s;
       create trigger trg_%1$s_updated_at
         before update on public.%1$s
         for each row execute function public.tg_set_updated_at();',
      t
    );
  end loop;
end $$;

                                                                      
                                                                   
                                                                  
create or replace function public.tg_on_auth_user_created()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_perfil text;
begin
  if exists (select 1 from public.supervisor_emails where email = new.email) then
    v_perfil := 'supervisor';
  elsif exists (select 1 from public.admin_emails where email = new.email) then
    v_perfil := 'operador';
  else
    v_perfil := 'entregador';
  end if;

  insert into public.usuarios (id, email, perfil)
  values (new.id, new.email, v_perfil)
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists trg_on_auth_user_created on auth.users;
create trigger trg_on_auth_user_created
  after insert on auth.users
  for each row execute function public.tg_on_auth_user_created();

                                                                           
create or replace function public.tg_protect_usuario_authority_fields()
returns trigger language plpgsql set search_path = public as $$
begin
  if auth.uid() is null then
    return new;
  end if;

  if exists (
    select 1 from public.usuarios
    where id = auth.uid()
      and ativo = true
      and perfil = 'operador'
      and nivel = 'admin'
  ) then
    return new;
  end if;

  if old.id <> auth.uid() then
    raise exception 'Sem permissao para alterar outro usuario.' using errcode = '42501';
  end if;

  if new.id is distinct from old.id
    or new.email is distinct from old.email
    or new.perfil is distinct from old.perfil
    or new.nivel is distinct from old.nivel
    or new.ativo is distinct from old.ativo
    or (to_jsonb(new) -> 'permissoes') is distinct from (to_jsonb(old) -> 'permissoes')
    or (to_jsonb(new) -> 'reset_senha_pendente') is distinct from (to_jsonb(old) -> 'reset_senha_pendente')
    or new.created_at is distinct from old.created_at then
    raise exception 'Sem permissao para alterar campos de acesso.' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_protect_usuario_authority_fields on public.usuarios;
create trigger trg_protect_usuario_authority_fields
  before update on public.usuarios
  for each row execute function public.tg_protect_usuario_authority_fields();

                                                                      
create or replace function public.is_operador()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.usuarios
    where id = auth.uid() and perfil = 'operador' and ativo = true
  );
$$;

create or replace function public.is_supervisor()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.usuarios
    where id = auth.uid() and perfil = 'supervisor' and ativo = true
  );
$$;

                                                                   
create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.usuarios
    where id = auth.uid()
      and ativo = true
      and perfil in ('operador','supervisor')
  );
$$;

                                                                               
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.usuarios
    where id = auth.uid()
      and ativo = true
      and perfil = 'operador'
      and nivel = 'admin'
  );
$$;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

                                                                                  
create or replace function public.is_cliente_vinculado_ao_entregador(p_cliente_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null
    and exists (
      select 1 from public.usuarios u
      where u.id = auth.uid() and u.perfil = 'entregador' and u.ativo = true
    )
    and (
      exists (
        select 1 from public.entregas e
        where e.motorista_id = auth.uid()
          and (e.cliente_id = p_cliente_id or exists (
            select 1 from public.veiculos v
            where v.id = e.veiculo_id and v.cliente_id = p_cliente_id
          ))
      )
      or exists (
        select 1 from public.agenda a
        where a.entregador_id = auth.uid()
          and (a.cliente_id = p_cliente_id or exists (
            select 1 from public.veiculos v
            where v.id = a.veiculo_id and v.cliente_id = p_cliente_id
          ))
      )
    );
$$;

revoke all on function public.is_cliente_vinculado_ao_entregador(uuid) from public, anon;
grant execute on function public.is_cliente_vinculado_ao_entregador(uuid) to authenticated;

                                                                            
create or replace function public.current_perfil()
returns text language sql stable security definer set search_path = public as $$
  select coalesce(
    (select perfil from public.usuarios where id = auth.uid() limit 1),
    'entregador'
  );
$$;

                                                                
create or replace function public.ensure_meu_perfil()
returns public.usuarios
language plpgsql
security definer
set search_path = public as $$
declare
  u public.usuarios;
  v_email text;
  v_perfil text;
  v_nivel text := 'operador';
begin
  if auth.uid() is null then
    raise exception 'Não autenticado';
  end if;

  select email into v_email from auth.users where id = auth.uid();
  if v_email is null then
    raise exception 'Usuário Auth não encontrado';
  end if;

  select * into u from public.usuarios where id = auth.uid();
  if found then
    return u;
  end if;

  if exists (select 1 from public.supervisor_emails where email = lower(v_email)) then
    v_perfil := 'supervisor';
  elsif exists (select 1 from public.admin_emails where email = lower(v_email)) then
    v_perfil := 'operador';

  else
    v_perfil := 'entregador';
  end if;

  insert into public.usuarios (id, email, nome, perfil, nivel, ativo)
  values (auth.uid(), lower(v_email), split_part(v_email, '@', 1), v_perfil, v_nivel, true)
  on conflict (id) do update set email = excluded.email
  returning * into u;

  return u;
end;
$$;

grant execute on function public.ensure_meu_perfil() to authenticated;

                                                                        
                                          
                                                                        
alter table public.admin_emails  enable row level security;
alter table public.supervisor_emails enable row level security;
alter table public.usuarios      enable row level security;
alter table public.clientes      enable row level security;
alter table public.clientes_documento enable row level security;
grant select, insert, update, delete on public.clientes_documento to authenticated;
alter table public.veiculos      enable row level security;
alter table public.entregas      enable row level security;
alter table public.agenda        enable row level security;
alter table public.logs          enable row level security;
alter table public.solicitacoes  enable row level security;

                                                                        
                                                               
create policy "operador_lê_admin_emails"
  on public.admin_emails for select
  using (public.is_admin());

create policy "operador_insere_admin_emails"
  on public.admin_emails for insert
  with check (public.is_admin());

                                                                        
create policy "operador_lê_supervisor_emails"
  on public.supervisor_emails for select
  using (public.is_admin());

create policy "operador_insere_supervisor_emails"
  on public.supervisor_emails for insert
  with check (public.is_admin());

create policy "operador_remove_supervisor_emails"
  on public.supervisor_emails for delete
  using (public.is_admin());

                                                                        
                                              
create policy "user_lê_proprio_perfil"
  on public.usuarios for select
  using (auth.uid() = id);

create policy "operador_lê_usuarios"
  on public.usuarios for select
  using (public.is_operador());

create policy "admin_atualiza_usuarios"
  on public.usuarios for update
  using (public.is_admin())
  with check (public.is_admin());

create policy "supervisor_lê_usuarios"
  on public.usuarios for select
  using (public.is_supervisor());

                                                     

                                                                              
                                         
create policy "user_atualiza_proprio_nome_telefone"
  on public.usuarios for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

                                                                        
create policy "operador_lê_clientes"
  on public.clientes for select
  using (public.is_operador());

create policy "supervisor_all_clientes"
  on public.clientes for all
  using (public.is_supervisor())
  with check (public.is_supervisor());

create policy "supervisor_all_clientes_documento"
  on public.clientes_documento for all
  using (public.is_supervisor())
  with check (public.is_supervisor());

create policy "entregador_lê_clientes_vinculados"
  on public.clientes for select
  using (public.is_cliente_vinculado_ao_entregador(id));

                                                                        
create policy "operador_all_veiculos"
  on public.veiculos for all
  using (public.is_operador())
  with check (public.is_operador());

create policy "supervisor_all_veiculos"
  on public.veiculos for all
  using (public.is_supervisor())
  with check (public.is_supervisor());

                                                           
create policy "entregador_lê_veiculos_prontos_e_vinculados"
  on public.veiculos for select
  using (
    public.current_perfil() = 'entregador'
    and (
      status in ('Pronto', 'Entregue')
      or id in (select veiculo_id from public.agenda     where entregador_id = auth.uid())
      or id in (select veiculo_id from public.entregas where motorista_id = auth.uid())
    )
  );

create policy "entregador_atualiza_status_veiculo"
  on public.veiculos for update
  using (
    public.current_perfil() = 'entregador'
    and (
      status in ('Pronto', 'Entregue')
      or id in (select veiculo_id from public.agenda     where entregador_id = auth.uid())
      or id in (select veiculo_id from public.entregas where motorista_id = auth.uid())
    )
  )
  with check (
    public.current_perfil() = 'entregador'
    and status in ('Pronto', 'Entregue')
  );

                                                                        
create policy "operador_all_entregas"
  on public.entregas for all
  using (public.is_operador())
  with check (public.is_operador());

create policy "supervisor_all_entregas"
  on public.entregas for all
  using (public.is_supervisor())
  with check (public.is_supervisor());

create policy "entregador_lê_entregas_fluxo"
  on public.entregas for select
  using (
    public.current_perfil() = 'entregador'
    and (motorista_id = auth.uid() or motorista_id is null)
  );

create policy "entregador_insere_propria_entrega"
  on public.entregas for insert
  with check (
    public.current_perfil() = 'entregador'
    and motorista_id = auth.uid()
  );

create policy "entregador_atualiza_proprias_entregas"
  on public.entregas for update
  using (
    public.current_perfil() = 'entregador'
    and (motorista_id = auth.uid() or motorista_id is null)
  )
  with check (
    public.current_perfil() = 'entregador'
    and (motorista_id = auth.uid() or motorista_id is null)
  );

                                                                        
create policy "operador_all_agenda"
  on public.agenda for all
  using (public.is_operador())
  with check (public.is_operador());

create policy "supervisor_all_agenda"
  on public.agenda for all
  using (public.is_supervisor())
  with check (public.is_supervisor());

create policy "entregador_lê_propria_agenda"
  on public.agenda for select
  using (entregador_id = auth.uid());

create policy "entregador_insere_propria_agenda"
  on public.agenda for insert
  with check (
    public.current_perfil() = 'entregador'
    and entregador_id = auth.uid()
  );

create policy "entregador_atualiza_propria_agenda"
  on public.agenda for update
  using (entregador_id = auth.uid())
  with check (entregador_id = auth.uid());

create policy "entregador_exclui_propria_agenda"
  on public.agenda for delete
  using (entregador_id = auth.uid());

                                                                        
create policy "operador_all_logs"
  on public.logs for all
  using (public.is_operador())
  with check (public.is_operador());

create policy "supervisor_lê_logs"
  on public.logs for select
  using (public.is_supervisor());

create policy "user_lê_proprios_logs"
  on public.logs for select
  using (usuario_id = auth.uid());

create policy "user_insere_proprios_logs"
  on public.logs for insert
  with check (usuario_id = auth.uid());

                                                                        
create policy "operador_all_solicitacoes"
  on public.solicitacoes for all
  using (public.is_operador())
  with check (public.is_operador());

create policy "supervisor_all_solicitacoes"
  on public.solicitacoes for all
  using (public.is_supervisor())
  with check (public.is_supervisor());

create policy "entregador_lê_proprias_solicitacoes"
  on public.solicitacoes for select
  using (solicitante_id = auth.uid());

create policy "entregador_insere_propria_solicitacao"
  on public.solicitacoes for insert
  with check (
    public.current_perfil() = 'entregador'
    and solicitante_id = auth.uid()
  );

                                                                                 
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('entregas-fotos', 'entregas-fotos', false, 10485760,
    array['image/jpeg', 'image/png', 'image/webp']),
  ('nfs', 'nfs', false, 10485760,
    array['application/xml', 'text/xml', 'application/pdf'])
on conflict (id) do update set public = false;

create policy app_private_objects_select_guard
  on storage.objects as restrictive for select to public
  using (
    bucket_id not in ('entregas-fotos', 'nfs')
    or (
      (bucket_id = 'nfs' and (
        public.is_supervisor() or public.is_admin()
        or (storage.foldername(name))[1] = auth.uid()::text
      ))
      or (bucket_id = 'entregas-fotos' and (
        public.is_staff() or exists (
          select 1 from public.entregas e
          where e.id::text = (storage.foldername(name))[1]
            and e.motorista_id = auth.uid()
        )
      ))
    )
  );

create policy app_private_objects_insert_allow
  on storage.objects for insert to authenticated
  with check (
    (bucket_id = 'nfs' and (
      public.is_supervisor() or public.is_admin()
      or (storage.foldername(name))[1] = auth.uid()::text
    ))
    or (bucket_id = 'entregas-fotos' and (
      public.is_staff() or exists (
        select 1 from public.entregas e
        where e.id::text = (storage.foldername(name))[1]
          and e.motorista_id = auth.uid()
      )
    ))
  );

create policy app_private_objects_insert_guard
  on storage.objects as restrictive for insert to public
  with check (
    bucket_id not in ('entregas-fotos', 'nfs')
    or (
      (bucket_id = 'nfs' and (
        public.is_supervisor() or public.is_admin()
        or (storage.foldername(name))[1] = auth.uid()::text
      ))
      or (bucket_id = 'entregas-fotos' and (
        public.is_staff() or exists (
          select 1 from public.entregas e
          where e.id::text = (storage.foldername(name))[1]
            and e.motorista_id = auth.uid()
        )
      ))
    )
  );

create policy app_private_objects_update_guard
  on storage.objects as restrictive for update to public
  using (bucket_id not in ('entregas-fotos', 'nfs'))
  with check (bucket_id not in ('entregas-fotos', 'nfs'));

create policy app_private_objects_delete_allow
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'nfs' and (
      public.is_staff() or (storage.foldername(name))[1] = auth.uid()::text
    )
    or bucket_id = 'entregas-fotos' and (
      public.is_staff() or exists (
        select 1 from public.entregas e
        where e.id::text = (storage.foldername(name))[1]
          and e.motorista_id = auth.uid()
      )
    )
  );

create policy app_private_objects_delete_guard
  on storage.objects as restrictive for delete to public
  using (
    bucket_id not in ('entregas-fotos', 'nfs')
    or (
      (bucket_id = 'nfs' and (
        public.is_supervisor() or public.is_admin()
        or (storage.foldername(name))[1] = auth.uid()::text
      ))
      or (bucket_id = 'entregas-fotos' and (
        public.is_staff() or exists (
          select 1 from public.entregas e
          where e.id::text = (storage.foldername(name))[1]
            and e.motorista_id = auth.uid()
        )
      ))
    )
  );

