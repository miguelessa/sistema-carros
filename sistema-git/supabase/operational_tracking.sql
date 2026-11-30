                                                                                         
begin;
create table if not exists public.operational_estimates (
 task_key text primary key check (task_key in ('lavagem','pelicula','polimento','vitrificacao','pacote_prata','pacote_ouro','pacote_diamante','agenda')),
 estimated_minutes integer check (estimated_minutes between 1 and 10080),
 updated_at timestamptz not null default now(), updated_by uuid
);
insert into public.operational_estimates(task_key)
select unnest(array['lavagem','pelicula','polimento','vitrificacao','pacote_prata','pacote_ouro','pacote_diamante','agenda'])
on conflict do nothing;
alter table public.operational_estimates enable row level security;
revoke all on public.operational_estimates from anon, authenticated;
grant select on public.operational_estimates to authenticated;
grant update(estimated_minutes) on public.operational_estimates to authenticated;
create policy estimates_read on public.operational_estimates for select to authenticated using (auth.uid() is not null);
create policy estimates_manage on public.operational_estimates for update to authenticated
 using (public.is_supervisor() or public.is_admin()) with check (public.is_supervisor() or public.is_admin());

create table if not exists public.operational_history (
 id uuid primary key default gen_random_uuid(), entity_type text not null,
 entity_id uuid not null, veiculo_id uuid, action text not null,
 actor_id uuid, actor_name text, occurred_at timestamptz not null default now(),
 before_data jsonb, after_data jsonb
);
create index if not exists operational_history_vehicle_time on public.operational_history(veiculo_id,occurred_at desc);
alter table public.operational_history add column if not exists vehicle_label text;
create index if not exists operational_history_entity_time on public.operational_history(entity_type,entity_id,occurred_at desc);
alter table public.operational_history enable row level security;
revoke all on public.operational_history from anon, authenticated;
grant select on public.operational_history to authenticated;
create policy history_read on public.operational_history for select to authenticated using (
 public.is_staff() or actor_id = auth.uid()
);

alter table public.agenda add column if not exists concluido_em timestamptz;
alter table public.agenda add column if not exists estimated_minutes integer;
alter table public.agenda add column if not exists expected_completion timestamptz;
alter table public.servicos add column if not exists status text not null default 'pendente';

create or replace function public.track_estimate_update()
returns trigger language plpgsql set search_path = '' as $$
begin
 new.updated_at := clock_timestamp(); new.updated_by := auth.uid(); return new;
end $$;
create trigger track_estimate_update before update on public.operational_estimates
for each row execute function public.track_estimate_update();

create or replace function public.track_service_time()
returns trigger language plpgsql set search_path = '' as $$
declare
 section text; key text; current_item jsonb; previous_item jsonb;
 previous_state text; next_state text; previous_active boolean; next_active boolean;
 started timestamptz; segment_start timestamptz; completed timestamptz;
 seconds numeric; estimate integer; captured boolean; stamp timestamptz := clock_timestamp();
begin
 if tg_op='UPDATE' then
                                                                
  if jsonb_typeof(new.etapas)<>'object' or jsonb_typeof(new.pacotes)<>'object' then raise exception 'Formato de serviço inválido'; end if;
  new.etapas := coalesce(old.etapas,'{}') || new.etapas;
  new.pacotes := coalesce(old.pacotes,'{}') || new.pacotes;
 end if;
 foreach section in array array['etapas','pacotes'] loop
  if jsonb_typeof(coalesce(to_jsonb(new)->section,'{}')) <> 'object' then raise exception 'Formato de serviço inválido'; end if;
  for key,current_item in select * from jsonb_each(coalesce(to_jsonb(new)->section,'{}')) loop
   if (section='etapas' and key not in ('lavagem','pelicula','polimento','vitrificacao'))
      or (section='pacotes' and key not in ('pacote_prata','pacote_ouro','pacote_diamante')) then
    raise exception 'Etapa ou pacote inválido';
   end if;
   if jsonb_typeof(current_item)<>'object' then raise exception 'Formato de etapa inválido'; end if;
   previous_item := case when tg_op='UPDATE' then coalesce(to_jsonb(old)->section->key,'{}') else '{}'::jsonb end;
   previous_state := coalesce(previous_item->>'status','pendente');
   next_state := coalesce(current_item->>'status','pendente');
   if next_state not in ('pendente','em_andamento','concluido') then raise exception 'Status inválido'; end if;
   previous_active := section='etapas' or coalesce((previous_item->>'ativo')::boolean,false);
   next_active := section='etapas' or coalesce((current_item->>'ativo')::boolean,false);
   if not next_active then next_state := 'pendente'; end if;
   started := (previous_item->>'started_at')::timestamptz;
   segment_start := (previous_item->>'segment_started_at')::timestamptz;
   completed := (previous_item->>'completed_at')::timestamptz;
   seconds := coalesce((previous_item->>'active_seconds')::numeric,0);
   estimate := (previous_item->>'estimated_minutes')::integer;
   captured := coalesce((previous_item->>'estimate_captured')::boolean,false);
   if previous_state<>next_state or previous_active<>next_active then
    if previous_state='em_andamento' and segment_start is not null then
     seconds := seconds + greatest(0,extract(epoch from stamp-segment_start));
    end if;
    segment_start := null;
    if next_state='em_andamento' then
     started := coalesce(started,stamp); segment_start := stamp; completed := null;
    elsif next_state='concluido' then completed := stamp;
    else completed := null;
    end if;
    if not captured and next_state in ('em_andamento','concluido') then
     select estimated_minutes into estimate from public.operational_estimates where task_key=key;
     captured := true;
    end if;
    current_item := current_item || jsonb_build_object('changed_at',stamp,'changed_by',auth.uid());
   else
    current_item := (current_item-'changed_at'-'changed_by') || jsonb_build_object('changed_at',previous_item->'changed_at','changed_by',previous_item->'changed_by');
   end if;
   current_item := current_item || jsonb_build_object(
    'status',next_state,'started_at',started,'segment_started_at',segment_start,
    'completed_at',completed,'active_seconds',seconds,'estimated_minutes',estimate,'estimate_captured',captured
   );
   if section='etapas' then new.etapas := jsonb_set(coalesce(new.etapas,'{}'),array[key],current_item);
   else new.pacotes := jsonb_set(coalesce(new.pacotes,'{}'),array[key],current_item); end if;
  end loop;
 end loop;
 if (select count(*)=4 from jsonb_each(new.etapas) where value->>'status'='concluido')
    and not exists(select 1 from jsonb_each(new.pacotes) where coalesce((value->>'ativo')::boolean,false) and value->>'status'<>'concluido') then
  new.status := 'concluido';
 elsif exists(select 1 from jsonb_each(new.etapas) where value->>'status' in ('em_andamento','concluido'))
    or exists(select 1 from jsonb_each(new.pacotes) where coalesce((value->>'ativo')::boolean,false) and value->>'status' in ('em_andamento','concluido')) then
  new.status := 'em_andamento';
 else new.status := 'pendente'; end if;
 new.updated_at := stamp;
 return new;
end $$;
create trigger track_service_time before insert or update on public.servicos
for each row execute function public.track_service_time();

create or replace function public.track_agenda_time()
returns trigger language plpgsql set search_path = '' as $$
begin
 if tg_op='INSERT' then
  new.concluido_em := case when new.status='concluido' then clock_timestamp() else null end;
  select estimated_minutes into new.estimated_minutes from public.operational_estimates where task_key='agenda';
 else
  new.concluido_em := old.concluido_em;
  if new.status is distinct from old.status then
   new.concluido_em := case when new.status='concluido' then clock_timestamp() else null end;
  end if;
  new.estimated_minutes := old.estimated_minutes;
  if new.data is distinct from old.data or new.hora is distinct from old.hora then
   select estimated_minutes into new.estimated_minutes from public.operational_estimates where task_key='agenda';
  end if;
 end if;
 new.expected_completion := case when new.data is not null and new.hora is not null and new.estimated_minutes is not null
  then ((new.data + new.hora) at time zone 'America/Sao_Paulo') + make_interval(mins=>new.estimated_minutes)
  else null end;
 new.updated_at := clock_timestamp();
 return new;
end $$;
create trigger track_agenda_time before insert or update on public.agenda
for each row execute function public.track_agenda_time();

create or replace function public.record_operational_action()
returns trigger language plpgsql security definer set search_path = '' as $$
declare before_json jsonb; after_json jsonb; actor text; entity uuid; vehicle uuid; vehicle_label_snapshot text;
begin
 before_json := case when tg_op<>'INSERT' then to_jsonb(old) else null end;
 after_json := case when tg_op<>'DELETE' then to_jsonb(new) else null end;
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
create trigger record_service_action after insert or update or delete on public.servicos
for each row execute function public.record_operational_action();

create or replace function public.sync_tracked_service_vehicle()
returns trigger language plpgsql security definer set search_path = '' as $$
declare package_label text;
begin
 select case key when 'pacote_prata' then 'Prata' when 'pacote_ouro' then 'Gold' when 'pacote_diamante' then 'Diamante' end
 into package_label from jsonb_each(new.pacotes) where coalesce((value->>'ativo')::boolean,false) limit 1;
 update public.veiculos set
  estetica_concluida = new.status='concluido', pacote=package_label,
  status=case when status in ('Em serviço','Atrasado') and new.status='concluido' then 'Pronto'
    when status='Pronto' and new.status<>'concluido' then 'Em serviço' else status end
 where id=new.veiculo_id;
 return new;
end $$;
create trigger sync_tracked_service_vehicle after insert or update on public.servicos
for each row execute function public.sync_tracked_service_vehicle();
create trigger record_agenda_action after insert or update or delete on public.agenda
for each row execute function public.record_operational_action();
create trigger record_estimate_action after update on public.operational_estimates
for each row execute function public.record_operational_action();

revoke all on function public.track_estimate_update() from public,anon,authenticated;
revoke all on function public.track_service_time() from public,anon,authenticated;
revoke all on function public.track_agenda_time() from public,anon,authenticated;
revoke all on function public.record_operational_action() from public,anon,authenticated;
revoke all on function public.sync_tracked_service_vehicle() from public,anon,authenticated;
do $$ begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime')
 and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='servicos') then
  alter publication supabase_realtime add table public.servicos;
 end if;
end $$;
commit;
