import { useEffect, useState } from 'react'
import { requireSupabase } from '../lib/supabase'

export default function DeliveryAssignment({ vehicleId }) {
 const [drivers,setDrivers]=useState([])
 const [driver,setDriver]=useState('')
 const [message,setMessage]=useState('')
 const [busy,setBusy]=useState(false)
 useEffect(()=>{
  let live=true
  setDriver('');setMessage('')
  requireSupabase().from('usuarios').select('id,nome,email').eq('perfil','entregador').eq('ativo',true).order('nome')
   .then(({data,error})=>{if(live){setDrivers(data || []);if(error)setMessage('Não foi possível carregar os entregadores.')}})
  return ()=>{live=false}
 },[vehicleId])
 async function assign(){
  if(!driver || busy)return
  setBusy(true);setMessage('')
  try {
   const {error}=await requireSupabase().rpc('atribuir_entregador',{p_veiculo_id:vehicleId,p_entregador_id:driver})
   if(error)throw error
   setMessage('Atribuição confirmada. O entregador já pode agendar e concluir a entrega.')
  }catch{setMessage('Não foi possível confirmar. Confira as permissões e aplique authorization_hardening.sql.')}
  finally{setBusy(false)}
 }
 return <fieldset className="border rounded-lg p-3 space-y-2">
  <legend className="text-sm font-medium px-1">Entregador autorizado</legend>
  <p className="text-xs text-slate-500">Confirme o responsável antes de liberar o agendamento. Uma nova atribuição substitui a anterior.</p>
  <select aria-label="Entregador autorizado" className="input" value={driver} onChange={e=>setDriver(e.target.value)} disabled={busy}>
   <option value="">Selecione um entregador</option>
   {drivers.map(d=><option key={d.id} value={d.id}>{d.nome || d.email}</option>)}
  </select>
  <button type="button" className="btn-secondary" disabled={!driver || busy} onClick={assign}>{busy?'Confirmando…':'Confirmar atribuição'}</button>
  {message && <p role="status" className="text-sm">{message}</p>}
 </fieldset>
}
