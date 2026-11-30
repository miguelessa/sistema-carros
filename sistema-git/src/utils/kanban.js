export const AGENDA_COLUMNS = [
  { id: 'atrasado', label: 'Atrasados', hint: 'Compromissos que precisam de atenção', tone: 'danger' },
  { id: 'agendado', label: 'Agendados', hint: 'Próximas entregas e compromissos', tone: 'warning' },
  { id: 'concluido', label: 'Concluídos', hint: 'Atendimentos finalizados', tone: 'success' },
]
export const SERVICE_COLUMNS = [
  { id: 'pendente', label: 'A fazer', hint: 'Aguardando o início dos serviços', tone: 'warning' },
  { id: 'em_andamento', label: 'Em andamento', hint: 'Veículos em preparação', tone: 'warning' },
  { id: 'concluido', label: 'Concluídos', hint: 'Etapas de preparação finalizadas', tone: 'success' },
]
export function agendaStage(item, today) {
  if (item.status === 'concluido') return 'concluido'
  return item.data && item.data < today ? 'atrasado' : 'agendado'
}
export function serviceStage(service, steps) {
  if (!service) return 'pendente'
  const values = steps.map(key => service.etapas?.[key]?.status || 'pendente')
  const packages = Object.values(service.pacotes || {}).filter(p => p.ativo).map(p => p.status || 'pendente')
  const statuses = [...values, ...packages]
  if (statuses.length && statuses.every(status => status === 'concluido')) return 'concluido'
  return statuses.some(status => status === 'em_andamento' || status === 'concluido') ? 'em_andamento' : 'pendente'
}
