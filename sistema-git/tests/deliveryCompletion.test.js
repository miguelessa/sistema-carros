import test from 'node:test'
import assert from 'node:assert/strict'
import {completeDelivery} from '../src/utils/deliveryCompletion.js'
let n=0
const makeId=()=>`20000000-0000-0000-0000-${String(++n).padStart(12,'0')}`
function fixture(){
 const state={rpc:0,removed:[],prior:{status:'Pendente'},error:null}
 const query={select(){return this},eq(){return this},async single(){return {data:state.prior,error:null}}}
 return {state,client:{from(){return query},async rpc(){state.rpc++;return {data:state.error?null:{id:'ok'},error:state.error}}},
  async remove(paths){state.removed.push(...paths);return {error:null}},async upload(){return {error:null}}}
}
test('resposta de rede perdida não remove fotos e o retry confirma o mesmo recibo',async()=>{
 const f=fixture(),requestId=makeId(),file={name:'foto.png',size:1,type:'image/png'}
 const payload={requestId,fotosFiles:[file]},id=makeId()
 f.state.error={message:'Failed to fetch'}
 await completeDelivery({...f,id,payload})
 assert.equal(f.state.removed.length,0)
 f.state.prior={id,status:'Entregue',conclusao_request_id:requestId}
 const retry=await completeDelivery({...f,id,payload})
 assert.equal(retry.error,null);assert.equal(f.state.rpc,1)
})
test('erro SQL remove anexos após rollback confirmado',async()=>{
 const f=fixture();f.state.error={code:'23514',message:'Dados inválidos'}
 const result=await completeDelivery({...f,id:makeId(),payload:{requestId:makeId(),fotosFiles:[{name:'foto.png',size:1}]}})
 assert.equal(result.error.code,'23514');assert.equal(f.state.removed.length,1)
})
test('trocar arquivos após upload parcial não mistura fotos de tentativas',async()=>{
 const f=fixture(),a={name:'a.png'},b={name:'b.png'},id=makeId(),requestId=makeId()
 let uploads=0
 const upload=async()=>({error:++uploads===2?{message:'rede'}:null})
 await completeDelivery({...f,id,payload:{requestId,fotosFiles:[a,b]},upload})
 const changed=await completeDelivery({...f,id,payload:{requestId,fotosFiles:[{name:'c.png'},{name:'d.png'}]},upload})
 assert.ok(changed.error);assert.equal(f.state.rpc,0);assert.equal(uploads,2)
})
