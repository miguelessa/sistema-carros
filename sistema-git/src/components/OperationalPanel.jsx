import { useEffect, useState } from 'react'
import Modal from './Modal'
import { listEstimates, setEstimate, listHistory } from '../services/operationalTracking'
import { TASK_LABELS, taskTiming, durationLabel } from '../utils/serviceTiming'

const STATE_LABELS={pendente:'Pendente',em_andamento:'Em andamento',concluido:'Concluído'}
function Changes({ entry }) {
  const before=entry.before_data || {}, after=entry.after_data || {}
  if(entry.entity_type==='operational_estimates') return <p>{TASK_LABELS[after.task_key]}: {before.estimated_minutes || 'não definida'} → {after.estimated_minutes ? `${after.estimated_minutes} min` : 'não definida'}</p>
  if(entry.entity_type==='agenda') return <div>
    <p>{STATE_LABELS[before.status] || 'Novo'} → {STATE_LABELS[after.status] || 'Removido'}</p>
    {['data','hora','local','veiculo_id','entregador_id','servicos'].filter(key=>before[key]!==after[key]).map(key=><p key={key}>{({data:'Data',hora:'Horário',local:'Local',veiculo_id:'Veículo',entregador_id:'Responsável',servicos:'Serviços'})[key]}: alterado</p>)}
    {after.expected_completion && <p>Conclusão prevista: {new Date(after.expected_completion).toLocaleString('pt-BR')}</p>}
    {after.concluido_em && <p className={after.expected_completion && Date.parse(after.concluido_em)>Date.parse(after.expected_completion)?'text-red-700':''}>Conclusão registrada: {new Date(after.concluido_em).toLocaleString('pt-BR')}</p>}
  </div>
  return <div className="space-y-2">{['etapas','pacotes'].flatMap(section=>Object.entries(after[section] || {}).filter(([key,item])=>JSON.stringify(before[section]?.[key])!==JSON.stringify(item)).map(([key,item])=><p key={key}>
    <strong>{TASK_LABELS[key] || key}</strong>: {STATE_LABELS[before[section]?.[key]?.status] || 'Novo'} → {STATE_LABELS[item.status] || item.status}
    {section==='pacotes' && ` · ${item.ativo?'ativo':'inativo'}`} · {durationLabel(taskTiming(item,Date.parse(entry.occurred_at)).seconds)}
    {item.estimated_minutes && ` / estimativa ${item.estimated_minutes} min`}
  </p>))}</div>
}

export default function OperationalPanel({ mode='history', vehicleId, entityId, entityType, onClose, onChange }) {
  const [rows,setRows]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[draft,setDraft]=useState({}),[saving,setSaving]=useState(null)
  useEffect(()=>{
    let cancelled=false
    const request=mode==='estimates'?listEstimates():listHistory({vehicleId,entityId,entityType})
    Promise.resolve(request).then(({data,error})=>{
      if(cancelled)return
      if(error)setError(error.message)
      else {setRows(data || []);setDraft(Object.fromEntries((data||[]).map(r=>[r.task_key,r.estimated_minutes??''])))}
    }).catch(e=>{if(!cancelled)setError(e.message)}).finally(()=>{if(!cancelled)setLoading(false)})
    return ()=>{cancelled=true}
  },[mode,vehicleId,entityId,entityType])
  async function save(row){
    setSaving(row.task_key);setError('')
    try {
      const value=draft[row.task_key]===''?null:Number(draft[row.task_key])
      const {data,error}=await setEstimate(row.task_key,value)
      if(error)throw error
      setRows(prev=>prev.map(r=>r.task_key===row.task_key?data:r));onChange?.()
    }catch(e){setError(e.message)}finally{setSaving(null)}
  }
  return <Modal open onClose={onClose} title={mode==='estimates'?'Estimativas de execução':'Histórico operacional'} size="lg">
    {error && <p role="alert" className="text-sm text-red-700 mb-4">{error}</p>}
    {loading ? <p role="status">Carregando…</p> : mode==='estimates' ? <div className="space-y-3">
      <p className="text-sm text-slate-500">Valores em minutos. A estimativa é guardada no início de cada execução; alterações não devem redefinir os tempos já medidos. Para agenda, o prazo é calculado a partir da data e hora agendadas, no fuso de Brasília.</p>
      {rows.map(row=><div key={row.task_key} className="flex items-end gap-3 border-b border-slate-200 py-2">
        <label className="flex-1 text-sm">{TASK_LABELS[row.task_key]}<input className="input mt-1" type="number" min="1" max="10080" placeholder="Não definida" value={draft[row.task_key]??''} onChange={e=>setDraft(prev=>({...prev,[row.task_key]:e.target.value}))}/></label>
        <button className="btn-secondary" disabled={saving!==null} onClick={()=>save(row)}>{saving===row.task_key?'Salvando…':'Salvar'}</button>
      </div>)}
    </div> : <div className="space-y-3">
      <p className="text-xs text-slate-500">Últimas 50 ações. Horários gerados pelo servidor. Registros anteriores à ativação do histórico não possuem medição retroativa.</p>
      {rows.length===0 && <p>Nenhuma ação registrada desde a ativação do histórico.</p>}
      {rows.map(entry=><article key={entry.id} className="card p-3 text-sm">
        <p className="font-medium">{({servicos:'Serviços',agenda:'Agenda',operational_estimates:'Estimativa'})[entry.entity_type]} · {({INSERT:'Criação',UPDATE:'Atualização',DELETE:'Exclusão'})[entry.action]}</p>
        {entry.vehicle_label && <p className="font-medium text-slate-700">{entry.vehicle_label}</p>}
        <p className="text-xs text-slate-500 mb-2">{new Date(entry.occurred_at).toLocaleString('pt-BR')} · {entry.actor_name || 'Rotina do sistema'}</p>
        <Changes entry={entry}/>
      </article>)}
    </div>}
  </Modal>
}
