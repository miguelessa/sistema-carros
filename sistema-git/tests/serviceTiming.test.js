import test from 'node:test'
import assert from 'node:assert/strict'
import { taskTiming, completeAllServices } from '../src/utils/serviceTiming.js'

test('tempo ativo acumula segmento atual e detecta estouro de estimativa',()=>{
  const start=Date.parse('2026-11-29T10:00:00Z')
  const timing=taskTiming({status:'em_andamento',started_at:new Date(start).toISOString(),segment_started_at:new Date(start).toISOString(),active_seconds:60,estimated_minutes:2},start+90000)
  assert.equal(timing.seconds,150);assert.equal(timing.overdue,true)
})
test('pausa não acumula tempo e conclusão direta não inventa medição',()=>{
  assert.deepEqual(taskTiming({status:'pendente',started_at:'2026-01-01',active_seconds:90,estimated_minutes:2},Date.now()),{seconds:90,overdue:false})
  assert.deepEqual(taskTiming({status:'concluido',completed_at:'2026-01-02',active_seconds:0}),{seconds:null,overdue:false})
})
test('concluir todos finaliza as quatro etapas e somente o pacote ativo sem mutar rascunho',()=>{
  const draft={etapas:{lavagem:{status:'em_andamento',obs:'preservar'}},pacotes:{pacote_prata:{ativo:true,status:'pendente'},pacote_ouro:{ativo:false,status:'pendente'}}}
  const completed=completeAllServices(draft)
  assert.equal(Object.keys(completed.etapas).length,4)
  assert.ok(Object.values(completed.etapas).every(item=>item.status==='concluido'))
  assert.equal(completed.etapas.lavagem.obs,'preservar')
  assert.equal(completed.pacotes.pacote_prata.status,'concluido')
  assert.equal(completed.pacotes.pacote_ouro.status,'pendente')
  assert.equal(draft.etapas.lavagem.status,'em_andamento')
})
