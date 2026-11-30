import test from 'node:test'
import assert from 'node:assert/strict'
import { installIdleSession } from '../src/utils/idleSession.js'

function setup() {
  let time=1000000, nextId=0, expired=0, warning=null
  const timers=new Map(), stored=new Map(), handlers=new Map()
  const surface={addEventListener:(name,fn)=>handlers.set(name,fn),removeEventListener:name=>handlers.delete(name)}
  const controller=installIdleSession({userId:'test',onWarning:value=>{warning=value},onExpire:()=>{expired++},
    windowTarget:{...surface,localStorage:{getItem:key=>stored.get(key),setItem:(key,value)=>stored.set(key,value)}},documentTarget:surface,now:()=>time,
    setTimer:(fn,delay)=>{timers.set(++nextId,{fn,at:time+delay});return nextId},clearTimer:id=>timers.delete(id)})
  return {controller,handlers,get warning(){return warning},get expired(){return expired},get time(){return time},
    advance(ms){const target=time+ms;while(true){const due=[...timers].filter(([,t])=>t.at<=target).sort((a,b)=>a[1].at-b[1].at)[0];if(!due)break;time=due[1].at;timers.delete(due[0]);due[1].fn()}time=target},
    suspend(ms){time+=ms},event(name,event={isTrusted:true}){handlers.get(name)?.(event)},get pending(){return timers.size}}
}
test('avisa aos quatro minutos e expira aos cinco sem confirmação',()=>{
  const s=setup();s.advance(239999);assert.equal(s.warning,null);s.advance(1);assert.equal(s.warning,true)
  s.advance(1000);assert.equal(s.warning,true);s.advance(59000);assert.equal(s.expired,1);assert.equal(s.warning,null)
})
test('continuar conectado fecha aviso e renova o prazo completo',()=>{
  const s=setup();s.advance(270000);assert.equal(s.warning,true)
  s.controller.continueSession({isTrusted:true});assert.equal(s.warning,null)
  s.advance(239999);assert.equal(s.expired,0);assert.equal(s.warning,null)
  s.advance(1);assert.equal(s.warning,true);s.advance(60000);assert.equal(s.expired,1)
})
test('atividade em outra aba fecha o aviso e eventos sintéticos não renovam',()=>{
  const s=setup();s.advance(250000);s.event('input',{isTrusted:false});assert.equal(s.warning,true)
  s.event('storage',{key:'frota:last-activity:test',newValue:String(s.time)});assert.equal(s.warning,null)
  s.advance(240000);assert.equal(s.warning,true);assert.equal(s.expired,0)
})
test('retorno após suspensão não ressuscita sessão expirada',()=>{
  const s=setup();s.suspend(301000);s.controller.activity({isTrusted:true});assert.equal(s.expired,1)
  s.event('focus');assert.equal(s.expired,1)
})
test('desmontagem cancela temporizadores e eventos',()=>{
  const s=setup();s.controller.cleanup();assert.equal(s.pending,0);assert.equal(s.handlers.size,0)
  s.advance(400000);assert.equal(s.expired,0)
})
test('mouse e teclado não fecham aviso; somente confirmação explícita renova',()=>{
  const s=setup();s.advance(240000)
  s.event('pointermove');s.event('keydown');s.event('pointerdown');assert.equal(s.warning,true)
  s.controller.continueSession({isTrusted:false});assert.equal(s.warning,true)
  s.advance(30000);s.controller.continueSession({isTrusted:true});assert.equal(s.warning,null)
  s.advance(239999);assert.equal(s.expired,0);assert.equal(s.warning,null)
})
test('OK após suspensão não reativa sessão já expirada',()=>{
  const s=setup();s.advance(240000);s.suspend(61000);s.controller.continueSession({isTrusted:true});assert.equal(s.expired,1)
})
