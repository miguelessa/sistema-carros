import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { PGlite } from '@electric-sql/pglite'

const root=process.env.SECURITY_SOURCE_ROOT || resolve('.')
const id=n=>`00000000-0000-0000-0000-${String(n).padStart(12,'0')}`
const staff=id(1),driver=id(2),other=id(3),admin=id(4),client=id(10),victim=id(11),car=id(20),unassigned=id(21)

test('RLS e triggers: reproduções, ataques alternativos e operações legítimas',async()=>{
 const db=new PGlite()
 try {
  await db.exec(`create role anon; create role authenticated; create schema auth; create schema storage;
   create table auth.users(id uuid primary key,email text);
   create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   grant usage on schema public,auth,storage to authenticated,anon;
   grant execute on function auth.uid() to authenticated,anon;
   alter default privileges in schema public grant select,insert,update,delete on tables to authenticated;
   create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
   create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
   alter table storage.objects enable row level security;
   grant select,insert,update,delete on storage.objects to authenticated;
   create function storage.foldername(text) returns text[] language sql immutable as $$select string_to_array($1,'/')$$;`)
  for(const file of ['schema.sql','application_tables.sql','security_hardening.sql','operational_tracking.sql']){
   const sql=await readFile(resolve(root,'supabase',file),'utf8')
   await db.exec(sql.replace(/create extension if not exists "pgcrypto";[^\r\n]*/i,''))
  }
  await db.exec(`insert into auth.users values('${staff}','staff@example.test'),('${driver}','driver@example.test'),('${other}','other@example.test'),('${admin}','admin@example.test');
   update public.usuarios set perfil='operador' where id='${staff}';
   update public.usuarios set perfil='operador',nivel='admin' where id='${admin}';
   insert into public.clientes(id,nome,tipo) values('${client}','Cliente autorizado','PF'),('${victim}','Outro cliente','PF');
   insert into public.veiculos(id,modelo,status,cliente_id) values('${car}','Teste','Pronto','${client}'),('${unassigned}','Outro','Pronto','${victim}');`)
  const login=user=>db.exec(`reset role; select set_config('request.jwt.claim.sub','${user}',false); set role authenticated;`)
  const logout=()=>db.exec("reset role; select set_config('request.jwt.claim.sub','',false)")
  const count=async sql=>(await db.query(sql)).rows[0].n
  await login(driver)
  await db.exec(`update public.veiculos set chassi='ANTES' where id='${unassigned}';
   insert into public.agenda(entregador_id,veiculo_id,cliente_id) values('${driver}','${unassigned}','${victim}');`)
  assert.equal(await count(`select count(*)::int n from public.clientes where id='${victim}'`),1)
  await logout()
  await db.exec(`delete from public.agenda; update public.veiculos set chassi=null where id='${unassigned}';`)
  const patch=await readFile(resolve(root,'supabase/authorization_hardening.sql'),'utf8')
  await db.exec(patch)
  await db.exec(patch)
  await login(driver)
  await db.exec(`update public.veiculos set chassi='NEGADO' where id='${unassigned}';`)
  await assert.rejects(db.exec(`select public.atribuir_entregador('${unassigned}','${driver}');`))
  await assert.rejects(db.exec(`insert into public.agenda(entregador_id,veiculo_id,cliente_id) values('${driver}','${unassigned}','${victim}');`))
  await assert.rejects(db.exec(`insert into public.entregas(motorista_id,veiculo_id,cliente_id,atribuicao_autorizada) values('${driver}','${unassigned}','${victim}',true);`))
  assert.equal(await count(`select count(*)::int n from public.clientes where id='${victim}'`),0)
  await login(staff)
  await db.exec(`insert into public.entregas(id,motorista_id,veiculo_id,cliente_id) values('${id(30)}','${driver}','${car}','${client}');`)
  await login(driver)
  assert.equal(await count(`select count(*)::int n from public.clientes where id='${client}'`),1)
  await db.exec(`insert into public.agenda(entregador_id,veiculo_id,cliente_id) values('${driver}','${car}','${client}');`)
  await assert.rejects(db.exec(`update public.agenda set atribuicao_autorizada=true where entregador_id='${driver}';`))
  await assert.rejects(db.exec(`update public.entregas set veiculo_id='${unassigned}',cliente_id='${victim}' where id='${id(30)}';`))
  await assert.rejects(db.exec(`update public.veiculos set chassi='ADULTERADO' where id='${car}';`))
  await db.exec(`update public.entregas set status='Entregue',concluida_em=now() where id='${id(30)}';
   update public.veiculos set status='Entregue',assinatura='data:image/png;base64,dGVzdA==',nome_assinante='Cliente' where id='${car}';`)
  await assert.rejects(db.exec(`update public.veiculos set assinatura='OUTRA' where id='${car}';`))
  await db.exec(`insert into storage.objects(bucket_id,name) values('entregas-fotos','${id(30)}/foto.png');`)
  assert.equal(await count("select count(*)::int n from storage.objects"),1)
  await login(staff)
  await db.exec(`select public.atribuir_entregador('${car}','${other}');`)
  await login(driver)
  assert.equal(await count(`select count(*)::int n from public.clientes where id='${client}'`),0)
  assert.equal(await count('select count(*)::int n from storage.objects'),0)
  await login(other)
  assert.equal(await count(`select count(*)::int n from public.clientes where id='${client}'`),1)
  await login(staff)
  await db.exec(`select public.atribuir_entregador('${car}','${driver}');`)
  await login(admin)
  await db.exec(`insert into public.notificacoes(id,escopo,titulo) values('${id(40)}','todos','Aviso original');`)
  await login(driver)
  await db.exec(`update public.notificacoes set lida=true where id='${id(40)}';`)
  await assert.rejects(db.exec(`update public.notificacoes set titulo='Aviso falso' where id='${id(40)}';`))
  await assert.rejects(db.exec(`update public.notificacoes set escopo='individual',usuario_id='${driver}' where id='${id(40)}';`))
  await login(staff)
  assert.ok(await count('select count(*)::int n from public.logs')>0)
  await assert.rejects(db.exec('delete from public.logs'))
  await assert.rejects(db.exec("update public.logs set acao='forjada'"))
  await assert.rejects(db.exec(`insert into public.logs(tipo,acao,usuario_id) values('veiculos','falso','${admin}');`))
  await db.exec(`select public.registrar_evento_cliente('{"acao":"consulta","usuario_id":"${admin}","antes":{"falso":true}}'::jsonb);`)
  assert.equal(await count(`select count(*)::int n from public.logs where tipo='evento_cliente' and usuario_id='${staff}' and antes is null`),1)
  await logout()
  await db.exec(`update public.usuarios set ativo=false where id='${driver}';`)
  await login(driver)
  for(const table of ['veiculos','agenda','entregas','clientes','notificacoes','entrega_fotos','logs'])
   assert.equal(await count(`select count(*)::int n from public.${table}`),0,table)
  assert.equal(await count('select count(*)::int n from storage.objects'),0)
  await assert.rejects(db.exec(`insert into public.agenda(entregador_id,veiculo_id,cliente_id) values('${driver}','${car}','${client}');`))
  await assert.rejects(db.exec("select public.registrar_evento_cliente('{}'::jsonb);"))
  await logout()
  assert.equal(await count("select count(*)::int n from public.veiculos where chassi='NEGADO'"),0)
  assert.equal(await count("select count(*)::int n from public.notificacoes where titulo='Aviso original'"),1)
  await db.exec("select set_config('request.jwt.claim.sub','',false); set role anon;")
  await assert.rejects(db.query('select * from public.veiculos'))
 }finally{await db.close()}
})
