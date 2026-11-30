
import { db } from './_base.js';
import { uploadFile, makeNfePath } from './storage.js';
import { parseNfeText } from './nfeParser.js';

const BUCKET = 'nfs';

async function readTextFromFile(file) {
  if (!file) return null;
  try {
    if (typeof file.text === 'function') return await file.text();
  } catch {

  }

  try {
    const buffer = await file.arrayBuffer();
    return new TextDecoder('utf-8').decode(buffer);
  } catch {
    return null;
  }
}


export async function uploadNfe(file, { userId, clienteId, veiculoId } = {}) {
  if (!file) return { data: null, error: new Error("Arquivo de NF não informado.") };
  const path = makeNfePath({ userId, originalName: file.name });
  const { error: uploadErr } = await uploadFile(BUCKET, path, file);
  if (uploadErr) return { data: null, error: uploadErr };

  const rawText = await readTextFromFile(file);
  const parsed = rawText ? parseNfeText(rawText) : null;
  const hasUsefulData = Boolean(parsed?.numero || parsed?.chaveAcesso || parsed?.valorTotal || parsed?.cliente || parsed?.cnpj);

  const row = {
    cliente_id: clienteId || null,
    veiculo_id: veiculoId || null,
    storage_path: path,
    url_publica: null,
    status: hasUsefulData ? 'done' : 'pending',
    erro: hasUsefulData ? null : "Parse local não encontrou texto legível. O fluxo continuará com integração externa quando disponível.",
  };
  const { data, error } = await db().from('nfe_uploads').insert(row).select().single();
  return { data: data ? { ...data, parsed } : null, error };
}


export async function parseNfe(uploadId) {
  if (!uploadId) return { data: null, error: new Error("uploadId não informado.") };
  const { data: current, error: fetchError } = await db().from('nfe_uploads').select('*').eq('id', uploadId).single();
  if (fetchError) return { data: null, error: fetchError };

  const nextStatus = current?.erro ? 'pending' : 'done';
  const { data, error } = await db().from('nfe_uploads')
    .update({ status: nextStatus, erro: current?.erro ? current.erro : null })
    .eq('id', uploadId)
    .select().single();
  return { data, error };
}


export async function listar({ page = 0, pageSize = 50 } = {}) {
  const { data, error } = await db().from('nfe_uploads')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(page * pageSize, page * pageSize + pageSize - 1);
  return { data: data || [], error };
}
