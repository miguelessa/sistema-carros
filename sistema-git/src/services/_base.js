

import { requireSupabase } from '../lib/supabase.js';


export function toCamel(row) {
  if (!row || typeof row !== 'object') return row;
  if (Array.isArray(row)) return row.map(toCamel);
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    const camel = k.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
    out[camel] = v;
  }
  return out;
}


export function toSnake(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(toSnake);
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    const snake = k.replace(/[A-Z]/g, c => '_' + c.toLowerCase());
    out[snake] = v;
  }
  return out;
}


export async function runQuery(promise, { camel = true } = {}) {
  const { data, error } = await promise;
  if (error) return { data: null, error };
  return { data: camel && data ? toCamel(data) : data, error: null };
}


export function formatError(error, fallback = "Erro desconhecido.") {
  if (!error) return null;
  if (typeof error === 'string') return error;



  const code = error.code || (error.cause && error.cause.code);
  const message = String(error.message || '');
  const friendly = {
    '23503': "Registro referenciado não existe (cliente ou veículo).",
    '23505': "Já existe um registro com esses dados (ex.: chassi duplicado).",
    '23514': "Dados inválidos: verifique os campos obrigatórios.",
    '42501': "Você não tem permissão para essa ação.",
    'PGRST116': "Registro não encontrado.",
    'PGRST204': "Campo incompatível com o banco. Atualize o app ou rode as migrations SQL.",
    '401': "Sessão expirada: faça login novamente.",
    '403': "Acesso negado.",
  };
  if (code && friendly[code]) return friendly[code];

  if (/could not find the .+ column/i.test(message) || /schema cache/i.test(message)) {
    return "O banco está desatualizado. Rode as migrations SQL no Supabase (placa_na_loja, etc.).";
  }
  if (/invalid input syntax for type date/i.test(message)) {
    return "Data inválida. Deixe em branco ou use o formato AAAA-MM-DD.";
  }
  if (/invalid input syntax for type time/i.test(message)) {
    return "Hora inválida. Deixe em branco ou use o seletor de hora.";
  }
  if (/duplicate key/i.test(message) || /unique constraint/i.test(message)) {
    return "Já existe um registro com esses dados (ex.: chassi duplicado).";
  }
  return message || fallback;
}


export function stripSystemFields(payload) {
  if (!payload || typeof payload !== 'object') return payload;
  const out = { ...payload };
  for (const k of ['id', 'createdAt', 'updatedAt', 'created_at', 'updated_at']) {
    delete out[k];
  }
  return out;
}


export function db() {
  return requireSupabase();
}