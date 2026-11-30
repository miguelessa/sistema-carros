import { taskTiming, durationLabel } from '../utils/serviceTiming'

export default function TaskTiming({ task, estimate, now }) {
  const timing = taskTiming(task, now)
  const minutes = task?.started_at || task?.completed_at ? task.estimated_minutes : estimate
  return <div className="text-xs text-slate-500 mt-2 space-y-1">
    <p>{durationLabel(timing.seconds)} · Estimativa: {minutes ? `${minutes} min` : 'não definida'}</p>
    {timing.overdue && <p className="semantic-status status-danger badge border">Acima da estimativa</p>}
    {!timing.overdue && timing.seconds !== null && minutes > 0 && <p className="semantic-status status-success badge border">Dentro da estimativa</p>}
    {task?.started_at && <p>Início: {new Date(task.started_at).toLocaleString('pt-BR')}</p>}
    {task?.completed_at && <p>Conclusão: {new Date(task.completed_at).toLocaleString('pt-BR')}</p>}
    {task?.completed_at && !task.started_at && <p>Concluído sem início registrado.</p>}
  </div>
}
