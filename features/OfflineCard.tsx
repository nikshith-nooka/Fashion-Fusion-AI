// Profile > Offline: download the catalogue photos and both on-device models, see the storage used, remove the copies,
// install the app, and how many changes are waiting to sync (server accounts) or stay on this device (guest and device accounts).
import React, { useCallback, useEffect, useState } from 'react';
import { useProfile } from '../contexts/ProfileContext';
import { useInstall, useOnline } from '../contexts/usePwa';
import { useLive } from '../contexts/useLive';
import { useToast } from '../components/Toast';
import { Button, Card } from '../components/ui';
import { CheckIcon, DownloadIcon, TrashIcon } from '../components/Icons';
import { accountKind, db } from '../services/dbService';
import { CATALOG } from '../services/outfits';
import { MODEL_CACHE, PHOTO_CACHE, countCached, fillCache, formatBytes, modelUrls, photoUrls, removeOfflineCopies, requestPersist,
  storageInfo, type StorageInfo } from '../services/offline';

const PHOTOS = photoUrls(CATALOG.map(i => i.image));
const supported = typeof caches !== 'undefined' && 'serviceWorker' in navigator;

interface Status { photos: number; models: number; modelTotal: number; storage: StorageInfo }

export const OfflineCard: React.FC = () => {
  const { uid } = useProfile();
  const online = useOnline();
  const toast = useToast();
  const { canInstall, install, installed, ios } = useInstall();
  const [status, setStatus] = useState<Status | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const pending = useLive(() => db.outbox.where('uid').equals(uid).count(), [uid]) ?? 0;

  const refresh = useCallback(async () => {
    if (!supported) return;
    const models = await modelUrls();
    const [photos, modelsHave, storage] = await Promise.all([countCached(PHOTO_CACHE, PHOTOS), countCached(MODEL_CACHE, models), storageInfo()]);
    setStatus({ photos, models: modelsHave, modelTotal: models.length, storage });
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  const ready = !!status && status.photos === PHOTOS.length && status.models === status.modelTotal;

  const download = async () => {
    const models = await modelUrls();
    const total = models.length + PHOTOS.length;
    setProgress({ done: 0, total });
    try {
      await requestPersist(); // the answer is shown below, as the browser gives it
      const m = await fillCache(MODEL_CACHE, models, d => setProgress({ done: d, total }));
      const p = await fillCache(PHOTO_CACHE, PHOTOS, d => setProgress({ done: models.length + d, total }));
      const failed = m.failed + p.failed;
      toast(failed ? `${failed} files didn't download. Try again to fetch the rest.` : 'Everything is ready to use offline', failed ? 'error' : 'ok');
    } catch (e) {
      console.error(e);
      toast("Couldn't save the files. Your browser may be out of space.", 'error');
    } finally {
      setProgress(null);
      refresh();
    }
  };

  const remove = async () => {
    await removeOfflineCopies();
    toast('Offline copies removed');
    refresh();
  };

  const s = status?.storage;
  const persistText = s?.persisted == null ? "Your browser doesn't say whether it keeps this data when space runs low."
    : s.persisted ? 'Your browser has agreed to keep this data when space runs low.'
    : 'Your browser may clear this data if your device runs low on space. Installing the app makes that less likely.';

  return (
    <Card className="p-5 sm:p-6" aria-labelledby="offline-h">
      <h2 id="offline-h" className="text-lg font-semibold">Offline</h2>
      <p className="text-sm text-ink-2 mt-1">
        Once loaded, the app opens without a connection. Download the catalogue photos and the two on-device models to use every feature
        offline, including reading photos of your clothes.
      </p>

      {!supported ? (
        <p className="text-sm text-ink-3 mt-4">This browser, or this address, can't keep offline copies.</p>
      ) : (
        <>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between gap-3"><dt className="text-ink-3">Catalogue photos</dt>
              <dd className="num font-medium">{status ? `${status.photos.toLocaleString()} of ${PHOTOS.length.toLocaleString()}` : '…'}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-ink-3">Text and photo models</dt>
              <dd className="num font-medium">{status ? (status.models === status.modelTotal ? 'Ready' : `${status.models} of ${status.modelTotal} files`) : '…'}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-ink-3">Storage used</dt>
              <dd className="num font-medium">{s?.usage != null ? formatBytes(s.usage) : '…'}</dd></div>
          </dl>

          {progress ? (
            <div className="mt-5">
              <div className="h-2 rounded-full bg-sunk overflow-hidden" role="progressbar" aria-label="Downloading for offline use"
                aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.done}>
                <div className="h-full bg-accent transition-[width]" style={{ width: `${progress.total ? (100 * progress.done) / progress.total : 0}%` }} />
              </div>
              <p className="num text-xs text-ink-3 mt-2">{progress.done.toLocaleString()} of {progress.total.toLocaleString()} files</p>
            </div>
          ) : ready ? (
            <p className="mt-5 flex items-center gap-2 text-sm font-semibold text-ok"><CheckIcon className="w-4 h-4" />Available offline</p>
          ) : (
            <Button className="w-full mt-5" onClick={download} disabled={!online || !status}>
              <DownloadIcon className="w-4 h-4" />Make available offline
            </Button>
          )}
          {!online && !ready && !progress && <p className="text-xs text-ink-3 mt-2">Connect to the internet to download (about 90 MB).</p>}
          {status && (status.photos > 0 || status.models > 0) && !progress && (
            <Button variant="secondary" className="w-full mt-3" onClick={remove}><TrashIcon className="w-4 h-4" />Remove offline data</Button>
          )}
          <p className="text-xs text-ink-3 mt-4">{persistText} That goes for everything the app keeps here, your account and wardrobe included.</p>
        </>
      )}

      <div className="border-t border-line mt-5 pt-5 space-y-3 text-sm">
        {installed ? <p className="text-ink-2">Installed as an app on this device.</p>
          : canInstall ? <Button variant="secondary" className="w-full" onClick={install}>Install app</Button>
          : ios ? <p className="text-ink-2">To install on iPhone or iPad, tap Share, then Add to Home Screen.</p>
          : null}
        <p className="text-ink-2">
          {accountKind(uid) === 'server'
            ? (pending ? `${pending.toLocaleString()} ${pending === 1 ? 'change' : 'changes'} saved on this device, waiting to sync.` : 'Everything on this device is synced.')
            : `${pending ? `${pending.toLocaleString()} ${pending === 1 ? 'change' : 'changes'} saved on this device.` : 'Saved on this device.'} This account isn't on the server, so nothing is sent anywhere.`}
        </p>
        <p className="text-xs text-ink-3">"Search on Myntra" links open the web, so they need a connection. Everything else works offline.</p>
      </div>
    </Card>
  );
};
