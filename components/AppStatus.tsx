// The offline indicator and the "new version" prompt, in the atelier style: square ink tag under the top bar on phones, clear of the chat box and tab bar. A new version never reloads the page by itself: it waits for Refresh.
import React from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { useOnline } from '../contexts/usePwa';
import { useToast } from './Toast';
import { Button } from './ui';

export const AppStatus: React.FC = () => {
  const online = useOnline();
  const toast = useToast();
  const { needRefresh: [needRefresh, setNeedRefresh], updateServiceWorker } = useRegisterSW({
    onOfflineReady: () => toast('Fashion Fusion now opens without a connection'),
    onRegisteredSW: (_url, r) => { if (r) setInterval(() => r.update().catch(() => {}), 60 * 60 * 1000); }, // check for a new version hourly
    onRegisterError: e => console.error(e),
  });
  return (
    <>
      {!online && (
        <p role="status" className="fixed z-[55] right-4 top-[calc(4.75rem+env(safe-area-inset-top))] lg:top-auto lg:bottom-6 lg:right-6 flex items-center gap-2 h-8 px-3.5 rounded-ctl bg-ink text-bg text-xs tracking-[0.04em] shadow-lift">
          <span className="w-1.5 h-1.5 rounded-full bg-selvedge" aria-hidden="true" />Offline<span className="sr-only">. Everything on this device still works.</span>
        </p>
      )}
      {needRefresh && (
        <div role="alert" className="fixed z-[60] inset-x-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] lg:bottom-6 lg:left-auto lg:right-6 md:left-auto md:w-96 flex items-center gap-3 rounded-card bg-surface border border-line shadow-pop p-4">
          <p className="flex-1 display text-lg">A new version is ready.</p>
          <Button size="sm" variant="ghost" onClick={() => setNeedRefresh(false)}>Later</Button>
          <Button size="sm" onClick={() => updateServiceWorker(true)}>Refresh</Button>
        </div>
      )}
    </>
  );
};
