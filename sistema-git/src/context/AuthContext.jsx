import IdleSessionWarning from '../components/IdleSessionWarning'
import { installIdleSession } from '../utils/idleSession'
import { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { supabase, requireSupabase, SESSION_STORAGE_KEY } from '../lib/supabase.js';
import { normalizeProfile } from '../utils/roles.js';

function sanitizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

const AuthContext = createContext(null);

const SESSION_KEY = 'byd_auth_session';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);                                   
  const [profile, setProfile] = useState(null);                                          
  const [loading, setLoading] = useState(true);                                
  const authGeneration = useRef(0);
  const authIdentity = useRef(null);

  const loadProfile = useCallback(async (authUser, generation = authGeneration.current) => {
    if (generation !== authGeneration.current) return null;
    if (!authUser) {
      setProfile(null);
      return null;
    }

    const client = requireSupabase();

    const selectCols = "id, email, nome, telefone, perfil, nivel, ativo, permissoes";
    const selectColsSemNivel = "id, email, nome, telefone, perfil, ativo";

    let { data, error } = await client
      .from('usuarios')
      .select(selectCols)
      .eq('id', authUser.id)
      .maybeSingle();

    const msg = `${error?.message || ''} ${error?.details || ''} ${error?.hint || ''}`;
    const missingNivel =
      error &&
      (error.code === '42703' ||
        error.code === 'PGRST204' ||
        /column .*nivel/i.test(msg) ||
        /'nivel'/i.test(msg));

    if (missingNivel) {
      const retry = await client
        .from('usuarios')
        .select(selectColsSemNivel)
        .eq('id', authUser.id)
        .maybeSingle();
      data = retry.data;
      error = retry.error;
    }

    if (generation !== authGeneration.current) return null;

    if (error) {
      console.error("[auth] erro ao carregar perfil:", error);
      return null;
    }

    if (!data) {
      console.warn("[auth] perfil ainda ausente após ensure_meu_perfil");
      return null;
    }

    if (data.ativo !== true) {
      setProfile(null);
      setUser(null);
                                                                             
      window.setTimeout(() => {
        if (generation === authGeneration.current) void client.auth.signOut({ scope: 'local' }).catch(() => {});
      }, 0);
      return null;
    }
    const normalized = normalizeProfile(data, authUser.email);
    setProfile(normalized);
    return normalized;
  }, []);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;
    const admit = async (sessionUser, generation) => {
      if (!mounted || generation !== authGeneration.current) return;
      if (!sessionUser) { setUser(null); setProfile(null); return; }
      const { error } = await supabase.rpc('app_session_start');
      if (!mounted || generation !== authGeneration.current) return;
      if (error) {
        setUser(null); setProfile(null);
        await supabase.auth.signOut({ scope: 'local' });
        return;
      }
      if (!mounted) return;
      setUser(sessionUser);
      await loadProfile(sessionUser, generation);
    };

    const initialGeneration = authGeneration.current;
    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (!mounted || initialGeneration !== authGeneration.current) return;
        const sessionUser = data?.session?.user ?? null;
        if (sessionUser) {
          await admit(sessionUser, initialGeneration);
        }
      } catch (err) {
        console.warn("[auth] falha ao recuperar sessão:", err);
      } finally {
        if (mounted && initialGeneration === authGeneration.current) setLoading(false);
      }
    })();

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const generation = ++authGeneration.current;
      if (authIdentity.current !== session?.user?.id) {
        authIdentity.current = session?.user?.id ?? null;
        setUser(null); setProfile(null); setLoading(true);
      }
      window.setTimeout(() => {
        if (mounted && generation === authGeneration.current) void admit(session?.user ?? null, generation).catch(() => {
          if (generation === authGeneration.current) { setUser(null); setProfile(null); }
        }).finally(() => { if (mounted && generation === authGeneration.current) setLoading(false); });
      }, 0);
    });

    return () => {
      mounted = false;
      ++authGeneration.current;
      sub?.subscription?.unsubscribe?.();
    };
  }, [loadProfile]);

  const sendOtp = useCallback(async (email) => {
    if (!supabase) {
      return { data: null, error: { message: "Supabase não configurado. Verifique a URL do projeto e a anon key no arquivo .env." } };
    }

    let otpResult;
    try {
      otpResult = await supabase.auth.signInWithOtp({
        email: sanitizeEmail(email),
        options: { shouldCreateUser: true },
      });
    } catch (e) {
      return { data: null, error: { message: "Não foi possível conectar ao Supabase (env/url inválida ou rede)." } };
    }

    let linkResult;
    try {
      linkResult = await supabase.auth.signInWithOtp({
        email: sanitizeEmail(email),
        options: { shouldCreateUser: true, emailRedirectTo: window.location.origin },
      });
    } catch (e) {
      return { data: null, error: { message: "Não foi possível conectar ao Supabase (env/url inválida ou rede)." } };
    }

    const otpErr = otpResult?.error?.message;
    const linkErr = linkResult?.error?.message;
    if (otpErr || linkErr) {
      const parts = [];
      if (otpErr) parts.push(`OTP: ${otpErr}`);
      if (linkErr) parts.push(`Link: ${linkErr}`);
      const message = parts.join(" | ");
      return { data: null, error: { message } };
    }

    return { data: { otp: otpResult.data, link: linkResult.data }, error: null };
  }, []);

  const verifyOtp = useCallback(async (email, token) => {
    if (!supabase) {
      return { data: null, error: { message: "Supabase não configurado. Verifique a URL do projeto e a anon key no arquivo .env." } };
    }
    const result = await supabase.auth.verifyOtp({
      email: sanitizeEmail(email),
      token,
      type: 'email',
    });

    if (result?.error?.message?.toLowerCase().includes("failed to fetch")) {
      return {
        data: null,
        error: {
          message: "Não foi possível conectar ao Supabase. A URL do projeto no .env pode estar incorreta ou o domínio não está acessível.",
        },
      };
    }

    return result;
  }, []);

  const signIn = useCallback(async (email, password) => {
    if (!supabase) {
      return { data: null, error: { message: "Supabase não configurado. Verifique a URL do projeto e a anon key no arquivo .env." } };
    }

    const result = await supabase.auth.signInWithPassword({
      email: sanitizeEmail(email),
      password,
    });

    if (result?.error?.message?.toLowerCase().includes("failed to fetch")) {
      return {
        data: null,
        error: {
          message: "Não foi possível conectar ao Supabase. A URL do projeto no .env pode estar incorreta ou o domínio não está acessível.",
        },
      };
    }

    return result;
  }, []);

  const signUp = useCallback(async (email, password) => {
    if (!supabase) {
      return { data: null, error: { message: "Supabase não configurado. Verifique a URL do projeto e a anon key no arquivo .env." } };
    }

    const result = await supabase.auth.signUp({
      email: sanitizeEmail(email),
      password,
      options: {
        emailRedirectTo: window.location.origin,
      },
    });

    if (result?.error?.message?.toLowerCase().includes("failed to fetch")) {
      return {
        data: null,
        error: {
          message: "Não foi possível conectar ao Supabase. A URL do projeto no .env pode estar incorreta ou o domínio não está acessível.",
        },
      };
    }

    return result;
  }, []);

  const signOut = useCallback(async () => {
    const generation = ++authGeneration.current;
    try { if (user?.id) window.localStorage.removeItem(`frota:last-activity:${user.id}`); } catch {}
    setUser(null);
    setProfile(null);
    if (!supabase) return;
    try {
      try { await supabase.rpc('app_session_end'); } catch {}
      if (generation !== authGeneration.current) return;
      await supabase.auth.signOut({ scope: 'local' });
    } finally {
                                                                      
      if (generation === authGeneration.current) {
        try { window.localStorage.removeItem(SESSION_STORAGE_KEY); } catch {}
      }
    }
  }, [user?.id]);

  const [idleWarning, setIdleWarning] = useState(null);
  const idleRenewRef = useRef(null);
  useEffect(() => {
    setIdleWarning(null);
    if (!user?.id) return;
    const simulationUrl = new URL(window.location.href);
    const simulateWarning = import.meta.env.DEV && simulationUrl.searchParams.get('simular-aviso') === '1';
    if (simulateWarning) {
      simulationUrl.searchParams.delete('simular-aviso');
      window.history.replaceState(window.history.state, '', simulationUrl.href);
    }
    const controller = installIdleSession({
      userId: user.id,
      simulateWarning,
      onWarning: setIdleWarning,
      onExpire: () => { void signOut().catch(() => {}); },
      onActivity: () => {
        const generation = authGeneration.current;
        void supabase.rpc('app_session_touch').then(({error}) => {
          if (error && generation === authGeneration.current) void signOut().catch(() => {});
        }).catch(() => {
          if (generation === authGeneration.current) void signOut().catch(() => {});
        });
      },
    });
    idleRenewRef.current = controller.continueSession;
    return () => { idleRenewRef.current = null; controller.cleanup(); };
  }, [user?.id, signOut]);

  const updateProfile = useCallback(async (patch) => {
    if (!user) return { error: { message: "Não autenticado." } };
    const generation = authGeneration.current;
    const { data, error } = await requireSupabase()
      .from('usuarios')
      .update(patch)
      .eq('id', user.id)
      .select()
      .single();
    if (!error && data && generation === authGeneration.current) setProfile(data);
    return { data, error };
  }, [user]);

  const syncProfile = useCallback(async () => {
    if (!user) return null;
    return await loadProfile(user);
  }, [user, loadProfile]);

  const value = {
    user,
    profile,
    perfil: profile?.perfil ?? null,
    loading,
    sendOtp,
    verifyOtp,
    signIn,
    signUp,
    signOut,
    updateProfile,
    syncProfile,
    pendingEmail: user?.email ?? null,
  };

  return <AuthContext.Provider value={value}>
    {children}
    {user && idleWarning && <IdleSessionWarning onContinue={event => idleRenewRef.current?.(event.nativeEvent || event)} />}
  </AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth() precisa estar dentro de <AuthProvider>.");
  }
  return ctx;
}

export const AUTH_STORAGE_KEY = SESSION_KEY;
