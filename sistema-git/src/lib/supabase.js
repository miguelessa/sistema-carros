





import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const SESSION_STORAGE_KEY = 'frota_supabase_auth';

function looksLikePlaceholder(value) {
  if (!value || typeof value !== 'string') return true;
  const normalized = value.trim().toLowerCase();
  return (
    normalized === '' ||
    normalized.includes('seu-projeto') ||
    normalized.includes('substitua') ||
    normalized.includes('example') ||
    normalized.includes('sua-anon-key') ||
    normalized.includes('eyj...') ||
    normalized.includes('your_') ||
    normalized.includes('placeholder')
  );
}

function looksLikeSupabaseUrl(value) {
  if (!value || typeof value !== 'string') return false;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    const isSupabaseHost = host.endsWith('.supabase.co') || host.endsWith('.supabase.in');
    const subdomainPattern = /^[a-z0-9-]+$/;
    return isSupabaseHost && subdomainPattern.test(host.replace(/\.supabase\.(co|in)$/u, ''));
  } catch {
    return false;
  }
}

const isConfigured = Boolean(url) && Boolean(anonKey) && !looksLikePlaceholder(url) && !looksLikePlaceholder(anonKey) && looksLikeSupabaseUrl(url);

if (!isConfigured) {
                                                                     
  console.error("[supabase] Configuração inválida. Verifique as variáveis VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY.");
  const reason = !url || looksLikePlaceholder(url)
    ? "VITE_SUPABASE_URL ausente ou ainda com valor placeholder."
    : !looksLikeSupabaseUrl(url)
      ? "VITE_SUPABASE_URL não é uma URL válida do Supabase. Use algo como https://meu-projeto.supabase.co."
      : "VITE_SUPABASE_ANON_KEY ausente ou ainda com valor placeholder.";

  const message =
    "[supabase] Configuração incompleta: " +
    reason +
    " Preencha o .env com a URL real do projeto e a anon key do Supabase.";

  if (import.meta.env.PROD) {
    console.warn(message);
  } else {
    console.info(message);
  }
}

const transientStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};

export const supabase = isConfigured
  ? createClient(url, anonKey, {
      auth: {

        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        storage: window.localStorage,
        storageKey: SESSION_STORAGE_KEY,
      },
      global: {
        headers: { 'x-application-name': 'gestao-de-frota' },
      },
    })
  : null;

export function createTransientSupabaseClient() {
  if (!isConfigured) {
    throw new Error("Supabase não configurado. Preencha VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no ambiente.")
  }
  return createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storage: transientStorage,
    },
    global: {
      headers: { 'x-application-name': 'gestao-de-frota-transient' },
    },
  })
}


export const supabaseConfigured = isConfigured;


export function requireSupabase() {
  if (!supabase) {
    throw new Error(
      "Supabase não configurado. Preencha VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no ambiente.",
    );
  }
  return supabase;
}
