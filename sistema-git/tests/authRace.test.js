import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import React from 'react'
import Renderer,{act} from 'react-test-renderer'
const wait=()=>new Promise(r=>setTimeout(r,10))
const deferred=()=>{let resolve;return {promise:new Promise(r=>{resolve=r}),resolve:v=>resolve(v)}}
test('respostas antigas de Auth não reinstalam outro perfil nem deslogam a conta atual',async()=>{
 const root=process.env.SECURITY_SOURCE_ROOT || resolve('.')
 const source=await build({entryPoints:[resolve(root,'src/context/AuthContext.jsx')],bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',define:{'import.meta.env.DEV':'false'},external:['react','react-dom'],
  plugins:[{name:'auth-fixture',setup(b){b.onResolve({filter:/lib\/supabase\.js$/},()=>({path:'test',namespace:'fixture'}));b.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:"export const supabase=globalThis.__authFixture;export const requireSupabase=()=>supabase;export const SESSION_STORAGE_KEY='test';"}))}}]})
 const saved={window:globalThis.window,document:globalThis.document,fixture:globalThis.__authFixture}
 let callback,signouts=0,current,profilePending=null,rpcPending=null,logoutPending=null
 const profile=id=>({id,email:`${id}@example.test`,ativo:true,perfil:'entregador',nivel:'operador'})
 const fake={auth:{async getSession(){return {data:{session:null}}},onAuthStateChange(fn){callback=fn;return {data:{subscription:{unsubscribe(){}}}}},async signOut(){signouts++}},
  async rpc(name){if(name==='app_session_end' && logoutPending)return logoutPending.promise;if(name==='app_session_start' && rpcPending){const p=rpcPending;rpcPending=null;return p.promise}return {data:true,error:null}},
  from(){let id;return {select(){return this},eq(_key,value){id=value;return this},async maybeSingle(){if(id==='a' && profilePending)return profilePending.promise;return {data:profile(id),error:null}}}}
 }
 const storage=new Map()
 globalThis.__authFixture=fake
 globalThis.window={setTimeout,location:{href:'https://example.test/'},history:{replaceState(){}},addEventListener(){},removeEventListener(){},
  localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}}
 globalThis.document={addEventListener(){},removeEventListener(){}}
 const m={exports:{}}
 Function('require','module','exports',source.outputFiles[0].text)(createRequire(import.meta.url),m,m.exports)
 const {AuthProvider,useAuth}=m.exports
 const Probe=()=>{current=useAuth();return null}
 let tree
 try{
  await act(async()=>{tree=Renderer.create(React.createElement(AuthProvider,null,React.createElement(Probe)));await wait()})
  const old=deferred();rpcPending=old
  await act(async()=>{callback('SIGNED_IN',{user:{id:'a',email:'a@example.test'}});await wait()})
  await act(async()=>{callback('SIGNED_IN',{user:{id:'b',email:'b@example.test'}});await wait()})
  assert.equal(current.user.id,'b');assert.equal(current.profile.id,'b')
  await act(async()=>{old.resolve({error:{message:'erro antigo'}});await wait()})
  assert.equal(signouts,0);assert.equal(current.user.id,'b')
  const late=deferred();profilePending=late
  await act(async()=>{callback('SIGNED_IN',{user:{id:'a',email:'a@example.test'}});await wait()})
  await act(async()=>{callback('SIGNED_IN',{user:{id:'b',email:'b@example.test'}});await wait()})
  await act(async()=>{late.resolve({data:profile('a'),error:null});await wait()})
  assert.equal(current.user.id,'b');assert.equal(current.profile.id,'b')
  const ending=deferred();logoutPending=ending;let logout
  await act(async()=>{logout=current.signOut();await wait()})
  await act(async()=>{callback('SIGNED_IN',{user:{id:'c',email:'c@example.test'}});await wait()})
  await act(async()=>{ending.resolve({error:null});await logout;await wait()})
  assert.equal(current.user.id,'c');assert.equal(signouts,0)
 }finally{
  await act(async()=>{tree?.unmount();await wait()})
  globalThis.window=saved.window;globalThis.document=saved.document;globalThis.__authFixture=saved.fixture
 }
})
