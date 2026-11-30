                                                                    
                                                                       
begin;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.usuarios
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

create or replace function public.tg_protect_usuario_authority_fields()
returns trigger
language plpgsql
set search_path = public
as $$
begin
                                                                           
  if auth.uid() is null then
    return new;
  end if;

  if public.is_admin() then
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

drop policy if exists "operador_lê_admin_emails" on public.admin_emails;
drop policy if exists "operador_insere_admin_emails" on public.admin_emails;
drop policy if exists admin_emails_admin_select on public.admin_emails;
drop policy if exists admin_emails_admin_insert on public.admin_emails;
create policy admin_emails_admin_select
  on public.admin_emails for select to authenticated
  using (public.is_admin());
create policy admin_emails_admin_insert
  on public.admin_emails for insert to authenticated
  with check (public.is_admin());

drop policy if exists "operador_lê_supervisor_emails" on public.supervisor_emails;
drop policy if exists "operador_insere_supervisor_emails" on public.supervisor_emails;
drop policy if exists "operador_remove_supervisor_emails" on public.supervisor_emails;
drop policy if exists supervisor_emails_admin_select on public.supervisor_emails;
drop policy if exists supervisor_emails_admin_insert on public.supervisor_emails;
drop policy if exists supervisor_emails_admin_delete on public.supervisor_emails;
create policy supervisor_emails_admin_select
  on public.supervisor_emails for select to authenticated
  using (public.is_admin());
create policy supervisor_emails_admin_insert
  on public.supervisor_emails for insert to authenticated
  with check (public.is_admin());
create policy supervisor_emails_admin_delete
  on public.supervisor_emails for delete to authenticated
  using (public.is_admin());

drop policy if exists operador_atualiza_usuarios on public.usuarios;
drop policy if exists supervisor_atualiza_usuarios on public.usuarios;
drop policy if exists user_atualiza_proprio_nome_telefone on public.usuarios;
drop policy if exists admin_atualiza_usuarios on public.usuarios;
create policy admin_atualiza_usuarios
  on public.usuarios for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());
create policy user_atualiza_proprio_nome_telefone
  on public.usuarios for update to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "entregador_lê_clientes_vinculados" on public.clientes;
drop policy if exists entregador_ler_clientes_vinculados on public.clientes;
create policy entregador_ler_clientes_vinculados
  on public.clientes for select to authenticated
  using (public.is_cliente_vinculado_ao_entregador(id));

                                                                                  
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('entregas-fotos', 'entregas-fotos', false, 10485760,
    array['image/jpeg', 'image/png', 'image/webp']),
  ('nfs', 'nfs', false, 10485760,
    array['application/xml', 'text/xml', 'application/pdf'])
on conflict (id) do update set public = false;

drop policy if exists app_private_objects_select_guard on storage.objects;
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

drop policy if exists app_private_objects_insert_allow on storage.objects;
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

drop policy if exists app_private_objects_insert_guard on storage.objects;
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

drop policy if exists app_private_objects_update_guard on storage.objects;
create policy app_private_objects_update_guard
  on storage.objects as restrictive for update to public
  using (bucket_id not in ('entregas-fotos', 'nfs'))
  with check (bucket_id not in ('entregas-fotos', 'nfs'));

drop policy if exists app_private_objects_delete_allow on storage.objects;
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

drop policy if exists app_private_objects_delete_guard on storage.objects;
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

do $$ begin
 if to_regclass('public.entrega_fotos') is not null then
 alter table public.entrega_fotos alter column url_publica drop not null;
 end if;
end $$;
commit;
