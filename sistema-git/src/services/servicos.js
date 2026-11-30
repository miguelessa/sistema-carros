import { db, runQuery, toSnake } from './_base.js';

const SELECT = "*, veiculo:veiculos(id, modelo, placa, chassi, cor, status)";

export async function listar({ pageSize = 200, resumo = false } = {}) {
  return await runQuery(
    db().from('servicos').select(resumo ? 'id,veiculo_id,etapas,pacotes,updated_at' : SELECT).order('updated_at', { ascending: false }).range(0, pageSize - 1),
    { camel: false },
  );
}

export async function obterPorVeiculo(veiculoId) {
  if (!veiculoId) return { data: null, error: null };
  return await runQuery(
    db().from('servicos').select(SELECT).eq('veiculo_id', veiculoId).maybeSingle(),
    { camel: false },
  );
}

export async function criar(payload) {
  return await runQuery(
    db().from('servicos').insert(toSnake(payload)).select(SELECT).single(),
    { camel: false },
  );
}

export async function atualizar(id, payload, { expectedUpdatedAt } = {}) {
  const snake = toSnake(payload);
  delete snake.id;
  delete snake.veiculoId;
  delete snake.createdAt;
  delete snake.updatedAt;
  let query = db().from('servicos').update(snake).eq('id', id);
  if (expectedUpdatedAt) query = query.eq('updated_at', expectedUpdatedAt);
  return await runQuery(
    query.select(SELECT).single(),
    { camel: false },
  );
}

export async function upsertPorVeiculo(veiculoId, payload, { expectedUpdatedAt } = {}) {
  if (!veiculoId) return { data: null, error: new Error("veiculoId obrigatório") };
  const { data: existente, error } = await obterPorVeiculo(veiculoId);
  if (error) return { data: null, error };
  if (expectedUpdatedAt !== undefined && (existente?.updated_at || null) !== expectedUpdatedAt) {
    return { data: null, error: new Error('Este serviço foi atualizado por outra pessoa. Feche e abra o cartão novamente antes de alterar.') };
  }
  const snake = toSnake({ ...payload, veiculoId });
  delete snake.updatedAt;
  delete snake.createdAt;
  if (existente?.id) {
    delete snake.veiculoId;
    return atualizar(existente.id, snake, { expectedUpdatedAt });
  }
  return criar(snake);
}
