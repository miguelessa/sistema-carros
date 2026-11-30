                                                                                                       
                                                                                                
begin;

create or replace function public.is_active_user()
returns boolean language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.usuarios where id=auth.uid() and ativo=true);
$$;
create or replace function public.current_perfil()
returns text language sql stable security definer set search_path = '' as $$
 select perfil from public.usuarios where id=auth.uid() and ativo=true;
$$;
revoke all on function public.is_active_user(), public.current_perfil() from public;
grant execute on function public.is_active_user(), public.current_perfil() to anon, authenticated;

alter table public.agenda add column if not exists atribuicao_autorizada boolean not null default false;
alter table public.entregas add column if not exists atribuicao_autorizada boolean not null default false;

                                                                                                
create or replace function public.is_veiculo_atribuido(p_veiculo_id uuid, p_cliente_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
 select public.current_perfil()='entregador' and exists (
  select 1 from public.veiculos v where v.id=p_veiculo_id
  and v.cliente_id is not distinct from p_cliente_id and (
   exists(select 1 from public.agenda a where a.veiculo_id=v.id
    and a.cliente_id is not distinct from v.cliente_id
    and a.entregador_id=auth.uid() and a.atribuicao_autorizada)
   or exists(select 1 from public.entregas e where e.veiculo_id=v.id
    and e.cliente_id is not distinct from v.cliente_id
    and e.motorista_id=auth.uid() and e.atribuicao_autorizada)
  )
 );
$$;
revoke all on function public.is_veiculo_atribuido(uuid,uuid) from public;
grant execute on function public.is_veiculo_atribuido(uuid,uuid) to authenticated;

create or replace function public.is_cliente_vinculado_ao_entregador(p_cliente_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
 select public.current_perfil()='entregador' and exists(
  select 1 from public.veiculos v where v.cliente_id=p_cliente_id
   and public.is_veiculo_atribuido(v.id,v.cliente_id)
 );
$$;

create or replace function public.guard_delivery_assignment()
returns trigger language plpgsql set search_path = '' as $$
begin
 if public.is_staff() or auth.uid() is null then
                                                                                                     
  if tg_op='INSERT' then new.atribuicao_autorizada := true; end if;
  new.atribuicao_autorizada := new.atribuicao_autorizada and new.veiculo_id is not null and
   (case when tg_table_name='agenda' then to_jsonb(new)->>'entregador_id'
    else to_jsonb(new)->>'motorista_id' end) is not null;
  return new;
 end if;
 if tg_op='INSERT' then
  if new.atribuicao_autorizada then raise exception 'Atribuição exige autorização da equipe.' using errcode='42501'; end if;
 else
  if new.id is distinct from old.id or new.created_at is distinct from old.created_at
   or new.atribuicao_autorizada is distinct from old.atribuicao_autorizada
   or new.veiculo_id is distinct from old.veiculo_id or new.cliente_id is distinct from old.cliente_id
   or (tg_table_name='agenda' and (to_jsonb(new)->'entregador_id') is distinct from (to_jsonb(old)->'entregador_id'))
   or (tg_table_name='entregas' and (to_jsonb(new)->'motorista_id') is distinct from (to_jsonb(old)->'motorista_id')) then
   raise exception 'Somente a equipe pode alterar a atribuição.' using errcode='42501';
  end if;
 end if;
 if not coalesce(public.is_veiculo_atribuido(new.veiculo_id,new.cliente_id),false) then
  raise exception 'Veículo sem atribuição autorizada para este entregador.' using errcode='42501';
 end if;
 return new;
end $$;
drop trigger if exists guard_delivery_assignment on public.agenda;
create trigger guard_delivery_assignment before insert or update on public.agenda
 for each row execute function public.guard_delivery_assignment();
drop trigger if exists guard_delivery_assignment on public.entregas;
create trigger guard_delivery_assignment before insert or update on public.entregas
 for each row execute function public.guard_delivery_assignment();

                                                                                                   
drop policy if exists assignment_guard on public.agenda;
create policy assignment_guard on public.agenda as restrictive for all to authenticated
 using (public.is_staff() or (entregador_id=auth.uid() and public.is_veiculo_atribuido(veiculo_id,cliente_id)))
 with check (public.is_staff() or (entregador_id=auth.uid() and public.is_veiculo_atribuido(veiculo_id,cliente_id)));
drop policy if exists assignment_guard on public.entregas;
create policy assignment_guard on public.entregas as restrictive for all to authenticated
 using (public.is_staff() or (motorista_id=auth.uid() and public.is_veiculo_atribuido(veiculo_id,cliente_id)))
 with check (public.is_staff() or (motorista_id=auth.uid() and public.is_veiculo_atribuido(veiculo_id,cliente_id)));
drop policy if exists assigned_vehicle_update on public.veiculos;
create policy assigned_vehicle_update on public.veiculos as restrictive for update to authenticated
 using (public.is_staff() or public.is_veiculo_atribuido(id,cliente_id))
 with check (public.is_staff() or public.is_veiculo_atribuido(id,cliente_id));
drop policy if exists assigned_client_read on public.clientes;
create policy assigned_client_read on public.clientes as restrictive for select to authenticated
 using (public.is_staff() or public.is_cliente_vinculado_ao_entregador(id));

create or replace function public.guard_driver_vehicle_update()
returns trigger language plpgsql set search_path = '' as $$
begin
 if public.is_staff() or auth.uid() is null then return new; end if;
 if not coalesce(public.is_veiculo_atribuido(old.id,old.cliente_id),false)
  or (to_jsonb(new)-array['status','data_entrega','assinatura','nome_assinante','assinado_em','updated_at'])
   is distinct from (to_jsonb(old)-array['status','data_entrega','assinatura','nome_assinante','assinado_em','updated_at'])
  or old.status<>'Pronto' or new.status<>'Entregue' then
  raise exception 'Entregador só pode concluir um veículo pronto e atribuído.' using errcode='42501';
 end if;
 new.data_entrega := (clock_timestamp() at time zone 'America/Sao_Paulo')::date;
 new.assinado_em := case when new.assinatura is not null then clock_timestamp() else null end;
 return new;
end $$;
drop trigger if exists guard_driver_vehicle_update on public.veiculos;
create trigger guard_driver_vehicle_update before update on public.veiculos
 for each row execute function public.guard_driver_vehicle_update();

                                                                       
do $$ declare t text; begin
 foreach t in array array['usuarios','admin_emails','supervisor_emails','clientes','clientes_documento',
  'veiculos','agenda','entregas','solicitacoes','servicos','notificacoes','nfe_uploads',
  'entrega_fotos','entrega_checklist','entrega_satisfacao','logs','operational_history','operational_estimates'] loop
  if to_regclass('public.'||t) is not null then
   execute format('revoke all on public.%I from anon',t);
   execute format('drop policy if exists active_account_guard on public.%I',t);
   execute format('create policy active_account_guard on public.%I as restrictive for all to public using (public.is_active_user()) with check (public.is_active_user())',t);
  end if;
 end loop;
end $$;
drop policy if exists active_account_storage_guard on storage.objects;
create policy active_account_storage_guard on storage.objects as restrictive for all to public
 using (bucket_id not in ('entregas-fotos','nfs') or public.is_active_user())
 with check (bucket_id not in ('entregas-fotos','nfs') or public.is_active_user());

                                                                                                
revoke update on public.notificacoes from public,anon,authenticated;
do $$ declare c text; begin
 for c in select column_name from information_schema.columns where table_schema='public' and table_name='notificacoes' loop
  execute format('revoke update(%I) on public.notificacoes from public,anon,authenticated',c);
 end loop;
end $$;
grant update(lida) on public.notificacoes to authenticated;

                                                                                
revoke insert,update,delete,truncate on public.logs from public,anon,authenticated;
drop policy if exists audit_insert_guard on public.logs;
create policy audit_insert_guard on public.logs as restrictive for insert to public with check(false);
drop policy if exists audit_update_guard on public.logs;
create policy audit_update_guard on public.logs as restrictive for update to public using(false) with check(false);
drop policy if exists audit_delete_guard on public.logs;
create policy audit_delete_guard on public.logs as restrictive for delete to public using(false);

create or replace function public.record_data_audit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare b jsonb; a jsonb;
begin
 b:=case when tg_op<>'INSERT' then to_jsonb(old) else null end;
 a:=case when tg_op<>'DELETE' then to_jsonb(new) else null end;
 insert into public.logs(tipo,acao,recurso,recurso_id,usuario_id,antes,depois,detalhes)
 values(tg_table_name,lower(tg_op),tg_table_name,coalesce(a->>'id',b->>'id'),auth.uid(),b,a,
  jsonb_build_object('origem','trigger_banco'));
 return coalesce(new,old);
end $$;
do $$ declare t text; begin
 foreach t in array array['usuarios','clientes','veiculos','agenda','entregas','servicos','notificacoes','solicitacoes'] loop
  execute format('drop trigger if exists record_data_audit on public.%I',t);
  execute format('create trigger record_data_audit after insert or update or delete on public.%I for each row execute function public.record_data_audit()',t);
 end loop;
end $$;

                                                                                             
create or replace function public.registrar_evento_cliente(p_evento jsonb)
returns public.logs language plpgsql security definer set search_path = '' as $$
declare result public.logs;
begin
 if not public.is_active_user() then raise exception 'Conta sem acesso.' using errcode='42501'; end if;
 if p_evento is null or jsonb_typeof(p_evento)<>'object' or octet_length(p_evento::text)>65536 then
  raise exception 'Evento inválido ou muito grande.' using errcode='22023';
 end if;
 insert into public.logs(tipo,acao,recurso,recurso_id,usuario_id,detalhes)
 values('evento_cliente',left(coalesce(p_evento->>'acao','evento'),80),left(p_evento->>'recurso',200),
  left(p_evento->>'recurso_id',100),auth.uid(),jsonb_build_object('origem','cliente_nao_verificado','declaracao',p_evento))
 returning * into result;
 return result;
end $$;
revoke all on function public.registrar_evento_cliente(jsonb) from public,anon;
grant execute on function public.registrar_evento_cliente(jsonb) to authenticated;
revoke all on function public.guard_delivery_assignment(),public.guard_driver_vehicle_update(),public.record_data_audit() from public,anon,authenticated;
                                                                                     
create or replace function public.atribuir_entregador(p_veiculo_id uuid,p_entregador_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.veiculos;
begin
 if not public.is_active_user() or not public.is_staff() then raise exception 'Somente a equipe pode atribuir entregadores.' using errcode='42501'; end if;
 select * into v from public.veiculos where id=p_veiculo_id for update;
 if not found then raise exception 'Veículo não encontrado.' using errcode='22023'; end if;
 if not exists(select 1 from public.usuarios where id=p_entregador_id and perfil='entregador' and ativo) then
  raise exception 'Entregador inválido ou inativo.' using errcode='22023';
 end if;
 update public.agenda set atribuicao_autorizada=false where veiculo_id=v.id and atribuicao_autorizada;
 update public.entregas set atribuicao_autorizada=false where veiculo_id=v.id and atribuicao_autorizada;
 update public.agenda set atribuicao_autorizada=true where veiculo_id=v.id and entregador_id=p_entregador_id
  and cliente_id is not distinct from v.cliente_id;
 update public.entregas set atribuicao_autorizada=true where veiculo_id=v.id and motorista_id=p_entregador_id
  and cliente_id is not distinct from v.cliente_id;
 if not exists(select 1 from public.entregas where veiculo_id=v.id and motorista_id=p_entregador_id
  and cliente_id is not distinct from v.cliente_id and status<>'Cancelado') then
  insert into public.entregas(veiculo_id,cliente_id,motorista_id,motorista,placa,status)
   select v.id,v.cliente_id,u.id,u.nome,v.placa,'Pendente' from public.usuarios u where u.id=p_entregador_id;
 end if;
end $$;
revoke all on function public.atribuir_entregador(uuid,uuid) from public,anon;
grant execute on function public.atribuir_entregador(uuid,uuid) to authenticated;
commit;
