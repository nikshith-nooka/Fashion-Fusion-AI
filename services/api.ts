// The Fashion Fusion API (server/), when there is one. Same origin by default (/api, proxied by Vite in development);
// VITE_API_URL points somewhere else. Cookie sessions plus a CSRF token on every write. Every call has a timeout, and the
// app treats "no answer" as "this device only": nothing here is needed to use the app.

const BASE = `${(import.meta.env?.VITE_API_URL ?? '').replace(/\/+$/, '')}/api`;

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) {
    super(message);
  }
}

let csrf: string | null = null;
async function csrfToken(): Promise<string> {
  if (!csrf) csrf = (await call<{ csrfToken: string }>('GET', '/auth/csrf')).csrfToken;
  return csrf;
}

async function call<T>(method: string, path: string, body?: unknown, timeout = 10_000): Promise<T> {
  const headers: Record<string, string> = {};
  if (method !== 'GET') headers['x-csrf-token'] = await csrfToken();
  let payload: BodyInit | undefined;
  if (body instanceof FormData) payload = body;
  else if (body !== undefined) { payload = JSON.stringify(body); headers['content-type'] = 'application/json'; }
  let res: Response;
  try {
    res = await fetch(BASE + path, { method, credentials: 'include', headers, body: payload, signal: AbortSignal.timeout(timeout) });
  } catch {
    throw new ApiError(0, 'network', "Can't reach the server.");
  }
  const json = await res.json().catch(() => null) as { ok?: boolean; data?: T; error?: { code: string; message: string; details?: unknown } } | null;
  if (res.ok && json?.ok) return json.data as T;
  if (json?.error?.code === 'csrf') csrf = null;
  throw new ApiError(res.status, json?.error?.code ?? 'network', json?.error?.message ?? "Can't reach the server.", json?.error?.details);
}

/** Calls the API; a stale CSRF token is fetched again once. */
export async function api<T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown, timeout?: number): Promise<T> {
  try {
    return await call<T>(method, path, body, timeout);
  } catch (e) {
    if (e instanceof ApiError && e.code === 'csrf') return call<T>(method, path, body, timeout);
    throw e;
  }
}

/** Fetches a binary resource (a wardrobe photo) with the session cookie. */
export async function apiBlob(path: string): Promise<Blob> {
  const res = await fetch(BASE.replace(/\/api$/, '') + path, { credentials: 'include', signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new ApiError(res.status, 'http', `HTTP ${res.status}`);
  return res.blob();
}

let reachable: { at: number; ok: boolean } | null = null;
/** True when the API answers and its database and Redis are up. Remembered for 30 seconds. */
export async function serverReachable(fresh = false): Promise<boolean> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return false;
  if (!fresh && reachable && Date.now() - reachable.at < 30_000) return reachable.ok;
  let ok = false;
  try { ok = !!(await call<{ status: string }>('GET', '/health', undefined, 2500)); } catch { ok = false; }
  reachable = { at: Date.now(), ok };
  return ok;
}

export interface ServerUser { id: string; email: string; username: string; emailVerified: boolean }

export const server = {
  signup: (email: string, username: string, password: string) => api<{ user: ServerUser }>('POST', '/auth/signup', { email, username, password }),
  login: (email: string, password: string) => api<{ user: ServerUser }>('POST', '/auth/login', { email, password }),
  me: () => api<{ user: ServerUser; sessions: number }>('GET', '/auth/me'),
  logout: () => api<object>('POST', '/auth/logout'),
  logoutAll: () => api<{ revoked: number }>('POST', '/auth/logout-all'),
  forgot: (email: string) => api<{ emailConfigured: boolean }>('POST', '/auth/password/forgot', { email }),
  reset: (token: string, password: string) => api<object>('POST', '/auth/password/reset', { token, password }),
  verifyEmail: (token: string) => api<object>('POST', '/auth/email/verify', { token }),
  deleteAccount: (password: string) => api<object>('DELETE', '/account', { password }),
  aiStatus: () => api<{ available: boolean; model: string | null }>('GET', '/ai/status', undefined, 3000),
};
