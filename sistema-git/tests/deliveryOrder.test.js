import test from 'node:test'
import assert from 'node:assert/strict'
import { deliveryTime, compareDeliveryTime } from '../src/utils/deliveryOrder.js'

test('data de conclusão prevalece sobre cadastro e assinatura', () => {
  assert.equal(deliveryTime({ createdAt: '2026-01-01', assinadoEm: '2026-03-01' }, { concluidaEm: '2026-04-01' }), Date.parse('2026-04-01'))
})
test('recentes por padrão, antigos invertidos e sem data no final', () => {
  const dates = [null, Date.parse('2026-08-17'), Date.parse('2026-11-29')]
  assert.deepEqual([...dates].sort(compareDeliveryTime), [dates[2], dates[1], null])
  assert.deepEqual([...dates].sort((a,b) => compareDeliveryTime(a,b,'antigos')), [dates[1], dates[2], null])
})
test('datas inválidas usam fallback e registros sem data não ganham data fictícia', () => {
  assert.equal(deliveryTime({ dataEntrega: 'inválida', createdAt: '2026-02-01' }, {}), Date.parse('2026-02-01'))
  assert.equal(deliveryTime({}, {}), null)
})
