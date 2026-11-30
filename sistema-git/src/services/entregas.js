import { db, runQuery, toCamel, toSnake } from './_base.js';
import { uploadFile, removeFile } from './storage.js';
import { completeDelivery } from '../utils/deliveryCompletion.js';



export async function listar({ busca, status, motoristaId, page = 0, pageSize = 100, orderBy = 'previsao', ascending = true } = {}) {
  const sortColumn = ['previsao', 'concluida_em', 'created_at'].includes(orderBy) ? orderBy : 'previsao';
  let q = db()
    .from('entregas')
    .select(`
      *,
      veiculo:veiculos(id, modelo, placa, chassi),
      cliente:clientes(id, nome, telefone),
      motorista_user:usuarios!entregas_motorista_id_fkey(id, nome, email, perfil)
    `, { count: 'exact' })
    .order(sortColumn, { ascending, nullsFirst: false })
    .range(page * pageSize, (page + 1) * pageSize - 1);

  if (status) q = q.eq('status', status);
  if (motoristaId) q = q.eq('motorista_id', motoristaId);
  if (busca) {
    const termo = `%${busca}%`;
    q = q.or(`origem.ilike.${termo},destino.ilike.${termo},placa.ilike.${termo},motorista.ilike.${termo}`);
  }

  return await runQuery(q, { camel: false });
}

export async function obter(id) {
  return await runQuery(
    db().from('entregas').select('*').eq('id', id).maybeSingle(),
    { camel: false },
  );
}

export async function criar(payload) {
  const snake = toSnake(stripSystemFields(payload));
  return await runQuery(
    db().from('entregas').insert(snake).select().single(),
    { camel: false },
  );
}

export async function atualizar(id, payload) {
  const snake = toSnake(stripSystemFields(payload));
  delete snake.id;
  delete snake.created_at;
  return await runQuery(
    db().from('entregas').update(snake).eq('id', id).select().single(),
    { camel: false },
  );
}

export async function atualizarStatus(id, novoStatus) {
  return await runQuery(
    db()
      .from('entregas')
      .update({
        status: novoStatus,

        saida: novoStatus === 'Entregue' ? new Date().toISOString() : undefined,
      })
      .eq('id', id)
      .select()
      .single(),
    { camel: false },
  );
}


export async function concluir(id, payload = {}) {
  return completeDelivery({ id, payload, client: db(),
    upload: (path,file) => uploadFile('entregas-fotos',path,file,{upsert:false}),
    remove: paths => removeFile('entregas-fotos',paths),
  });
}

export async function garantirParaVeiculo({
  veiculoId,
  clienteId,
  motoristaId,
  motorista,
  placa,
  destino,
  previsao,
} = {}) {
  if (!veiculoId || !motoristaId) {
    return { data: null, error: new Error("Veículo e entregador são obrigatórios.") };
  }

  const existing = await db()
    .from('entregas')
    .select('*')
    .eq('veiculo_id', veiculoId)
    .neq('status', 'Cancelado')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existing.error) return { data: null, error: existing.error };

  const row = existing.data;
  if (row && row.status !== 'Entregue') {
    if (!row.motorista_id) {
      const claimed = await db()
        .from('entregas')
        .update({
          motorista_id: motoristaId,
          motorista: motorista || row.motorista,
        })
        .eq('id', row.id)
        .select()
        .single();
      return { data: claimed.data ? toCamel(claimed.data) : null, error: claimed.error };
    }
    if (row.motorista_id === motoristaId) {
      return { data: toCamel(row), error: null };
    }
    return { data: null, error: new Error("Este veículo já está atribuído a outro entregador.") };
  }

  return await runQuery(
    db().from('entregas').insert(toSnake({
      origem: "Pátio principal",
      destino: destino || "A definir",
      motorista: motorista || 'Entregador',
      motoristaId,
      placa: placa || '-',
      status: 'Pendente',
      previsao: previsao || null,
      veiculoId,
      clienteId: clienteId || null,
    })).select().single(),
    { camel: true },
  );
}

export async function excluir(id) {
  return await runQuery(db().from('entregas').delete().eq('id', id), { camel: false });
}


export async function obterDetalhes(id) {
  if (!id) return { data: null, error: new Error("id obrigatório") }

  const [entregaRes, fotosRes, checklistRes, satisfacaoRes] = await Promise.all([
    runQuery(
      db()
        .from('entregas')
        .select(`
          *,
          veiculo:veiculos(id, modelo, placa, chassi, cor, ano, assinatura, nome_assinante, assinado_em),
          cliente:clientes(id, nome, telefone, email),
          motorista_user:usuarios!entregas_motorista_id_fkey(id, nome, email, perfil)
        `)
        .eq('id', id)
        .maybeSingle(),
      { camel: false },
    ),
    runQuery(
      db()
        .from('entrega_fotos')
        .select("id, entrega_id, storage_path, url_publica, content_type, size_bytes, created_at")
        .eq('entrega_id', id)
        .order('created_at', { ascending: true }),
      { camel: false },
    ),
    runQuery(
      db()
        .from('entrega_checklist')
        .select("id, entrega_id, topico, item, resposta, observacao, created_at")
        .eq('entrega_id', id)
        .order('topico', { ascending: true }),
      { camel: false },
    ),
    runQuery(
      db()
        .from('entrega_satisfacao')
        .select("id, entrega_id, categoria, nivel, observacao, created_at")
        .eq('entrega_id', id)
        .order('categoria', { ascending: true }),
      { camel: false },
    ),
  ])

  if (entregaRes.error) return { data: null, error: entregaRes.error }


  const fotosRaw = fotosRes.data || []
  const fotos = fotosRaw.map((f) => {
    const camel = toCamel(f)
                                                                              
    camel.urlPublica = null
    return camel
  })

  return {
    data: {
      fotosError: fotosRes.error?.message || null,
      entrega: entregaRes.data ? toCamel(entregaRes.data) : null,
      fotos,
      checklist: (checklistRes.data || []).map(toCamel),
      satisfacao: (satisfacaoRes.data || []).map(toCamel),
    },
    error: null,
  }
}

function stripSystemFields(obj) {
  const out = { ...obj };
  delete out.id;
  delete out.createdAt;
  delete out.updatedAt;
  delete out.veiculo;
  delete out.cliente;
  delete out.motoristaUser;
  return out;
}
