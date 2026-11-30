import { db, runQuery, toSnake } from './_base.js';



export async function listar({ busca, status, page = 0, pageSize = 100, orderBy = 'created_at', ascending = false, resumo = false } = {}) {
  const sortColumn = ['created_at', 'data_entrega'].includes(orderBy) ? orderBy : 'created_at';
  let q = db()
    .from('veiculos')
      .select(resumo ? 'id,modelo,placa,chassi,cor,ano,status,cliente_id,pacote,estetica_concluida,cliente:clientes(id,nome)' : "*, cliente:clientes(id, nome, telefone, email, estado, vendedor, tipo, placa_na_loja)", { count: resumo ? undefined : 'exact' })
    .order(sortColumn, { ascending, nullsFirst: false })
    .range(page * pageSize, (page + 1) * pageSize - 1);

  if (status) q = q.eq('status', status);
  if (busca) {
    const termo = `%${busca}%`;
    q = q.or(`modelo.ilike.${termo},placa.ilike.${termo},chassi.ilike.${termo},vendedor.ilike.${termo}`);
  }

  return await runQuery(q, { camel: false });
}

const SELECT_COM_CLIENTE = "*, cliente:clientes(id, nome, telefone, email, estado, vendedor, tipo, placa_na_loja)"

export async function listarPorCliente(clienteId) {
  return await runQuery(
    db()
      .from('veiculos')
      .select(SELECT_COM_CLIENTE)
      .eq('cliente_id', clienteId)
      .order('created_at', { ascending: false }),
    { camel: false },
  );
}

export async function obter(id) {
  return await runQuery(
    db().from('veiculos').select(SELECT_COM_CLIENTE).eq('id', id).maybeSingle(),
    { camel: false },
  );
}


export async function obterPorChassi(chassi) {
  const clean = String(chassi || '').trim().toUpperCase();
  if (!clean) return { data: null, error: null };
  return await runQuery(
    db()
      .from('veiculos')
      .select(SELECT_COM_CLIENTE)
      .eq('chassi', clean)
      .maybeSingle(),
    { camel: false },
  );
}

export async function criar(payload) {
  const snake = toSnake(normalizeVeiculo(payload));
  return await runQuery(
    db().from('veiculos').insert(snake).select(SELECT_COM_CLIENTE).single(),
    { camel: false },
  );
}

export async function atualizar(id, payload) {
  const snake = toSnake(normalizeVeiculo(payload));
  delete snake.id;
  delete snake.created_at;
  return await runQuery(
    db().from('veiculos').update(snake).eq('id', id).select(SELECT_COM_CLIENTE).single(),
    { camel: false },
  );
}

export async function excluir(id) {
  return await runQuery(db().from('veiculos').delete().eq('id', id), { camel: false });
}


export async function marcarEntregue(id, { assinatura, nomeAssinante } = {}) {
  const patch = {
    status: 'Entregue',
    data_entrega: new Date().toISOString().slice(0, 10),
    assinado_em: assinatura ? new Date().toISOString() : null,
    assinatura: assinatura || null,
    nome_assinante: nomeAssinante || null,
  };
  return await runQuery(
    db().from('veiculos').update(patch).eq('id', id).select().single(),
    { camel: false },
  );
}

function normalizeVeiculo(payload) {
  const out = { ...(payload || {}) };
  delete out.id;
  delete out.createdAt;
  delete out.updatedAt;
  delete out.cliente;

  for (const k of ['dataEntrega', 'chassi', 'placa', 'vendedor', 'cor', 'assinatura', 'nomeAssinante', 'pacote']) {
    if (out[k] === '') out[k] = null;
  }
  if (out.clienteId === '') out.clienteId = null;
  if (out.ano != null && out.ano !== '') out.ano = Number(out.ano);
  if (Number.isNaN(out.ano)) out.ano = null;
  if (typeof out.esteticaConcluida === 'string') {
    out.esteticaConcluida = out.esteticaConcluida === 'true' || out.esteticaConcluida === true;
  }

  return out;
}
