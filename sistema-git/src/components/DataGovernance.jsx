import { useEffect, useState } from 'react'
import { requireSupabase } from '../lib/supabase'

const labels={fotos:'Fotos',assinaturas:'Assinaturas',documentos:'Documentos',logs:'Logs',backups:'Backups'}
export default function DataGovernance(){
 const [rows,setRows]=useState([]),[message,setMessage]=useState(''),[busy,setBusy]=useState(false)
 useEffect(()=>{let live=true;requireSupabase().from('data_retention_policy').select('resource,retention_days').order('resource')
  .then(({data,error})=>{if(live){setRows(data || []);if(error)setMessage('Aplique residual_hardening.sql para configurar a retenção.')}})
  return ()=>{live=false}
 },[])
 async function save(){setBusy(true);setMessage('')
  try{for(const row of rows){const days=row.retention_days==='' || row.retention_days==null?null:Number(row.retention_days)
   if(days!==null && (!Number.isInteger(days)||days<1||days>36500))throw Error('Use um número inteiro entre 1 e 36500 dias.')
   const {error}=await requireSupabase().from('data_retention_policy').update({retention_days:days}).eq('resource',row.resource)
   if(error)throw Error('Não foi possível salvar a política.')
  }setMessage('Política salva. Nenhum dado foi apagado ou teve exclusão agendada.')
  }catch(e){setMessage(e.message)}finally{setBusy(false)}
 }
 async function exportLogs(){setBusy(true);setMessage('')
  try{const {data,error}=await requireSupabase().functions.invoke('audit-export',{body:{limit:1000}})
   if(error || data?.error)throw Error('Não foi possível exportar os logs. Confira o backend e suas permissões.')
   const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
   const link=document.createElement('a');link.href=url;link.download='auditoria-exportacao.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
   setMessage(data.forwarded?'Lote exportado e enviado ao destino configurado.':'Lote exportado. Configure o destino externo no backend para guardar uma cópia independente.')
  }catch(e){setMessage(e.message)}finally{setBusy(false)}
 }
 return <section className="card p-5 space-y-4">
  <h3 className="font-semibold">Retenção e exportação de auditoria</h3>
  <p className="text-sm text-slate-500">Os prazos são uma referência configurável. Não há exclusão automática. Campo vazio significa prazo ainda não definido.</p>
  <div className="grid gap-3 sm:grid-cols-2">{rows.map(row=><label key={row.resource} className="text-sm">{labels[row.resource]} — dias
   <input className="input mt-1" type="number" min="1" max="36500" value={row.retention_days ?? ''} disabled={busy}
    onChange={e=>setRows(prev=>prev.map(r=>r.resource===row.resource?{...r,retention_days:e.target.value}:r))}/></label>)}</div>
  <div className="flex flex-wrap gap-2"><button className="btn-primary" disabled={busy || !rows.length} onClick={save}>Salvar política</button>
   <button className="btn-secondary" disabled={busy} onClick={exportLogs}>Exportar lote de logs</button></div>
  <p className="text-xs text-slate-500">A exportação é paginada em até 1000 registros; use next_cursor para obter o próximo lote pela API. A configuração do destino externo fica somente no servidor.</p>
  {message && <p role="status" className="text-sm">{message}</p>}
 </section>
}
