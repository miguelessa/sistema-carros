import { db, runQuery, toSnake } from './_base.js';



export async function listar({ busca, status, entregadorId, page = 0, pageSize = 100 } = {}) {
  let q = db()
    .from('agenda')
    .select('*', { count: 'exact' })
    .order('data', { ascending: true })
    .range(page * pageSize, (page + 1) * pageSize - 1);

  if (status) q = q.eq('status', status);
  if (entregadorId) q = q.eq('entregador_id', entregadorId);
  if (busca) {
    const termo = `%${busca}%`;
    q = q.or(`nome.ilike.${termo},telefone.ilike.${termo},local.ilike.${termo},chassi.ilike.${termo}`);
  }

  return await runQuery(q, { camel: false });
}

export async function obter(id) {
  const { data, error } = await db().from('agenda').select('*').eq('id', id).maybeSingle();
  return { data, error };
}

export async function criar(payload) {
  const snake = toSnake(stripSystemFields(payload));
  const { data, error } = await db().from('agenda').insert(snake).select().single();
  return { data: error ? null : data, error };
}

export async function atualizar(id, payload) {
  const snake = toSnake(stripSystemFields(payload));
  delete snake.id;
  delete snake.created_at;
  const { data, error } = await db().from('agenda').update(snake).eq('id', id).select().single();
  return { data: error ? null : data, error };
}

export async function concluir(id) {
  const { data, error } = await db().from('agenda').update({ status: 'concluido' }).eq('id', id).select().single();
  return { data: error ? null : data, error };
}

export async function excluir(id) {
  const { data, error } = await db().from('agenda').delete().eq('id', id);
  return { data, error };
}

function stripSystemFields(obj) {
  const out = { ...(obj || {}) };
  delete out.id;
  delete out.createdAt;
  delete out.updatedAt;

  delete out.criadoEm;

  for (const k of ['data', 'hora', 'telefone', 'local', 'chassi', 'servicos', 'dataFaturamento']) {
    if (out[k] === '') out[k] = null;
  }
  if (out.clienteId === '') out.clienteId = null;
  if (out.veiculoId === '') out.veiculoId = null;
  if (out.entregadorId === '') out.entregadorId = null;
  return out;
}