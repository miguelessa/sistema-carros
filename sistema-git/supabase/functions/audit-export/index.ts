import { createClient } from 'npm:@supabase/supabase-js@2.111.0'
const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,apikey,x-client-info,content-type','Access-Control-Allow-Methods':'POST,OPTIONS','Content-Type':'application/json','Cache-Control':'no-store'}
const reply=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers})
const hex=(bytes:ArrayBuffer)=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
Deno.serve(async(req:Request)=>{
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers})
 if(req.method!=='POST')return reply(405,{error:'Método não permitido.'})
 try{
  const token=req.headers.get('Authorization') || ''
  const caller=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_ANON_KEY')!,{global:{headers:{Authorization:token}},auth:{persistSession:false,autoRefreshToken:false}})
  const auth=await caller.auth.getUser(token.replace(/^Bearer /,''))
  if(auth.error || !auth.data.user)return reply(401,{error:'Sessão inválida.'})
  const allowed=await caller.rpc('admin_auth_admit')
  if(allowed.error || allowed.data!==true)return reply(403,{error:'Exportação não autorizada ou limite atingido.'})
  const text=await req.text();if(text.length>4096)return reply(413,{error:'Requisição muito grande.'})
  const input=JSON.parse(text),limit=Math.trunc(Math.min(1000,Math.max(1,Number(input.limit)||1000)))
  let query=caller.from('logs').select('id,timestamp,tipo,acao,recurso,recurso_id,usuario_id,antes,depois,detalhes').order('id').limit(limit)
  if(input.cursor){if(typeof input.cursor!=='string'||!/^[0-9a-f-]{36}$/i.test(input.cursor))return reply(400,{error:'Cursor inválido.'});query=query.gt('id',input.cursor)}
  const {data,error}=await query
  if(error)return reply(500,{error:'Não foi possível ler a auditoria.'})
  const jsonl=(data || []).map(row=>JSON.stringify(row)).join('\n')
  const bytes=new TextEncoder().encode(jsonl),digest=hex(await crypto.subtle.digest('SHA-256',bytes))
  const destination=Deno.env.get('AUDIT_EXPORT_URL'),secret=Deno.env.get('AUDIT_EXPORT_HMAC_KEY')
  let forwarded=false
  if(destination){
   const target=new URL(destination)
   if(target.protocol!=='https:' || target.username || target.password || !secret || secret.length<32)return reply(503,{error:'Destino externo não configurado com segurança.'})
   const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign'])
   const signature=hex(await crypto.subtle.sign('HMAC',key,bytes))
   const sent=await fetch(target,{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),headers:{'Content-Type':'application/x-ndjson','X-Audit-SHA256':digest,'X-Audit-Signature':signature},body:jsonl})
   if(!sent.ok)return reply(502,{error:'O destino externo não confirmou o recebimento.'})
   forwarded=true
  }
  return reply(200,{generated_at:new Date().toISOString(),count:data?.length || 0,sha256:digest,forwarded,next_cursor:data?.length===limit?data.at(-1)?.id:null,records:data})
 }catch{return reply(500,{error:'Falha na exportação de auditoria.'})}
})
