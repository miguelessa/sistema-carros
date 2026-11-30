import { db, runQuery } from './_base.js';
import {
  enviarParaTodos,
  enviarParaTodosEntregadores,
  enviarParaTodosOperadores,
} from './notificacoes.js';
import { normalizarPermissoes, chaveValida } from '../utils/permissoes.js';


export async function listar() {
  return await runQuery(
    db().from('admin_emails').select('*').order('email'),
    { camel: false },
  );
}

export async function adicionar(email) {
  const clean = String(email || '').trim().toLowerCase();
  return await runQuery(
    db()
      .from('admin_emails')
      .upsert({ email: clean }, { onConflict: 'email', ignoreDuplicates: false })
      .select()
      .single(),
    { camel: false },
  );
}

export async function remover(email) {
  return await runQuery(
    db().from('admin_emails').delete().eq('email', email),
    { camel: false },
  );
}


export async function promoverExistente(email) {
  const clean = String(email || '').trim().toLowerCase();
  return await runQuery(
    db()
      .from('usuarios')
      .update({ perfil: 'operador' })
      .eq('email', clean)
      .select()
      .single(),
    { camel: false },
  );
}

const PERFIS_VALIDOS = ['operador', 'entregador', 'supervisor'];

export async function criarUsuario(email,password,perfil='entregador') {
  const result=await db().functions.invoke('admin-users',{body:{action:'create',email,password,perfil}});
  return {data:result.data,error:result.error || (result.data?.error ? new Error(result.data.error):null)};
}

export async function definirPerfil(userId, perfil) {
  const perfilClean = PERFIS_VALIDOS.includes(perfil) ? perfil : 'entregador';
  if (!userId) return { data: null, error: new Error("userId obrigatório.") };
  return await runQuery(
    db().from('usuarios').update({ perfil: perfilClean }).eq('id', userId).select().single(),
    { camel: false },
  );
}


export async function setPassword(userId,password) {
  const result=await db().functions.invoke('admin-users',{body:{action:'password',userId,password}});
  return {data:result.data,error:result.error || (result.data?.error ? new Error(result.data.error):null)};
}

export async function listarUsuarios({ page = 0, pageSize = 100 } = {}) {
  const range = [page * pageSize, page * pageSize + pageSize - 1];
  const withNivel = await db().from('usuarios')
    .select("id, email, nome, telefone, perfil, nivel, ativo, permissoes, created_at, updated_at", { count: 'exact' })
    .order('nome')
    .range(...range);

  const missingNivel =
    withNivel.error &&
    (withNivel.error.code === '42703' ||
      withNivel.error.code === 'PGRST204' ||
      /column .*nivel/i.test(withNivel.error.message || '') ||
      /'nivel'/i.test(withNivel.error.message || ''));

  if (!missingNivel) return withNivel;

  const basic = await db().from('usuarios')
    .select("id, email, nome, telefone, perfil, ativo, created_at, updated_at", { count: 'exact' })
    .order('nome')
    .range(...range);

  if (basic.error || !basic.data) return basic;
  return {
    ...basic,
    data: basic.data.map((u) => ({ ...u, nivel: 'operador' })),
  };
}


export async function promoverAdmin(userId) {
  if (!userId) return { data: null, error: new Error("userId obrigatório.") };
  return db().from('usuarios')
    .update({ nivel: 'admin' })
    .eq('id', userId)
    .select().single();
}


export async function rebaixarAdmin(userId) {
  if (!userId) return { data: null, error: new Error("userId obrigatório.") };
  return db().from('usuarios')
    .update({ nivel: 'operador' })
    .eq('id', userId)
    .select().single();
}


export async function setAtivo(userId, ativo) {
  if (!userId) return { data: null, error: new Error("userId obrigatório.") };
  return db().from('usuarios')
    .update({ ativo: !!ativo })
    .eq('id', userId)
    .select().single();
}






export async function listarPerfis() {
  return await runQuery(listarUsuarios({ pageSize: 500 }), { camel: false });
}


export async function atualizarPerfil(userId, patch = {}) {
  if (!userId) return { data: null, error: new Error("userId obrigatório.") };

  const allowed = {}
  if (typeof patch.ativo === 'boolean') allowed.ativo = patch.ativo
  if (typeof patch.nivel === 'string') allowed.nivel = patch.nivel
  if (typeof patch.nome === 'string') allowed.nome = patch.nome
  if (typeof patch.telefone === 'string') allowed.telefone = patch.telefone
  if (Array.isArray(patch.permissoes)) {

    const clean = normalizarPermissoes(patch.permissoes)
    if (clean.length === 0 && patch.permissoes.length > 0) {
      return { data: null, error: new Error("Nenhuma chave de permissão válida.") }
    }
    allowed.permissoes = clean
  }
  if (Object.keys(allowed).length === 0) {
    return { data: null, error: new Error("Nenhum campo válido para atualizar.") }
  }
  return await runQuery(
    db().from('usuarios').update(allowed).eq('id', userId).select().single(),
    { camel: false },
  );
}


export async function definirPermissoes(userId, permissoes) {
  if (!userId) return { data: null, error: new Error("userId obrigatório.") }
  if (!Array.isArray(permissoes)) return { data: null, error: new Error("Permissões inválidas.") }
  const clean = permissoes.filter(chaveValida)
  return await runQuery(
    db().from('usuarios').update({ permissoes: clean }).eq('id', userId).select().single(),
    { camel: false },
  )
}


export async function enviarNotificacao({ titulo, corpo, alvo }) {
  if (!titulo) return { data: null, error: new Error("Título obrigatório.") };
  if (alvo === 'todos_operadores') {
    const r = await enviarParaTodosOperadores({ titulo, corpo });
    if (r.error) return r;
    return { data: { destinatarios: "todos operadores" }, error: null };
  }
  if (alvo === 'todos_entregadores') {
    const r = await enviarParaTodosEntregadores({ titulo, corpo });
    if (r.error) return r;
    return { data: { destinatarios: "todos entregadores" }, error: null };
  }
  const r = await enviarParaTodos({ titulo, corpo });
  if (!r.error) return { data: { destinatarios: 'todos' }, error: null };

  const checkFail = r.error.code === '23514' || /escopo/i.test(r.error.message || '');
  if (!checkFail) return r;

  const [op, en] = await Promise.all([
    enviarParaTodosOperadores({ titulo, corpo }),
    enviarParaTodosEntregadores({ titulo, corpo }),
  ]);
  if (op.error) return op;
  if (en.error) return en;
  return { data: { destinatarios: 'todos' }, error: null };
}


export async function estatisticas() {
  try {
    const [cli, vei, ent, entC] = await Promise.all([
      db().from('clientes').select('id', { count: 'exact', head: true }),
      db().from('veiculos').select('id', { count: 'exact', head: true }),
      db().from('entregas').select('id', { count: 'exact', head: true }),
      db().from('entregas').select('id', { count: 'exact', head: true }).eq('status', 'Entregue'),
    ]);
    return {
      data: {
        clientes: cli.count ?? 0,
        veiculos: vei.count ?? 0,
        entregas: ent.count ?? 0,
        entregasConcluidas: entC.count ?? 0,
      },
      error: null,
    };
  } catch (e) {
    return { data: null, error: e };
  }
}