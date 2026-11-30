import test from 'node:test'
import assert from 'node:assert/strict'
import { agendaStage, serviceStage } from '../src/utils/kanban.js'

test('conclusão prevalece sobre atraso e compromissos de hoje não ficam atrasados', () => {
  assert.equal(agendaStage({status:'concluido',data:'2026-01-01'}, '2026-11-29'),'concluido')
  assert.equal(agendaStage({status:'pendente',data:'2026-01-01'}, '2026-11-29'),'atrasado')
  assert.equal(agendaStage({status:'pendente',data:'2026-11-29'}, '2026-11-29'),'agendado')
  assert.equal(agendaStage({status:'pendente'}, '2026-11-29'),'agendado')
})
test('veículo aparece em uma etapa, considerando serviço parcial e pacote pendente', () => {
  const keys=['lavagem','polimento']
  assert.equal(serviceStage(null, keys),'pendente')
  assert.equal(serviceStage({etapas:{lavagem:{status:'concluido'}}},keys),'em_andamento')
  const complete={etapas:{lavagem:{status:'concluido'},polimento:{status:'concluido'}}}
  assert.equal(serviceStage(complete,keys),'concluido')
  assert.equal(serviceStage({...complete,pacotes:{prata:{ativo:true,status:'pendente'}}},keys),'em_andamento')
})
