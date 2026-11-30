import { db } from './_base'

export function listEstimates() {
  return db().from('operational_estimates').select('task_key,estimated_minutes,updated_at').order('task_key')
}
export function setEstimate(key, minutes) {
  if (minutes !== null && (!Number.isInteger(minutes) || minutes < 1 || minutes > 10080)) {
    return Promise.resolve({ data: null, error: new Error('Informe de 1 a 10080 minutos, ou deixe vazio.') })
  }
  return db().from('operational_estimates').update({ estimated_minutes: minutes }).eq('task_key', key).select().single()
}
export function listHistory({ vehicleId, entityId, entityType, limit = 50 } = {}) {
  let query = db().from('operational_history')
    .select('id,entity_type,entity_id,vehicle_label,action,actor_name,occurred_at,before_data,after_data')
    .order('occurred_at', { ascending: false }).limit(limit)
  if (vehicleId) query = query.eq('veiculo_id', vehicleId)
  if (entityId) query = query.eq('entity_id', entityId)
  if (entityType) query = query.eq('entity_type', entityType)
  return query
}
