export function completionRows({ checklist = {}, satisfacao = {} }) {
 const checks=[]
 for(const [topico,items] of Object.entries(checklist)) {
  if(topico==='acessorios') {
   if(items?.solicitou != null)checks.push({topico,item:'Cliente solicitou instalação de acessórios?',resposta:!!items.solicitou})
   for(const item of items?.itens || [])if(item.nome)checks.push({topico,item:item.nome,resposta:item.instalado===true})
  } else for(const [item,value] of Object.entries(items || {}))if(value?.resposta!=null)
   checks.push({topico,item,resposta:!!value.resposta,observacao:value.observacao || null})
 }
 const levels={satisfeito:5,neutro:3,insatisfeito:1}
 const ratings=Object.entries(satisfacao).flatMap(([categoria,value])=>{
  const nivel=Number(value?.valor ?? levels[value?.nivel] ?? value?.nivel)
  return Number.isInteger(nivel) && nivel>=1 && nivel<=5 ? [{categoria,nivel,observacao:value?.observacao || null}]:[]
 })
 return {checklist:checks,satisfacao:ratings}
}

                                                                                                                 
const attempts=new Map()
export async function completeDelivery({id,payload,client,upload,remove}) {
 const requestId=payload.requestId
 if(!/^[0-9a-f-]{36}$/i.test(requestId || ''))return {data:null,error:new Error('Identificador de conclusão inválido.')}
 const key=`${id}/${requestId}`
 const files=payload.fotosFiles || []
 const fingerprint=JSON.stringify({rows:completionRows(payload),assinatura:payload.assinatura,nome:payload.nomeAssinante,observacoes:payload.observacoes})
 let attempt=attempts.get(key)
 if(attempt && (attempt.fingerprint!==fingerprint || attempt.files.length!==files.length || attempt.files.some((file,i)=>file!==files[i])))
  return {data:null,error:new Error('A tentativa anterior está pendente. Reenvie os mesmos dados ou feche e reabra o painel para iniciar outra tentativa.')}
 if(!attempt){
  if(attempts.size>=20)return {data:null,error:new Error('Há tentativas pendentes. Confirme o estado das entregas antes de iniciar outra.')}
  attempt={photos:[],fingerprint,files:[...files]};attempts.set(key,attempt)
 }
 try {
  const prior=await client.from('entregas').select('id,veiculo_id,placa,status,conclusao_request_id').eq('id',id).single()
  if(prior.error)return {data:null,error:prior.error}
  if(prior.data.status==='Entregue') {
   if(prior.data.conclusao_request_id!==requestId)return {data:null,error:new Error('Entrega já concluída.')}
   attempts.delete(key);return {data:prior.data,error:null}
  }
  for(let i=attempt.photos.length;i<files.length;i++) {
   const file=files[i],path=`${id}/${requestId}-${i}-${file.name.replace(/[^a-zA-Z0-9._-]/g,'_')}`
   const result=await upload(path,file)
   if(result.error)return {data:null,error:result.error}
   attempt.photos.push({storage_path:path,content_type:file.type || null,size_bytes:file.size || 0})
  }
  const result=await client.rpc('concluir_entrega_atomica',{p_entrega_id:id,p_request_id:requestId,p_payload:{
   ...completionRows(payload),fotos:attempt.photos,assinatura:payload.assinatura || null,
   nome_assinante:payload.nomeAssinante || null,observacoes:payload.observacoes || null,
  }})
  if(!result.error){attempts.delete(key);return result}
                                                                                                                   
  if(/^[0-9A-Z]{5}$/.test(result.error.code || '')) {
   const cleanup=await remove(attempt.photos.map(p=>p.storage_path))
   if(!cleanup?.error)attempts.delete(key)
  }
  return result
 }catch(error){return {data:null,error}}
}
