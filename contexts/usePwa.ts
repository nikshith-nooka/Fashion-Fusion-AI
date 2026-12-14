// Connection state and the browser's install prompt, for the offline indicator (AppStatus) and Profile > Offline.
import { useSyncExternalStore } from 'react';

const onConnection = (cb: () => void) => {
  addEventListener('online', cb);
  addEventListener('offline', cb);
  return () => { removeEventListener('online', cb); removeEventListener('offline', cb); };
};
export const useOnline = () => useSyncExternalStore(onConnection, () => navigator.onLine);

// Chrome and Edge fire beforeinstallprompt once, early. Keep it so the app can offer "Install app" when you ask, not as a pop-up.
interface InstallPrompt extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
let deferred: InstallPrompt | null = null;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach(l => l());
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e as InstallPrompt; changed(); });
addEventListener('appinstalled', () => { deferred = null; changed(); });

export function useInstall() {
  const canInstall = useSyncExternalStore(cb => { listeners.add(cb); return () => { listeners.delete(cb); }; }, () => deferred !== null);
  const install = async () => {
    if (!deferred) return false;
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    deferred = null;
    changed();
    return outcome === 'accepted';
  };
  const installed = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return { canInstall, install, installed, ios };
}
