import { db, runQuery, toSnake } from './_base.js';



export async function listar({ status, solicitanteId, tipo, page = 0, pageSize = 100 } = {}) {
  let q = db()
    .from('solicitacoes')
    .select('*', { count: 'exact' })
    .order('criado_em', { ascending: false })
    .range(page * pageSize, (page + 1) * pageSize - 1);

  if (status) q = q.eq('status', status);
  if (solicitanteId) q = q.eq('solicitante_id', solicitanteId);
  if (tipo) q = q.eq('tipo', tipo);

  return await runQuery(q, { camel: false });
}

export async function criar(payload, { solicitanteId } = {}) {
  const snake = toSnake(stripSystemFields(payload));
  if (solicitanteId) snake.solicitante_id = solicitanteId;
  return await runQuery(
    db().from('solicitacoes').insert(snake).select().single(),
    { camel: false },
  );
}


export async function resolver(id, decisao, justificativa = '') {
  if (!['aprovado', 'rejeitado'].includes(decisao)) {
    return { data: null, error: { message: "Decisão inválida." } };
  }
  return await runQuery(
    db()
      .from('solicitacoes')
      .update({
        status: decisao,
        resolucao: decisao,
        justificativa,
        resolvido_em: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single(),
    { camel: false },
  );
}

export async function excluir(id) {
  return await runQuery(
    db().from('solicitacoes').delete().eq('id', id),
    { camel: false },
  );
}

function stripSystemFields(obj) {
  const out = { ...obj };
  delete out.id;
  delete out.createdAt;
  delete out.updatedAt;
  delete out.criadoEm;
  delete out.status;
  delete out.resolucao;
  delete out.resolvidoEm;
  return out;
}