import { db, runQuery, toCamel, toSnake } from './_base.js';



const COLUNAS_CLIENTE = [
  'id',
  'nome',
  'email',
  'telefone',
  'estado',
  'tipo',
  'status',
  'vendedor',
  'tipo_venda',
  'placa_na_loja',
  'criado_em',
  'created_at',
  'updated_at',
].join(", ")


function semDocumento(row) {
  if (!row) return row
  const {
    documento,
    cpf,
    cpfCnpj,
    cpf_cnpj: _cpfSnake,
    ...rest
  } = row
  return rest
}

function comCpf(row, cpfCnpj = null) {
  const base = semDocumento(row)
  if (!base) return base
  const valor = cpfCnpj || null
  return { ...base, cpfCnpj: valor, cpf: valor }
}

async function buscarDocumentos(ids) {
  const clean = [...new Set((ids || []).filter(Boolean))]
  if (clean.length === 0) return new Map()
  try {
    const { data, error } = await db()
      .from('clientes_documento')
      .select("cliente_id, cpf_cnpj")
      .in('cliente_id', clean)
    if (error || !data) return new Map()
    return new Map(
      data.map((d) => [d.cliente_id || d.clienteId, d.cpf_cnpj || d.cpfCnpj || null]),
    )
  } catch {
    return new Map()
  }
}


async function buscarCpfLegado(ids) {
  const clean = [...new Set((ids || []).filter(Boolean))]
  if (clean.length === 0) return new Map()
  try {
    const { data, error } = await db()
      .from('clientes')
      .select("id, cpf_cnpj")
      .in('id', clean)
    if (error || !data) return new Map()
    return new Map(
      data.map((d) => [d.id, d.cpf_cnpj || d.cpfCnpj || null]),
    )
  } catch {
    return new Map()
  }
}

async function anexarDocumentos(rows) {
  const list = Array.isArray(rows) ? rows : rows ? [rows] : []
  if (list.length === 0) return rows
  const docs = await buscarDocumentos(list.map((r) => r.id))
  const missing = list.filter((r) => !docs.get(r.id)).map((r) => r.id)
  if (missing.length > 0) {
    const legado = await buscarCpfLegado(missing)
    for (const [id, valor] of legado) {
      if (valor) docs.set(id, valor)
    }
  }
  const merged = list.map((r) => comCpf(r, docs.get(r.id) || null))
  return Array.isArray(rows) ? merged : merged[0]
}

async function gravarDocumento(clienteId, cpfCnpj) {
  if (!clienteId) return
  const valor = cpfCnpj == null ? null : String(cpfCnpj).trim()
  try {
    if (!valor) {
      await db().from('clientes_documento').delete().eq('cliente_id', clienteId)
      return
    }
    await db().from('clientes_documento').upsert(
      { cliente_id: clienteId, cpf_cnpj: valor, updated_at: new Date().toISOString() },
      { onConflict: 'cliente_id' },
    )
  } catch (err) {
    console.warn("[clientes] documento (CPF) não gravado:", err)
  }
}

export async function listar({ busca, status, page = 0, pageSize = 100, incluirDocumento = false } = {}) {
  const aplicarFiltros = (q) => {
    if (status) q = q.eq('status', status)
    if (busca) {
      const termo = `%${busca}%`
      q = q.or(`nome.ilike.${termo},email.ilike.${termo},telefone.ilike.${termo}`)
    }
    return q
  }

  let q = aplicarFiltros(
    db()
      .from('clientes')
      .select(COLUNAS_CLIENTE, { count: 'exact' })
      .order('nome', { ascending: true })
      .range(page * pageSize, (page + 1) * pageSize - 1),
  )

  let res = await runQuery(q)
  if (res.error) {
    q = aplicarFiltros(
      db()
        .from('clientes')
        .select('*', { count: 'exact' })
        .order('nome', { ascending: true })
        .range(page * pageSize, (page + 1) * pageSize - 1),
    )
    res = await runQuery(q)
  }
  if (res.error || !res.data) return res
  if (!incluirDocumento) {
    const data = Array.isArray(res.data) ? res.data.map(semDocumento) : semDocumento(res.data)
    return { ...res, data }
  }
  const data = await anexarDocumentos(res.data)
  return { ...res, data }
}

export async function obter(id, { incluirDocumento = false } = {}) {
  const res = await runQuery(
    db().from('clientes').select(COLUNAS_CLIENTE).eq('id', id).maybeSingle(),
  );
  if (res.error || !res.data) return res
  if (!incluirDocumento) return { ...res, data: semDocumento(res.data) }
  const data = await anexarDocumentos(res.data)
  return { ...res, data }
}

export async function criar(payload) {
  const normalized = normalizeCliente(payload)

  if (normalized.status == null) normalized.status = 'Ativo'
  if (normalized.tipoVenda == null) normalized.tipoVenda = 'Direta'
  const cpfCnpj = normalized.cpfCnpj
  delete normalized.cpfCnpj
  const snake = toSnake(normalized)
  delete snake.cpf_cnpj
  const res = await runQuery(
    db().from('clientes').insert(snake).select(COLUNAS_CLIENTE).single(),
  );
  if (res.error || !res.data) return res
  await gravarDocumento(res.data.id, cpfCnpj)
  return { ...res, data: comCpf(res.data, cpfCnpj) }
}

export async function atualizar(id, payload) {
  const normalized = normalizeCliente(payload)
  const cpfCnpj = normalized.cpfCnpj
  delete normalized.cpfCnpj
  const snake = toSnake(normalized);
  delete snake.id;
  delete snake.created_at;
  delete snake.cpf_cnpj

  delete snake.status;
  delete snake.tipo_venda;
  const res = await runQuery(
    db().from('clientes').update(snake).eq('id', id).select(COLUNAS_CLIENTE).single(),
  );
  if (res.error || !res.data) return res
  if (cpfCnpj !== undefined) await gravarDocumento(id, cpfCnpj)
  return { ...res, data: comCpf(res.data, cpfCnpj) }
}

export async function excluir(id) {
  const { data, error } = await db().from('clientes').delete().eq('id', id);
  return { data, error };
}


function normalizeCliente(payload) {
  const out = { ...(payload || {}) };

  if (out.cpf != null && (out.cpfCnpj == null || out.cpfCnpj === '')) {
    out.cpfCnpj = out.cpf;
  }
  delete out.cpf;

  delete out.id;
  delete out.createdAt;
  delete out.updatedAt;
  delete out.documento;

  if (out.criadoEm && typeof out.criadoEm === 'string' && out.criadoEm.length > 10) {
    out.criadoEm = out.criadoEm.slice(0, 10);
  }
  if (out.criadoEm === '') out.criadoEm = null;

  out.placaNaLoja = !!out.placaNaLoja;

  for (const k of ['email', 'telefone', 'estado', 'vendedor', 'tipoVenda', 'cpfCnpj', 'status']) {
    if (out[k] === '') out[k] = null;
  }

  return out;
}

export { toCamel };
