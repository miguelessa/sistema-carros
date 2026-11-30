export function isAdminUser(user) {
  return user?.ativo === true && user.perfil === 'operador' && user.nivel === 'admin'
}
export function isSupervisorUser(user) {
  return user?.ativo === true && user.perfil === 'supervisor'
}
export function isStaffUser(user) {
  return user?.ativo === true && ['operador','supervisor'].includes(user.perfil)
}
export function menuPerfilKey(user) {
  return isAdminUser(user) ? 'admin' : (user?.perfil || 'entregador')
}
export function normalizeProfile(data,emailFallback) {
  return data ? {...data,email:data.email || emailFallback,perfil:data.perfil || 'entregador',nivel:data.nivel || 'operador'} : null
}
