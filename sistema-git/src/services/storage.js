
import { db } from './_base.js';
import { sanitizeString } from '../utils/sanitize.js';


export async function uploadFile(bucket, path, file, { upsert = false, contentType } = {}) {
  if (!file) return { data: null, error: new Error("Arquivo não informado.") };
  const options = { upsert };
  if (contentType) options.contentType = contentType;
  else if (file.type) options.contentType = file.type;
  const { data, error } = await db().storage.from(bucket).upload(path, file, options);
  if (error) {
    const msg = String(error.message || '')
    if (/bucket.*not found/i.test(msg) || /not.*found.*bucket/i.test(msg)) {
      return { data: null, error: new Error(
        `Bucket privado "${bucket}" não existe no Supabase Storage. ` +
        "Aplique supabase/security_hardening.sql no SQL Editor do Supabase."
      ) }
    }
    return { data, error }
  }
  return { data, error };
}


export async function getSignedUrl(bucket, paths, expiresIn = 3600) {
  const list = Array.isArray(paths) ? paths : [paths];
  try {
    const { data, error } = await db().storage.from(bucket).createSignedUrls(list, expiresIn);
    if (error) return { data: null, error };
    const map = {};
    (data || []).forEach((row, i) => {
      if (row?.path && row?.signedUrl) map[row.path] = row.signedUrl;
    });
    if (list.some(path => !map[path])) {
      return { data: map, error: new Error('Acesso às fotos indisponível. Confira o vínculo da entrega e as políticas SELECT do Storage.') };
    }
    return { data: map, error: null };
  } catch (e) {
    return { data: null, error: e };
  }
}


export async function removeFile(bucket, paths) {
  const list = Array.isArray(paths) ? paths : [paths];
  const { data, error } = await db().storage.from(bucket).remove(list);
  return { data, error };
}

export async function downloadFile(bucket, path) {
  return db().storage.from(bucket).download(path);
}


export function makeFotoPath({ userId, entregaId, originalName }) {
  const safe = sanitizeString(originalName || 'foto', 60).replace(/[^a-zA-Z0-9._-]/g, '_');
  return `${userId || 'anon'}/${entregaId || 'sem-entrega'}/${Date.now()}-${safe}`;
}


export function makeNfePath({ userId, originalName }) {
  const safe = sanitizeString(originalName || 'nfe', 60).replace(/[^a-zA-Z0-9._-]/g, '_');
  return `${userId || 'anon'}/${Date.now()}-${safe}`;
}
