import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { checklistTopicos } from '../src/data/constants.js'
import { PGlite } from '@electric-sql/pglite'

const root=process.env.SECURITY_SOURCE_ROOT || resolve('.')
const id=n=>`10000000-0000-0000-0000-${String(n).padStart(12,'0')}`
const admin=id(1),driver=id(2),other=id(3),operator=id(4),client=id(10),car=id(20),delivery=id(30),notice=id(40),request=id(50)
test('controles residuais: sessão, permissões, recibos e conclusão atômica',async t=>{
 const db=new PGlite()
 try {
  await db.exec(`create role anon;create role authenticated;create schema auth;create schema storage;
   create table auth.users(id uuid primary key,email text);
   create table auth.sessions(id uuid primary key,user_id uuid references auth.users(id));
   create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   grant usage on schema public,auth,storage to authenticated,anon;
   grant execute on function auth.uid() to authenticated,anon;
   alter default privileges in schema public grant select,insert,update,delete on tables to authenticated;
   create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
   create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,owner_id text);
   alter table storage.objects enable row level security;
   grant select,insert,update,delete on storage.objects to authenticated;
   create function storage.foldername(text) returns text[] language sql immutable as $$select string_to_array($1,'/')$$;`)
  for(const file of ['schema.sql','application_tables.sql','security_hardening.sql','operational_tracking.sql','authorization_hardening.sql'])
   await db.exec((await readFile(resolve(root,'supabase',file),'utf8')).replace(/create extension if not exists "pgcrypto";[^\r\n]*/i,''))
  await db.exec(`insert into auth.users values('${admin}','admin@example.test'),('${driver}','driver@example.test'),('${other}','other@example.test'),('${operator}','operator@example.test');
   update public.usuarios set perfil='operador',nivel='admin' where id='${admin}';
   update public.usuarios set perfil='operador',permissoes='["veiculo.alterar_status"]' where id='${operator}';
   update public.usuarios set permissoes='["entrega.iniciar","entrega.concluir"]' where id='${driver}';
   insert into public.clientes(id,nome,tipo) values('${client}','Teste','PF');
   insert into public.veiculos(id,modelo,status,cliente_id) values('${car}','Teste','Pronto','${client}');
   insert into public.entregas(id,motorista_id,veiculo_id,cliente_id,atribuicao_autorizada) values('${delivery}','${driver}','${car}','${client}',true);`)

  const photoPath=delivery+'/prova.png'
  await db.exec(`insert into storage.objects(bucket_id,name,owner_id) values('entregas-fotos','${photoPath}','${driver}');`)
  const validPayload={assinatura:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB',nome_assinante:'Cliente',observacoes:'Entrega testada',fotos:[{storage_path:photoPath,content_type:'image/png',size_bytes:50}],
    checklist:checklistTopicos.filter(t=>['pdi','equipamentos','documentacao'].includes(t.id)).flatMap(t=>t.itens.map(item=>({topico:t.id,item,resposta:true}))),
    satisfacao:['vendedor','entregador','loja'].map(categoria=>({categoria,nivel:5}))}
  const patch=await readFile(resolve(root,'supabase/residual_hardening.sql'),'utf8')
  await db.exec(patch);await db.exec(patch)
  const login=async(user,sid=user)=>{
   await db.exec(`reset role;insert into auth.sessions(id,user_id) values('${sid}','${user}') on conflict do nothing;
    select set_config('request.jwt.claim.sub','${user}',false);
    select set_config('request.jwt.claims','${JSON.stringify({sub:user,session_id:sid})}',false);set role authenticated;`)
   await db.exec('select public.app_session_start();')
  }
  const system=()=>db.exec("reset role;select set_config('request.jwt.claim.sub','',false);select set_config('request.jwt.claims','{}',false)")
  const rows=async sql=>(await db.query(sql)).rows
  const count=async sql=>(await rows(sql))[0].n
  await t.test('leitura coletiva é independente e destinatário não forja recibo',async()=>{
   await login(admin)
   await db.exec(`insert into public.notificacoes(id,escopo,titulo) values('${notice}','todos','Aviso');`)
   await login(driver)
   await db.exec(`select public.marcar_notificacoes_lidas(array['${notice}']::uuid[]);`)
   assert.equal(await count('select count(*)::int n from public.notificacao_leituras'),1)
   await assert.rejects(db.exec(`insert into public.notificacao_leituras values('${notice}','${other}',now());`))
   await assert.rejects(db.exec(`update public.notificacoes set lida=true where id='${notice}';`))
   await login(other)
   assert.equal(await count('select count(*)::int n from public.notificacao_leituras'),0)
  })
  await t.test('permissão negada no servidor, mesmo com perfil operacional',async()=>{
   await login(operator)
   await db.exec(`update public.veiculos set status='Em serviço' where id='${car}';`)
   await assert.rejects(db.exec(`update public.veiculos set pacote='Prata' where id='${car}';`))
   await assert.rejects(db.exec(`insert into public.servicos(veiculo_id) values('${car}');`))
   await assert.rejects(db.exec('select public.admin_auth_admit();'))
   await login(admin)
   await db.exec(`update public.veiculos set status='Pronto' where id='${car}';`)
  })
  await t.test('erro em avaliação desfaz checklist, veículo e entrega',async()=>{
   await login(driver)
   await assert.rejects(db.exec(`update public.entregas set status='Entregue' where id='${delivery}';`))
   await assert.rejects(db.exec(`update public.veiculos set status='Entregue' where id='${car}';`))
   await assert.rejects(db.exec(`insert into public.entregas(veiculo_id,cliente_id,motorista_id,status) values('${car}','${client}','${driver}','Entregue');`))
   await assert.rejects(db.exec(`insert into public.entrega_checklist(entrega_id,topico,item) values('${delivery}','pdi','falso');`))
   await assert.rejects(db.exec(`select public.concluir_entrega_atomica('${delivery}','${request}',
    '${JSON.stringify({...validPayload,satisfacao:validPayload.satisfacao.map(r=>({...r,nivel:r.categoria==='loja'?6:5}))}).replaceAll("'","''")}'::jsonb);`))
   assert.equal(await count(`select count(*)::int n from public.entrega_checklist where entrega_id='${delivery}'`),0)
   assert.equal((await rows(`select status from public.veiculos where id='${car}'`))[0].status,'Pronto')
   assert.equal((await rows(`select status from public.entregas where id='${delivery}'`))[0].status,'Pendente')
  })
  await t.test('retry idempotente não duplica checklist e não permite outra entrega',async()=>{
   await login(driver)
   const sql=`select public.concluir_entrega_atomica('${delivery}','${request}',
    '${JSON.stringify(validPayload).replaceAll("'","''")}'::jsonb);`
   await Promise.all([db.exec(sql),db.exec(sql)])
   assert.equal(await count(`select count(*)::int n from public.entrega_checklist where entrega_id='${delivery}'`),validPayload.checklist.length)
   assert.equal((await rows(`select status from public.veiculos where id='${car}'`))[0].status,'Entregue')
   await assert.rejects(db.exec(`update public.entregas set conclusao_request_id='${id(70)}' where id='${delivery}';`))
   await assert.rejects(db.exec(`update public.entregas set concluida_em=now()-interval '1 day' where id='${delivery}';`))
   await assert.rejects(db.exec(`select public.concluir_entrega_atomica('${delivery}','${id(51)}','{}'::jsonb);`))
  })
  await t.test('retenção começa vazia e só administrador configura; nada é apagado',async()=>{
   await login(admin)
   assert.equal(await count('select count(*)::int n from public.data_retention_policy where retention_days is null'),5)
   await db.exec("update public.data_retention_policy set retention_days=30 where resource='fotos';")
   await login(driver)
   await db.exec("update public.data_retention_policy set retention_days=1 where resource='fotos';")
   await login(admin)
   assert.equal((await rows("select retention_days from public.data_retention_policy where resource='fotos'"))[0].retention_days,30)
   assert.equal(await count(`select count(*)::int n from public.entregas where id='${delivery}'`),1)
  })
  await t.test('sessão expira no banco e refresh/reabertura com mesmo ID não revive',async()=>{
   await login(driver)
   await system()
   await db.exec(`update app_private.sessions set last_activity=now()-interval '6 minutes' where user_id='${driver}';`)
   await db.exec(`select set_config('request.jwt.claim.sub','${driver}',false);select set_config('request.jwt.claims','${JSON.stringify({session_id:driver})}',false);set role authenticated;`)
   assert.equal(await count('select count(*)::int n from public.veiculos'),0)
   await assert.rejects(db.exec('select public.app_session_touch();'))
   await assert.rejects(db.exec('select public.app_session_start();'))
   await system()
   await db.exec(`update app_private.sessions set last_activity=now()-interval '6 minutes' where user_id='${operator}';`)
   await db.exec(`select set_config('request.jwt.claim.sub','${operator}',false);select set_config('request.jwt.claims','${JSON.stringify({session_id:operator})}',false);set role authenticated;`)
   await assert.rejects(db.exec(`select public.atribuir_entregador('${car}','${other}');`))
   await assert.rejects(db.exec('select public.ensure_meu_perfil();'))
   await login(driver,id(99))
   assert.ok(await count('select count(*)::int n from public.veiculos')>0)
   await db.exec('select public.app_session_end();')
   assert.equal(await count('select count(*)::int n from public.veiculos'),0)
   await login(driver,id(100))
   await system();await db.exec(`delete from auth.sessions where id='${id(100)}';`)
   await db.exec(`select set_config('request.jwt.claim.sub','${driver}',false);select set_config('request.jwt.claims','${JSON.stringify({session_id:id(100)})}',false);set role authenticated;`)
   await assert.rejects(db.exec('select public.app_session_touch();'))
  })
  await t.test('desativação e reset revogam sessões antigas no banco',async()=>{
   await login(driver,id(110))
   await login(admin)
   await db.exec(`update public.usuarios set ativo=false where id='${driver}';`)
   await db.exec(`reset role;select set_config('request.jwt.claim.sub','${driver}',false);select set_config('request.jwt.claims','${JSON.stringify({session_id:id(110)})}',false);set role authenticated;`)
   await assert.rejects(db.exec('select public.app_session_touch();'))
   await login(admin)
   await db.exec(`update public.usuarios set ativo=true where id='${driver}';`)
   await assert.rejects(login(driver,id(110)))
   await login(driver,id(111))
   await login(admin)
   await db.exec(`select public.revoke_user_app_sessions('${driver}');`)
   await assert.rejects(login(driver,id(111)))
  })
  await t.test('novos históricos operacionais não duplicam telefone e nome do cliente',async()=>{
   await login(driver,id(112))
   await db.exec(`insert into public.agenda(veiculo_id,cliente_id,entregador_id,nome,telefone,local) values('${car}','${client}','${driver}','Cliente sintético','111111111','Local sintético');`)
   const history=await rows("select after_data from public.operational_history where entity_type='agenda' order by occurred_at desc limit 1")
   assert.equal(history[0].after_data.telefone,undefined)
   assert.equal(history[0].after_data.nome,undefined)
   assert.equal(history[0].after_data.local,undefined)
  })
 }finally{await db.close()}
})
