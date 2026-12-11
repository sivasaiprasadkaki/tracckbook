/// <reference types="vite/client" />
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://chbbaswtawmbmyquoiac.supabase.co';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNoYmJhc3d0YXdtYm15cXVvaWFjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzUxMjE5MTcsImV4cCI6MjA5MDY5NzkxN30.4qNJG7rjpEJ9vfyiGy_mteUI9_X1I6dNekEuXV26Xic';

const isConfigured = (url: string | undefined, key: string | undefined) => {
  if (!url || !key) return false;
  if (url === 'your_supabase_url' || key === 'your_supabase_anon_key') return false;
  return true;
};

const isInvalidRefreshTokenMessage = (msg: string | undefined | null): boolean => {
  if (!msg) return false;
  const lower = String(msg).toLowerCase();
  return (
    lower.includes('invalid refresh token') ||
    lower.includes('refresh token not found') ||
    lower.includes('refresh_token_not_found') ||
    lower.includes('invalid_grant') ||
    lower.includes('refresh token')
  );
};

export const clearSupabaseAuthStorage = () => {
  if (typeof window === 'undefined') return;
  const cleanStorage = (store: Storage | undefined) => {
    if (!store) return;
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < store.length; i++) {
        const key = store.key(i);
        if (key && (key.startsWith('sb-') || key.endsWith('-auth-token') || key.includes('supabase.auth.token'))) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((k) => {
        store.removeItem(k);
      });
    } catch (_) {}
  };
  cleanStorage(window.localStorage);
  cleanStorage(window.sessionStorage);
};

const dynamicStorage = {
  getItem: (key: string): string | null => {
    if (typeof window === 'undefined') return null;
    try {
      const rememberMe = localStorage.getItem('supabase_remember_me') !== 'false';
      const val = rememberMe
        ? (localStorage.getItem(key) ?? sessionStorage.getItem(key))
        : (sessionStorage.getItem(key) ?? localStorage.getItem(key));
      if (!val) return null;

      // Validate auth token payload so corrupt or refresh-token-less entries are purged before GoTrue tries to refresh them
      if (key.startsWith('sb-') || key.endsWith('-auth-token')) {
        try {
          const parsed = JSON.parse(val);
          if (parsed && typeof parsed === 'object' && !parsed.refresh_token && !parsed.currentSession?.refresh_token) {
            localStorage.removeItem(key);
            sessionStorage.removeItem(key);
            return null;
          }
        } catch {
          localStorage.removeItem(key);
          sessionStorage.removeItem(key);
          return null;
        }
      }
      return val;
    } catch {
      return null;
    }
  },
  setItem: (key: string, value: string): void => {
    if (typeof window === 'undefined') return;
    try {
      const rememberMe = localStorage.getItem('supabase_remember_me') !== 'false';
      if (rememberMe) {
        localStorage.setItem(key, value);
      } else {
        sessionStorage.setItem(key, value);
      }
    } catch (_) {}
  },
  removeItem: (key: string): void => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    } catch (_) {}
  }
};

// Suppress unhandled promise rejections caused by stale Supabase refresh tokens in the browser
if (typeof window !== 'undefined') {
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event?.reason;
    const msg = reason?.message || reason?.error_description || (typeof reason === 'string' ? reason : '');
    if (isInvalidRefreshTokenMessage(msg)) {
      event.preventDefault();
      clearSupabaseAuthStorage();
    }
  });
}

const createWrappedSupabaseClient = () => {
  if (!isConfigured(supabaseUrl, supabaseAnonKey)) return null;

  // Custom fetch wrapper that retries transient network errors and intercepts 400/401 refresh_token errors
  const safeSupabaseFetch: typeof fetch = async (input, init) => {
    const urlStr = typeof input === 'string' ? input : (input instanceof URL ? input.toString() : (input as Request)?.url || '');
    const method = (init?.method || (typeof input !== 'string' && !(input instanceof URL) ? (input as Request)?.method : 'GET') || 'GET').toUpperCase();
    const isIdempotent = method === 'GET' || method === 'HEAD' || method === 'OPTIONS';
    const maxAttempts = isIdempotent ? 3 : 2;

    let res: Response | null = null;
    let lastErr: any = null;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        res = await fetch(input, init);
        lastErr = null;
        break;
      } catch (err: any) {
        lastErr = err;
        const isAborted = Boolean(init?.signal?.aborted || err?.name === 'AbortError');
        const msg = String(err?.message || '');
        const isTransientNetwork =
          !isAborted &&
          (msg.includes('Failed to fetch') ||
            msg.includes('NetworkError') ||
            msg.includes('Load failed') ||
            err?.name === 'TypeError');

        if (!isTransientNetwork || attempt >= maxAttempts) {
          throw err;
        }
        await new Promise((r) => setTimeout(r, attempt === 1 ? 350 : 900));
      }
    }

    if (!res) {
      throw lastErr || new TypeError('Failed to fetch');
    }

    try {
      if (urlStr.includes('/auth/v1/token') && (res.status === 400 || res.status === 401)) {
        const cloned = res.clone();
        const body = await cloned.json().catch(() => null);
        const errText = body?.message || body?.msg || body?.error_description || body?.error_code || '';
        if (isInvalidRefreshTokenMessage(errText)) {
          clearSupabaseAuthStorage();
        }
      }
    } catch (_) {}
    return res;
  };

  const client = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      storage: typeof window !== 'undefined' ? dynamicStorage : undefined,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    },
    global: {
      fetch: safeSupabaseFetch
    }
  });

  // Wrap internal GoTrueClient _callRefreshToken & _recoverAndRefresh so stale tokens never throw unhandled AuthApiError
  const authAny = client.auth as any;
  if (typeof authAny._callRefreshToken === 'function') {
    const origCallRefresh = authAny._callRefreshToken.bind(authAny);
    authAny._callRefreshToken = async (...args: any[]) => {
      try {
        const result = await origCallRefresh(...args);
        if (result?.error && isInvalidRefreshTokenMessage(result.error.message)) {
          clearSupabaseAuthStorage();
          return { data: { session: null }, error: null };
        }
        return result;
      } catch (err: any) {
        if (isInvalidRefreshTokenMessage(err?.message)) {
          clearSupabaseAuthStorage();
          return { data: { session: null }, error: null };
        }
        throw err;
      }
    };
  }

  // Wrap getSession to handle refresh token invalidation and prevent null-destructure crashes
  const originalGetSession = client.auth.getSession.bind(client.auth);
  client.auth.getSession = async () => {
    try {
      const res = await originalGetSession();
      if (res?.error) {
        const errMsg = res.error.message || '';
        if (isInvalidRefreshTokenMessage(errMsg)) {
          clearSupabaseAuthStorage();
          return { data: { session: null }, error: null } as any;
        }
      }
      return res;
    } catch (err: any) {
      const errMsg = err?.message || '';
      if (isInvalidRefreshTokenMessage(errMsg)) {
        clearSupabaseAuthStorage();
        return { data: { session: null }, error: null } as any;
      }
      return { data: { session: null }, error: err };
    }
  };

  // Wrap getUser for the same refresh token safety
  const originalGetUser = client.auth.getUser.bind(client.auth);
  client.auth.getUser = async (jwt?: string) => {
    try {
      const res = await originalGetUser(jwt);
      if (res?.error && isInvalidRefreshTokenMessage(res.error.message)) {
        clearSupabaseAuthStorage();
        return { data: { user: null }, error: null } as any;
      }
      return res;
    } catch (err: any) {
      if (isInvalidRefreshTokenMessage(err?.message)) {
        clearSupabaseAuthStorage();
        return { data: { user: null }, error: null } as any;
      }
      return { data: { user: null }, error: err } as any;
    }
  };

  return client;
};

export const supabase = createWrappedSupabaseClient();

if (!supabase) {
  console.warn('Supabase configuration missing or using placeholders:', {
    url: supabaseUrl ? (supabaseUrl === 'your_supabase_url' ? 'Placeholder' : 'Present') : 'Missing',
    key: supabaseAnonKey ? (supabaseAnonKey === 'your_supabase_anon_key' ? 'Placeholder' : 'Present') : 'Missing'
  });
}
