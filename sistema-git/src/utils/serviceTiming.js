export const TASK_LABELS = {lavagem:'Lavagem',pelicula:'Película',polimento:'Polimento',vitrificacao:'Vitrificação',pacote_prata:'Pacote Prata',pacote_ouro:'Pacote Ouro',pacote_diamante:'Pacote Diamante',agenda:'Agenda / entrega'}
export function taskTiming(task, now = Date.now()) {
  if (!task?.started_at) return { seconds: null, overdue: false }
  let seconds = Math.max(0, Number(task.active_seconds) || 0)
  if (task.status === 'em_andamento' && task.segment_started_at) {
    const segment = Date.parse(task.segment_started_at)
    if (Number.isFinite(segment)) seconds += Math.max(0, (now - segment) / 1000)
  }
  return { seconds, overdue: Number(task.estimated_minutes) > 0 && seconds > Number(task.estimated_minutes) * 60 }
}
export function durationLabel(seconds) {
  if (seconds === null) return 'Sem medição de execução'
  if (seconds < 60) return 'Menos de 1 min'
  const minutes = Math.floor(seconds / 60)
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes/60)} h ${minutes%60} min`
}
export function completeAllServices(draft) {
  return {
    etapas: Object.fromEntries(['lavagem','pelicula','polimento','vitrificacao'].map(key => [key, { ...draft.etapas?.[key], status:'concluido' }])),
    pacotes: Object.fromEntries(Object.entries(draft.pacotes || {}).map(([key,item]) => [key, item.ativo ? {...item,status:'concluido'} : item])),
  }
}
