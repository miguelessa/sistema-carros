export function deliveryTime(vehicle, delivery) {
  for (const value of [delivery?.concluidaEm, vehicle.assinadoEm, vehicle.dataEntrega, delivery?.saida, vehicle.updatedAt, vehicle.createdAt]) {
    if (!value) continue
    const time = Date.parse(value)
    if (Number.isFinite(time)) return time
  }
  return null
}

export function compareDeliveryTime(a, b, order = 'recentes') {
  if (a === null) return b === null ? 0 : 1
  if (b === null) return -1
  return order === 'antigos' ? a - b : b - a
}
