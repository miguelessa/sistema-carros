                                                                                   
begin;

                                                                      
create schema if not exists app_private;
revoke all on schema app_private from public,anon,authenticated;
create table if not exists app_private.sessions (
 session_id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade,
 last_activity timestamptz not null default clock_timestamp(), revoked boolean not null default false
);
revoke all on app_private.sessions from public,anon,authenticated;
create or replace function public.app_session_valid()
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from app_private.sessions s
  where s.session_id::text=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id')
   and s.user_id=auth.uid() and not s.revoked
   and exists(select 1 from auth.sessions a where a.id=s.session_id and a.user_id=s.user_id)
   and s.last_activity>statement_timestamp()-interval '5 minutes');
$$;
create or replace function public.app_session_start()
returns boolean language plpgsql security definer set search_path='' as $$
declare sid uuid; begin
 sid:=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id')::uuid;
 if sid is null or not exists(select 1 from public.usuarios where id=auth.uid() and ativo) then
  raise exception 'Sessão inválida.' using errcode='42501'; end if;
 insert into app_private.sessions(session_id,user_id) values(sid,auth.uid()) on conflict do nothing;
 if not public.app_session_valid() then raise exception 'Sessão expirada. Entre novamente.' using errcode='42501'; end if;
 return true;
end $$;
create or replace function public.app_session_touch()
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not public.is_active_user() then raise exception 'Sessão expirada.' using errcode='42501'; end if;
 update app_private.sessions set last_activity=clock_timestamp()
 where session_id::text=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id') and user_id=auth.uid() and not revoked;
 return true;
end $$;
create or replace function public.app_session_end()
returns void language sql security definer set search_path='' as $$
 update app_private.sessions set revoked=true
 where session_id::text=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id') and user_id=auth.uid();
$$;
create or replace function public.is_active_user()
returns boolean language sql stable security definer set search_path='' as $$
 select public.app_session_valid() and exists(select 1 from public.usuarios where id=auth.uid() and ativo);
$$;
create or replace function public.current_perfil()
returns text language sql stable security definer set search_path='' as $$
 select perfil from public.usuarios where id=auth.uid() and ativo and public.app_session_valid();
$$;
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path='' as $$
 select public.is_active_user() and exists(select 1 from public.usuarios where id=auth.uid() and perfil='operador' and nivel='admin');
$$;
create or replace function public.is_operador()
returns boolean language sql stable security definer set search_path='' as $$
 select public.is_active_user() and public.current_perfil()='operador';
$$;
create or replace function public.is_supervisor()
returns boolean language sql stable security definer set search_path='' as $$
 select public.is_active_user() and public.current_perfil()='supervisor';
$$;
create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path='' as $$
 select public.is_active_user() and public.current_perfil() in ('operador','supervisor');
$$;
create or replace function public.revoke_disabled_sessions()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not new.ativo then update app_private.sessions set revoked=true where user_id=new.id; end if;
 return new;
end $$;
drop trigger if exists revoke_disabled_sessions on public.usuarios;
create trigger revoke_disabled_sessions after update of ativo on public.usuarios
 for each row execute function public.revoke_disabled_sessions();
create or replace function public.revoke_user_app_sessions(p_user_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin() or not public.is_active_user() then raise exception 'Acesso negado.' using errcode='42501'; end if;
 update app_private.sessions set revoked=true where user_id=p_user_id;
 insert into public.logs(tipo,acao,recurso,recurso_id,usuario_id,detalhes)
 values('Auth','revogar_sessoes','usuarios',p_user_id::text,auth.uid(),jsonb_build_object('origem','backend'));
end $$;
                                                                           
do $$ declare t text; begin
 for t in select tablename from pg_tables where schemaname='public' loop
  execute format('alter table public.%I enable row level security',t);
  execute format('drop policy if exists session_guard on public.%I',t);
  execute format('create policy session_guard on public.%I as restrictive for all to public using(public.is_active_user()) with check(public.is_active_user())',t);
 end loop;
end $$;

create or replace function public.has_permission(p_key text)
returns boolean language sql stable security definer set search_path='' as $$
 select public.is_active_user() and exists(select 1 from public.usuarios u where u.id=auth.uid() and (
  (u.perfil='operador' and u.nivel='admin') or (
   u.permissoes @> jsonb_build_array(p_key) and (
    (u.perfil in ('operador','supervisor') and p_key in ('veiculo.alterar_pacote','veiculo.alterar_status'))
    or (u.perfil='supervisor' and p_key in ('cliente.editar','cliente.excluir'))
    or (u.perfil='entregador' and p_key in ('entrega.iniciar','entrega.concluir'))
   )
  )
 ));
$$;
create or replace function public.guard_operation_permission()
returns trigger language plpgsql set search_path='' as $$
begin
 if auth.uid() is null then return coalesce(new,old); end if;
                                                                                           
 if current_user in ('authenticated','anon') and tg_table_name in ('veiculos','entregas') then
  if tg_op='INSERT' and to_jsonb(new)->>'status'='Entregue' then
   raise exception 'Use o fluxo de conclusão da entrega.' using errcode='42501'; end if;
  if tg_op='UPDATE' and ((to_jsonb(new)->>'status'='Entregue' or to_jsonb(old)->>'status'='Entregue')
    and (to_jsonb(new)->'status') is distinct from (to_jsonb(old)->'status')) then
   raise exception 'Use o fluxo de conclusão da entrega.' using errcode='42501'; end if;
  if tg_table_name='entregas' and (
   (tg_op='INSERT' and (to_jsonb(new)->>'concluida_em' is not null or to_jsonb(new)->>'conclusao_request_id' is not null or to_jsonb(new)->>'check_list_completa'='true' or to_jsonb(new)->>'satisfacao_preenchida'='true'))
   or (tg_op='UPDATE' and ((to_jsonb(new)->'concluida_em') is distinct from (to_jsonb(old)->'concluida_em')
    or (to_jsonb(new)->'conclusao_request_id') is distinct from (to_jsonb(old)->'conclusao_request_id')
    or (to_jsonb(new)->'check_list_completa') is distinct from (to_jsonb(old)->'check_list_completa') or (to_jsonb(new)->'satisfacao_preenchida') is distinct from (to_jsonb(old)->'satisfacao_preenchida')))) then
   raise exception 'Campos de conclusão protegidos.' using errcode='42501'; end if;
  if tg_table_name='veiculos' and (
   (tg_op='INSERT' and (to_jsonb(new)->>'assinatura' is not null or to_jsonb(new)->>'assinado_em' is not null or to_jsonb(new)->>'nome_assinante' is not null))
   or (tg_op='UPDATE' and ((to_jsonb(new)->'assinatura') is distinct from (to_jsonb(old)->'assinatura') or (to_jsonb(new)->'assinado_em') is distinct from (to_jsonb(old)->'assinado_em')
    or (to_jsonb(new)->'nome_assinante') is distinct from (to_jsonb(old)->'nome_assinante') or (to_jsonb(old)->>'status'='Entregue' and (to_jsonb(new)->'data_entrega') is distinct from (to_jsonb(old)->'data_entrega'))))) then
   raise exception 'Comprovante de entrega protegido.' using errcode='42501'; end if;
 end if;
 if tg_table_name in ('clientes','clientes_documento') then
  if not public.has_permission(case when tg_op='DELETE' then 'cliente.excluir' else 'cliente.editar' end) then
   raise exception 'Permissão de cliente negada.' using errcode='42501'; end if;
 elsif tg_table_name='veiculos' then
                                                                                                   
  if public.current_perfil()='entregador' then
   if not public.has_permission('entrega.concluir') then raise exception 'Conclusão não autorizada.' using errcode='42501'; end if;
  else
   if (tg_op<>'UPDATE' or new.status is distinct from old.status) and not public.has_permission('veiculo.alterar_status') then
    raise exception 'Alteração de status não autorizada.' using errcode='42501'; end if;
   if (tg_op<>'UPDATE' or new.pacote is distinct from old.pacote or new.estetica_concluida is distinct from old.estetica_concluida)
    and not public.has_permission('veiculo.alterar_pacote') then raise exception 'Pacote não autorizado.' using errcode='42501'; end if;
  end if;
 elsif tg_table_name='servicos' then
  if not public.has_permission('veiculo.alterar_pacote') or not public.has_permission('veiculo.alterar_status') then
   raise exception 'Serviços exigem permissão de pacote e status.' using errcode='42501'; end if;
 elsif tg_table_name in ('agenda','entregas') and public.current_perfil()='entregador' then
  if not public.has_permission(case when tg_op='UPDATE' and
    ((tg_table_name='entregas' and to_jsonb(new)->>'status'='Entregue') or
     (tg_table_name='agenda' and to_jsonb(new)->>'status'='concluido')) then 'entrega.concluir' else 'entrega.iniciar' end) then
   raise exception 'Operação de entrega não autorizada.' using errcode='42501'; end if;
 end if;
 return coalesce(new,old);
end $$;
do $$ declare t text; begin
 foreach t in array array['clientes','clientes_documento','veiculos','servicos','agenda','entregas'] loop
  execute format('drop trigger if exists guard_operation_permission on public.%I',t);
  execute format('create trigger guard_operation_permission before insert or update or delete on public.%I for each row execute function public.guard_operation_permission()',t);
 end loop;
end $$;

                                                                                   
create table if not exists public.notificacao_leituras (
 notificacao_id uuid not null references public.notificacoes(id) on delete cascade,
 usuario_id uuid not null references auth.users(id) on delete cascade,
 lida_em timestamptz not null default now(), primary key(notificacao_id,usuario_id)
);
alter table public.notificacao_leituras enable row level security;
revoke all on public.notificacao_leituras from public,anon,authenticated;
grant select on public.notificacao_leituras to authenticated;
drop policy if exists own_receipts on public.notificacao_leituras;
create policy own_receipts on public.notificacao_leituras for select to authenticated using(usuario_id=auth.uid() and public.is_active_user());
revoke update(lida) on public.notificacoes from authenticated;
create or replace function public.marcar_notificacoes_lidas(p_ids uuid[])
returns integer language plpgsql security definer set search_path='' as $$
declare total integer; begin
 if not public.is_active_user() or coalesce(cardinality(p_ids),0)>500 then raise exception 'Requisição inválida.' using errcode='42501'; end if;
 insert into public.notificacao_leituras(notificacao_id,usuario_id)
 select n.id,auth.uid() from public.notificacoes n where n.id=any(p_ids) and (
  public.is_admin() or n.usuario_id=auth.uid() or n.escopo='todos' or
  (n.escopo='todos_operadores' and public.is_staff()) or
  (n.escopo='todos_entregadores' and public.current_perfil()='entregador'))
 on conflict do nothing;
 get diagnostics total=row_count; return total;
end $$;

                                                                                 
create table if not exists public.data_retention_policy (
 resource text primary key check(resource in ('fotos','assinaturas','documentos','logs','backups')),
 retention_days integer check(retention_days between 1 and 36500),
 updated_at timestamptz not null default now()
);
insert into public.data_retention_policy(resource) values('fotos'),('assinaturas'),('documentos'),('logs'),('backups') on conflict do nothing;
alter table public.data_retention_policy enable row level security;
revoke all on public.data_retention_policy from public,anon,authenticated;
grant select,update(retention_days) on public.data_retention_policy to authenticated;
drop policy if exists retention_admin on public.data_retention_policy;
create policy retention_admin on public.data_retention_policy for all to authenticated using(public.is_admin() and public.is_active_user()) with check(public.is_admin() and public.is_active_user());

                                                                                                       
create table if not exists app_private.checklist_requirements (topic text not null, item text not null, primary key(topic,item));
revoke all on app_private.checklist_requirements from public,anon,authenticated;
insert into app_private.checklist_requirements(topic,item) values
('pdi','Modo Transporte Desativado'),
('pdi','Sem Avarias'),
('pdi','Capa/Laço'),
('pdi','Limpeza e Higienização'),
('pdi','Polimento para veículo nas cores preta e azul'),
('pdi','Ar condicionado'),
('pdi','Multimídia'),
('pdi','Luzes / Painel'),
('pdi','Funcionamento dos vidros, teto solar, travas de segurança, bancos e rolantes'),
('pdi','Reservatório do limpador de parabrisa abastecido'),
('pdi','Calibração dos pneus'),
('equipamentos','Chave reserva e principal'),
('equipamentos','Tapetes'),
('equipamentos','Wallbox ou carregador portátil'),
('equipamentos','KIT SOS'),
('equipamentos','Carregamento mínimo 80%'),
('equipamentos','Ativação do APP'),
('equipamentos','Limpador de parabrisa definitivo'),
('equipamentos','Atualização do APP multimídia'),
('documentacao','NF''s'),
('documentacao','Seguro'),
('documentacao','Emplacamento'),
('documentacao','Manual (Guia rápido, manual, garantia e certificado)')
on conflict do nothing;

alter table public.entregas add column if not exists conclusao_request_id uuid;
revoke insert,update,delete on public.entrega_fotos,public.entrega_checklist,public.entrega_satisfacao from public,anon,authenticated;
create or replace function public.concluir_entrega_atomica(p_entrega_id uuid,p_request_id uuid,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare e public.entregas; v public.veiculos; item jsonb; photos jsonb; checks jsonb; ratings jsonb; signature text; begin
 if not public.is_active_user() or p_request_id is null or p_payload is null or jsonb_typeof(p_payload)<>'object'
  or octet_length(p_payload::text)>2097152 then raise exception 'Requisição inválida.' using errcode='42501'; end if;
 select * into e from public.entregas where id=p_entrega_id for update;
 if not found or not (public.is_staff() or (e.motorista_id=auth.uid() and public.is_veiculo_atribuido(e.veiculo_id,e.cliente_id)))
  or not public.has_permission('entrega.concluir') then raise exception 'Entrega não autorizada.' using errcode='42501'; end if;
 if e.status='Entregue' then
  if e.conclusao_request_id=p_request_id then return jsonb_build_object('id',e.id,'veiculo_id',e.veiculo_id,'placa',e.placa); end if;
  raise exception 'Entrega já concluída.' using errcode='23505';
 end if;
 select * into v from public.veiculos where id=e.veiculo_id for update;
 if not found or v.status<>'Pronto' then raise exception 'Veículo não está pronto.' using errcode='22023'; end if;
 photos:=coalesce(p_payload->'fotos','[]'); checks:=coalesce(p_payload->'checklist','[]'); ratings:=coalesce(p_payload->'satisfacao','[]');
 if jsonb_typeof(photos)<>'array' or jsonb_typeof(checks)<>'array' or jsonb_typeof(ratings)<>'array' then
  raise exception 'Formato inválido.' using errcode='22023'; end if;
 if jsonb_array_length(photos) not between 1 and 5 or jsonb_array_length(checks) not between 3 and 500 or jsonb_array_length(ratings)<>3 then
  raise exception 'Limite de anexos excedido.' using errcode='22023'; end if;
 signature:=nullif(p_payload->>'assinatura','');
 if signature is null or length(signature)>1048576 or signature !~ '^data:image/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$' then
  raise exception 'Assinatura inválida.' using errcode='22023'; end if;
 if length(trim(coalesce(p_payload->>'observacoes','')))<3 or length(trim(coalesce(p_payload->>'nome_assinante','')))<2 then
  raise exception 'Preencha o assinante e as observações.' using errcode='22023'; end if;
 if exists(select 1 from app_private.checklist_requirements required
  where not exists(select 1 from jsonb_array_elements(checks) c where c->>'topico'=required.topic and c->>'item'=required.item and jsonb_typeof(c->'resposta')='boolean'))
  or exists(select 1 from jsonb_array_elements(checks) c where jsonb_typeof(c->'resposta') is distinct from 'boolean') then
   raise exception 'Checklist incompleto.' using errcode='22023'; end if;
 if exists(select 1 from unnest(array['vendedor','entregador','loja']) category
  where not exists(select 1 from jsonb_array_elements(ratings) r where r->>'categoria'=category)) then
   raise exception 'Avaliação incompleta.' using errcode='22023'; end if;
 for item in select value from jsonb_array_elements(photos) loop
  if split_part(item->>'storage_path','/',1)<>e.id::text or not exists(
   select 1 from storage.objects o where bucket_id='entregas-fotos' and name=item->>'storage_path'
    and (public.is_staff() or coalesce(to_jsonb(o)->>'owner_id',to_jsonb(o)->>'owner')=auth.uid()::text)) then
   raise exception 'Foto não autorizada ou ausente.' using errcode='42501'; end if;
  insert into public.entrega_fotos(entrega_id,storage_path,url_publica,content_type,size_bytes)
   values(e.id,item->>'storage_path',null,item->>'content_type',(item->>'size_bytes')::bigint);
 end loop;
 for item in select value from jsonb_array_elements(checks) loop
  insert into public.entrega_checklist(entrega_id,topico,item,resposta,observacao)
   values(e.id,left(item->>'topico',100),left(item->>'item',500),(item->>'resposta')::boolean,left(item->>'observacao',2000));
 end loop;
 for item in select value from jsonb_array_elements(ratings) loop
  insert into public.entrega_satisfacao(entrega_id,categoria,nivel,observacao)
   values(e.id,left(item->>'categoria',100),(item->>'nivel')::integer,left(item->>'observacao',2000));
 end loop;
 update public.veiculos set status='Entregue',data_entrega=(clock_timestamp() at time zone 'America/Sao_Paulo')::date,
  assinatura=signature,nome_assinante=left(p_payload->>'nome_assinante',200),assinado_em=case when signature is not null then clock_timestamp() end where id=v.id;
 update public.entregas set status='Entregue',saida=clock_timestamp(),concluida_em=clock_timestamp(),
  observacoes=left(p_payload->>'observacoes',5000),check_list_completa=jsonb_array_length(checks)>0,
  satisfacao_preenchida=jsonb_array_length(ratings)>0,conclusao_request_id=p_request_id where id=e.id;
 return jsonb_build_object('id',e.id,'veiculo_id',e.veiculo_id,'placa',e.placa);
end $$;

                                                                                                                     
create or replace function public.audit_redact(p_data jsonb)
returns jsonb language sql immutable set search_path='' as $$
 select p_data-array['assinatura','cpf_cnpj','telefone','email','nome','nome_assinante','corpo','observacoes','detalhes','descricao','local','servicos','origem','destino','motorista'];
$$;
create or replace function public.record_data_audit()
returns trigger language plpgsql security definer set search_path='' as $$
declare b jsonb; a jsonb; begin
 b:=case when tg_op<>'INSERT' then public.audit_redact(to_jsonb(old)) end;
 a:=case when tg_op<>'DELETE' then public.audit_redact(to_jsonb(new)) end;
 insert into public.logs(tipo,acao,recurso,recurso_id,usuario_id,antes,depois,detalhes)
 values(tg_table_name,lower(tg_op),tg_table_name,coalesce(a->>'id',b->>'id'),auth.uid(),b,a,jsonb_build_object('origem','trigger_banco'));
 return coalesce(new,old);
end $$;

create or replace function public.record_operational_action()
returns trigger language plpgsql security definer set search_path = '' as $$
declare before_json jsonb; after_json jsonb; actor text; entity uuid; vehicle uuid; vehicle_label_snapshot text;
begin
 before_json := case when tg_op<>'INSERT' then public.audit_redact(to_jsonb(old)) else null end;
 after_json := case when tg_op<>'DELETE' then public.audit_redact(to_jsonb(new)) else null end;
 entity := coalesce((after_json->>'id')::uuid,(before_json->>'id')::uuid);
 if tg_table_name='operational_estimates' then
  entity := md5(coalesce(after_json->>'task_key',before_json->>'task_key'))::uuid;
 end if;
 vehicle := coalesce((after_json->>'veiculo_id')::uuid,(before_json->>'veiculo_id')::uuid);
 select nome into actor from public.usuarios where id=auth.uid();
 select modelo || ' · ' || coalesce(placa,'Sem placa') into vehicle_label_snapshot from public.veiculos where id=vehicle;
 insert into public.operational_history(entity_type,entity_id,veiculo_id,vehicle_label,action,actor_id,actor_name,before_data,after_data)
 values(tg_table_name,entity,vehicle,vehicle_label_snapshot,tg_op,auth.uid(),actor,before_json,after_json);
 return coalesce(new,old);
end $$;

create or replace function public.registrar_evento_cliente(p_evento jsonb)
returns public.logs language plpgsql security definer set search_path='' as $$
declare result public.logs; begin
 if not public.is_active_user() or p_evento is null or jsonb_typeof(p_evento)<>'object' then
  raise exception 'Requisição inválida.' using errcode='42501'; end if;
 insert into public.logs(tipo,acao,recurso,recurso_id,usuario_id,detalhes)
 values('evento_cliente',left(coalesce(p_evento->>'acao','evento'),80),left(p_evento->>'recurso',200),
  left(p_evento->>'recurso_id',100),auth.uid(),jsonb_build_object('origem','cliente_nao_verificado')) returning * into result;
 return result;
end $$;

                                                                                               
create table if not exists app_private.admin_requests(user_id uuid not null,requested_at timestamptz not null default now());
create or replace function public.admin_auth_admit()
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not public.is_active_user() or not public.is_admin() then raise exception 'Acesso administrativo negado.' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 if (select count(*) from app_private.admin_requests where user_id=auth.uid() and requested_at>now()-interval '1 minute')>=10 then
  raise exception 'Limite de operações administrativas atingido.' using errcode='P0001'; end if;
 delete from app_private.admin_requests where requested_at<now()-interval '1 day';
 insert into app_private.admin_requests(user_id) values(auth.uid());
 return true;
end $$;

                                                                                                             
do $$ declare f record; begin
 for f in select p.oid::regprocedure as signature,p.proname,p.prorettype='trigger'::regtype as is_trigger
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prosecdef loop
  execute format('revoke all on function %s from public,anon',f.signature);
  if not f.is_trigger and f.proname=any(array['is_active_user','current_perfil','is_admin',
   'is_entregador','is_operador','is_operador_or_admin','is_staff','is_supervisor','is_veiculo_atribuido',
   'is_cliente_vinculado_ao_entregador','atribuir_entregador','registrar_evento_cliente','app_session_valid',
   'app_session_start','app_session_touch','app_session_end','has_permission','marcar_notificacoes_lidas',
   'admin_auth_admit','concluir_entrega_atomica','revoke_user_app_sessions']) then
   execute format('grant execute on function %s to authenticated',f.signature);
  else execute format('revoke all on function %s from authenticated',f.signature); end if;
 end loop;
                                                                
 for f in select tablename from pg_tables where schemaname='public' loop
  execute format('revoke all on public.%I from anon',f.tablename);
 end loop;
 if to_regprocedure('public.tg_set_updated_at()') is not null then alter function public.tg_set_updated_at() set search_path=''; end if;
 if to_regprocedure('public.touch_updated_at()') is not null then alter function public.touch_updated_at() set search_path=''; end if;
end $$;
commit;
