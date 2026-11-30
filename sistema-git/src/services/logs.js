import { db, runQuery, toSnake } from './_base.js';



export async function listar({ busca, tipo, acao, dataIni, dataFim, page = 0, pageSize = 100 } = {}) {
  let q = db()
    .from('logs')
    .select("*, usuario:usuarios(id, nome, email)", { count: 'exact' })
    .order('timestamp', { ascending: false })
    .range(page * pageSize, (page + 1) * pageSize - 1);

  if (tipo) q = q.eq('tipo', tipo);
  if (acao) q = q.eq('acao', acao);
  if (dataIni) q = q.gte('timestamp', dataIni);
  if (dataFim) q = q.lte('timestamp', dataFim);
  if (busca) {
    const termo = `%${busca}%`;
    q = q.or(`recurso.ilike.${termo},detalhes::text.ilike.${termo},acao.ilike.${termo}`);
  }

  return await runQuery(q, { camel: false });
}

export async function criar(payload, { usuarioId } = {}) {
  const snake = toSnake(payload);
  if (usuarioId) snake.usuario_id = usuarioId;

  delete snake.usuario_nome;
  delete snake.usuarioNome;
  return await runQuery(
    db().rpc('registrar_evento_cliente', { p_evento: snake }),
    { camel: false },
  );
}


export async function registrar({
  tipo, acao, recurso, recursoId, detalhes, antes, depois,
  usuarioId,
}) {
  return await criar({
    tipo,
    acao,
    recurso,
    recursoId,
    detalhes,
    antes,
    depois,
  }, { usuarioId });
}