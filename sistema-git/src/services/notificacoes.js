
import { db } from './_base.js';


export async function enviarParaUsuario({ usuarioId, titulo, corpo }) {
  if (!usuarioId || !titulo) return { data: null, error: new Error("usuarioId e titulo são obrigatórios.") };
  const { data, error } = await db().from('notificacoes').insert({
    usuario_id: usuarioId,
    escopo: 'individual',
    titulo,
    corpo: corpo || null,
  }).select().single();
  return { data, error };
}


export async function enviarParaTodosEntregadores({ titulo, corpo }) {
  if (!titulo) return { data: null, error: new Error("Título obrigatório.") };

  const { data, error } = await db().from('notificacoes').insert({
    escopo: 'todos_entregadores',
    titulo,
    corpo: corpo || null,
  }).select().single();
  return { data, error };
}


export async function enviarParaTodosOperadores({ titulo, corpo }) {
  if (!titulo) return { data: null, error: new Error("Título obrigatório.") };
  const { data, error } = await db().from('notificacoes').insert({
    escopo: 'todos_operadores',
    titulo,
    corpo: corpo || null,
  }).select().single();
  return { data, error };
}


export async function enviarParaTodos({ titulo, corpo }) {
  if (!titulo) return { data: null, error: new Error("Título obrigatório.") };
  const { data, error } = await db().from('notificacoes').insert({
    escopo: 'todos',
    titulo,
    corpo: corpo || null,
  }).select().single();
  return { data, error };
}


export async function listarParaUsuario({ userId, perfil, page = 0, pageSize = 50 } = {}) {
  if (!userId) return { data: [], error: null };


  const escopoAlvo = (perfil === 'operador' || perfil === 'supervisor') ? 'todos_operadores' : 'todos_entregadores';
  const { data, error } = await db().from('notificacoes')
    .select('*', { count: 'exact' })
    .or(`usuario_id.eq.${userId},escopo.eq.${escopoAlvo},escopo.eq.todos`)
    .order('created_at', { ascending: false })
    .range(page * pageSize, page * pageSize + pageSize - 1);
  return attachReadState(data,error);
}


export async function marcarLida(id) {
  if (!id) return { data: null, error: new Error("id obrigatório.") };
  const { data, error } = await db().rpc('marcar_notificacoes_lidas', { p_ids: [id] });
  return { data, error };
}


export async function marcarTodasLidas({ userId, perfil }) {
  if (!userId) return { data: null, error: new Error("userId obrigatório.") };
  const result=await listarParaUsuario({userId,perfil,pageSize:500});
  if(result.error)return result;
  return db().rpc('marcar_notificacoes_lidas',{p_ids:result.data.filter(n=>!n.lida).map(n=>n.id)});
}


export async function listarTodas({ page = 0, pageSize = 100 } = {}) {
  const { data, error } = await db().from('notificacoes')
    .select('*')
    .order('created_at', { ascending: false })
    .range(page * pageSize, page * pageSize + pageSize - 1);
  return attachReadState(data,error);
}


export async function removerVarias(ids) {
  const clean = [...new Set((ids || []).filter(Boolean))];
  if (clean.length === 0) return { data: null, error: new Error("ids obrigatórios.") };
  const { data, error } = await db().from('notificacoes').delete().in('id', clean).select();
  return { data, error };
}

async function attachReadState(rows,error) {
  if(error)return {data:[],error};
  if(!rows?.length)return {data:[],error:null};
  const result=await db().from('notificacao_leituras').select('notificacao_id').in('notificacao_id',rows.map(n=>n.id));
  if(result.error)return {data:[],error:result.error};
  const read=new Set((result.data || []).map(r=>r.notificacao_id));
  return {data:rows.map(n=>({...n,lida:read.has(n.id)})),error:null};
}
