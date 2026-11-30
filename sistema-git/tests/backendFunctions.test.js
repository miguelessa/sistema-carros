import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { stripTypeScriptTypes } from 'node:module'
import { runInNewContext } from 'node:vm'
import { webcrypto } from 'node:crypto'
import { resolve } from 'node:path'
const root=process.env.SECURITY_SOURCE_ROOT || resolve('.')
async function handler(name,{authorized=true,env={}}={}){
 let serve;const state={privileged:0,revoked:0,updated:0,forwarded:0}
 const chain={select(){return this},order(){return this},limit(){return this},gt(){return this},async then(fn){return fn({data:[{id:'log',acao:'teste'}],error:null})}}
 const caller={auth:{async getUser(token){return token==='valid'?{data:{user:{id:'admin'}},error:null}:{data:{},error:{}}}},
  async rpc(name){if(name==='admin_auth_admit')return {data:authorized,error:authorized?null:{}};if(name==='revoke_user_app_sessions')state.revoked++;return {data:true,error:null}},from(){return chain}}
 const server={auth:{admin:{async updateUserById(){state.updated++;return {error:null}}}},from(){return {async insert(){return {error:null}}}}}
 let source=await readFile(resolve(root,'supabase/functions',name,'index.ts'),'utf8')
 source=source.replace(/^import .*createClient.*\n/,'const createClient = fixture;\n')
 runInNewContext(stripTypeScriptTypes(source),{fixture(_url,key){if(key==='secret'){state.privileged++;return server}return caller},
  Deno:{env:{get:key=>({SUPABASE_URL:'https://example.test',SUPABASE_ANON_KEY:'public',SUPABASE_SERVICE_ROLE_KEY:'secret',...env})[key]},serve:fn=>{serve=fn}},
  Response,Request,URL,TextEncoder,crypto:webcrypto,AbortSignal,fetch:async()=>{state.forwarded++;return {ok:true}}})
 return {serve,state}
}
const req=(body,token='valid')=>new Request('https://example.test',{method:'POST',headers:{Authorization:`Bearer ${token}`},body:JSON.stringify(body)})
test('backend administrativo rejeita sessão inválida e operador sem autoridade antes de usar chave privilegiada',async()=>{
 const invalid=await handler('admin-users')
 assert.equal((await invalid.serve(req({},'invalid'))).status,401);assert.equal(invalid.state.privileged,0)
 const denied=await handler('admin-users',{authorized:false})
 assert.equal((await denied.serve(req({}))).status,403);assert.equal(denied.state.privileged,0)
})
test('reset administrativo revoga sessões anteriores e exige senha forte',async()=>{
 const h=await handler('admin-users')
 assert.equal((await h.serve(req({action:'password',password:'curta',userId:'x'}))).status,400)
 const ok=await h.serve(req({action:'password',password:'Senha-de-teste-completa',userId:'20000000-0000-0000-0000-000000000001'}))
 assert.equal(ok.status,200);assert.equal(h.state.revoked,1);assert.equal(h.state.updated,1)
})
test('exportação de auditoria exige admin e não envia externamente sem configuração',async()=>{
 const denied=await handler('audit-export',{authorized:false})
 assert.equal((await denied.serve(req({}))).status,403)
 const h=await handler('audit-export'),response=await h.serve(req({})),body=await response.json()
 assert.equal(response.status,200);assert.equal(body.forwarded,false);assert.match(body.sha256,/^[a-f0-9]{64}$/);assert.equal(h.state.forwarded,0)
 const unsafe=await handler('audit-export',{env:{AUDIT_EXPORT_URL:'http://example.test'}})
 assert.equal((await unsafe.serve(req({}))).status,503);assert.equal(unsafe.state.forwarded,0)
})
