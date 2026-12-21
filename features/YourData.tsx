// /your-data: what Fashion Fusion keeps in this browser, a JSON download of it, and a button that deletes all of it.
import React, { useState } from 'react';
import { useProfile } from '../contexts/ProfileContext';
import { useLive } from '../contexts/useLive';
import { useToast } from '../components/Toast';
import { Button, Card, ConfirmDialog, PageHeader } from '../components/ui';
import { DownloadIcon, TrashIcon } from '../components/Icons';
import { db, deleteEverything, exportUserData, guestChat } from '../services/dbService';
import { answeredCount } from '../services/personalise';

export const YourData: React.FC = () => {
  const { uid, preferences } = useProfile();
  const toast = useToast();
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const counts = useLive(() => Promise.all([db.wardrobe, db.saved, db.wishlist, db.recent, db.feedback, db.corrections]
    .map(t => t.where('uid').equals(uid).count())), [uid]);
  const { done, total } = answeredCount(preferences);
  const rows: [string, React.ReactNode][] = [
    ['Setup answers', `${done} of ${total}`], ['Wardrobe pieces', counts?.[0]], ['Saved looks', counts?.[1]], ['Wishlist pieces', counts?.[2]],
    ['Recently viewed looks', counts?.[3]], ['Likes and hidden looks', counts?.[4]], ['Photo corrections', counts?.[5]], ['Chat messages', guestChat().length],
  ];

  const download = async () => {
    try {
      const data = await exportUserData(uid);
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const a = Object.assign(document.createElement('a'), { href: url, download: `fashion-fusion-data-${data.exportedAt.slice(0, 10)}.json` });
      a.click();
      URL.revokeObjectURL(url);
      toast('Your data is downloading');
    } catch (e) { console.error(e); toast("Couldn't prepare your data. Try again.", 'error'); }
  };
  const remove = async () => {
    setBusy(true);
    try {
      await deleteEverything();
      window.location.assign('/'); // a fresh start: the app opens again with an empty guest space
    } catch (e) { console.error(e); toast("Couldn't delete everything. Close other Fashion Fusion tabs and try again.", 'error'); setBusy(false); setAsk(false); }
  };

  return (
    <div className="max-w-3xl">
      <PageHeader title="Your data" intro="Fashion Fusion has no accounts and no server. What you add is stored in this browser and never leaves it." />
      <div className="space-y-6">
        <Card className="p-5 sm:p-6">
          <h2 className="display text-2xl">Where it is stored</h2>
          <ul className="mt-4 space-y-2 text-sm text-ink-2 list-disc pl-5">
            <li><span className="text-ink font-medium">IndexedDB</span> (database <code className="font-mono">fashion-fusion</code>): your setup answers, Style DNA, wardrobe pieces and their photos, wishlist, saved and recently viewed looks, likes and hidden looks, and your fixes to wardrobe photos.</li>
            <li><span className="text-ink font-medium">Local storage</span>: your FusionBot chat and the light or dark theme.</li>
            <li><span className="text-ink font-medium">The offline copy</span> (Cache Storage): the app's own files, catalogue photos and models, never your data. Profile &gt; Offline removes it.</li>
          </ul>
          <p className="text-xs text-ink-3 mt-4">Another browser or device doesn't see any of it. Clearing this site's data in your browser settings deletes it too.</p>
        </Card>

        <Card className="p-5 sm:p-6">
          <h2 className="display text-2xl">What is stored now</h2>
          <dl className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
            {rows.map(([label, n]) => (
              <div key={label} className="rounded-ctl bg-sunk p-3"><dt className="text-ink-3 text-xs">{label}</dt><dd className="num font-semibold text-lg">{n ?? '…'}</dd></div>
            ))}
          </dl>
        </Card>

        <Card className="p-5 sm:p-6">
          <h2 className="display text-2xl">Download or delete</h2>
          <p className="text-sm text-ink-2 mt-1">The download is a JSON file with your profile and answers, wardrobe details, wishlist, saved and recently viewed looks, likes, photo corrections and chat. Photos are left out.</p>
          <div className="mt-5 flex flex-col sm:flex-row gap-3">
            <Button variant="secondary" onClick={download}><DownloadIcon className="w-4 h-4" />Download my data (JSON)</Button>
            <Button variant="danger" onClick={() => setAsk(true)}><TrashIcon className="w-4 h-4" />Delete everything</Button>
          </div>
        </Card>
      </div>

      {ask && (
        <ConfirmDialog title="Delete everything?" confirmLabel="Delete everything" danger busy={busy} onClose={() => setAsk(false)} onConfirm={remove}>
          <p>This removes your answers, Style DNA, wardrobe pieces and photos, wishlist, saved and recently viewed looks, likes, photo corrections, chat and theme from this browser.</p>
          <p>It can't be undone. Download your data first if you want a copy.</p>
        </ConfirmDialog>
      )}
    </div>
  );
};
