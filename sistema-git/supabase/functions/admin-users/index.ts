import { createClient } from 'npm:@supabase/supabase-js@2.111.0'

const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,x-client-info,apikey,content-type','Access-Control-Allow-Methods':'POST,OPTIONS'}
const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json','Cache-Control':'no-store'}})
Deno.serve(async(req:Request)=>{
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors})
 if(req.method!=='POST')return reply(405,{error:'Método não permitido.'})
 try {
  const token=req.headers.get('Authorization') || ''
  if(!token.startsWith('Bearer '))return reply(401,{error:'Entre novamente.'})
  const url=Deno.env.get('SUPABASE_URL')!,anon=Deno.env.get('SUPABASE_ANON_KEY')!
  const caller=createClient(url,anon,{global:{headers:{Authorization:token}},auth:{persistSession:false,autoRefreshToken:false}})
  const {data:identity,error:authError}=await caller.auth.getUser(token.slice(7))
  if(authError || !identity.user)return reply(401,{error:'Sessão inválida.'})
  const admission=await caller.rpc('admin_auth_admit')
  if(admission.error || admission.data!==true)return reply(403,{error:'Operação administrativa não autorizada ou limite atingido.'})
  const text=await req.text()
  if(text.length>8192)return reply(413,{error:'Requisição muito grande.'})
  const input=JSON.parse(text)
  if(!['create','password'].includes(input.action) || typeof input.password!=='string' || input.password.length<12 || input.password.length>128)
   return reply(400,{error:'Informe uma senha entre 12 e 128 caracteres.'})
  const server=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}})
  const audit=async(action:string,target:string)=>server.from('logs').insert({tipo:'Auth',acao:action,recurso:'usuarios',recurso_id:target,usuario_id:identity.user!.id,detalhes:{origem:'backend'}})
  if(input.action==='password') {
   if(typeof input.userId!=='string' || !/^[0-9a-f-]{36}$/i.test(input.userId))return reply(400,{error:'Usuário inválido.'})
   const revoked=await caller.rpc('revoke_user_app_sessions',{p_user_id:input.userId})
   if(revoked.error)return reply(403,{error:'Não foi possível revogar as sessões anteriores.'})
   const {error}=await server.auth.admin.updateUserById(input.userId,{password:input.password})
   if(error)return reply(400,{error:'Não foi possível redefinir a senha.'})
   const recorded=await audit('redefinir_senha',input.userId)
   if(recorded.error)return reply(503,{error:'A senha foi alterada, mas o registro de auditoria falhou. Verifique antes de repetir.'})
   return reply(200,{ok:true})
  }
  const perfil=input.perfil
  if(!['operador','supervisor','entregador'].includes(perfil) || typeof input.email!=='string' || input.email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email))
   return reply(400,{error:'E-mail ou perfil inválido.'})
  const {data,error}=await server.auth.admin.createUser({email:input.email.trim().toLowerCase(),password:input.password,email_confirm:true})
  if(error || !data.user)return reply(400,{error:'Não foi possível criar o usuário.'})
  const mirror=await server.from('usuarios').update({perfil,nivel:'operador',ativo:true,permissoes:[]}).eq('id',data.user.id).select('id').single()
  if(mirror.error){await server.auth.admin.deleteUser(data.user.id);return reply(500,{error:'Criação cancelada: perfil não pôde ser configurado.'})}
  const recorded=await audit('criar_usuario',data.user.id)
  if(recorded.error)return reply(503,{error:'O usuário foi criado, mas o registro de auditoria falhou. Verifique antes de repetir.'})
  return reply(200,{user:{id:data.user.id}})
 }catch{return reply(500,{error:'Falha na operação administrativa.'})}
})
