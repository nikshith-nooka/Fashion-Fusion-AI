// Optional cloud AI through the API (Gemini, server side). Only for a signed-in server account, only when the server says it is
// configured, and only to rephrase what the on-device engine already found. Any failure returns null and the caller answers on
// the device, so FusionBot never depends on it.
import { useEffect, useState } from 'react';
import { api, server } from './api';

let signedIn = false;
let known: { ok: boolean; at: number } | null = null;

/** Called by serverSync when a server account signs in or out. */
export function setCloudAccount(on: boolean): void {
  signedIn = on;
  known = null;
}

export async function cloudAvailable(): Promise<boolean> {
  if (!signedIn || !navigator.onLine) return false;
  if (known && Date.now() - known.at < 60_000) return known.ok;
  let ok = false;
  try { ok = (await server.aiStatus()).available; } catch { ok = false; }
  known = { ok, at: Date.now() };
  return ok;
}

const failed = () => { known = { ok: false, at: Date.now() }; return null; }; // stop asking for a minute after a failure

interface LookRef { name: string; items: { name: string; description?: string }[] }

/** A reply grounded in the engine's answer and notes, or null. */
export async function cloudChat(message: string, local: { answer: string; notes: string[]; look?: LookRef }, profile?: { username: string; styleDNA?: string }): Promise<string | null> {
  if (!(await cloudAvailable())) return null;
  try { return (await api<{ reply: string }>('POST', '/ai/chat', { message, local, profile }, 12_000)).reply; } catch { return failed(); }
}

/** A short description of a look the engine built, or null. */
export async function cloudDescribe(look: LookRef, occasion?: string): Promise<string | null> {
  if (!(await cloudAvailable())) return null;
  try { return (await api<{ description: string }>('POST', '/ai/describe', { look, ...(occasion ? { occasion: occasion.slice(0, 200) } : {}) }, 12_000)).description; }
  catch { return failed(); }
}

/** For the FusionBot header: null while checking. Checked again whenever `tick` changes (after each answer). */
export function useCloudAI(tick?: unknown): boolean | null {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => { let live = true; cloudAvailable().then(v => { if (live) setOk(v); }); return () => { live = false; }; }, [tick]);
  return ok;
}
