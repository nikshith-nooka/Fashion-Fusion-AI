import React from 'react';
import { useProfile } from '../contexts/ProfileContext';
import { useOpenLook } from '../contexts/FeatureStateContext';
import { useLive } from '../contexts/useLive';
import { listSaved, unsaveLook } from '../services/dbService';
import { LookThumb } from '../components/OutfitCard';
import { useToast } from '../components/Toast';
import { Button, EmptyState, PageHeader, Skeleton } from '../components/ui';
import { BookmarkIcon, TrashIcon } from '../components/Icons';
import type { View } from '../App';

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** Every look you saved, newest first. Open one in the Stylist or remove it. */
export const Saved: React.FC<{ setView: (view: View) => void }> = ({ setView }) => {
  const { uid } = useProfile();
  const showLook = useOpenLook();
  const toast = useToast();
  const saved = useLive(() => listSaved(uid), [uid]);

  return (
    <div>
      <PageHeader title="Saved looks" intro="Looks you kept for later. Open one to see the pieces again." />
      {!saved ? (
        <div className="grid gap-5 grid-cols-2 lg:grid-cols-3" aria-hidden="true">{[0, 1, 2].map(i => <Skeleton key={i} className="aspect-[4/3]" />)}</div>
      ) : saved.length ? (
        <ul className="grid gap-5 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
          {saved.map(s => (
            <li key={s.id}>
              <LookThumb look={s.look} onOpen={() => showLook(s.look)} className="h-full">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-ink-3">Saved {day(s.at)} · {s.look.items.length} pieces</p>
                  <Button variant="ghost" size="sm" aria-label={`Remove ${s.look.name} from saved`}
                    onClick={async () => { await unsaveLook(uid, s.key); toast('Removed from saved'); }}>
                    <TrashIcon className="w-4 h-4" />Remove
                  </Button>
                </div>
              </LookThumb>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={<BookmarkIcon className="w-6 h-6" />} title="No saved looks yet"
          action={<Button onClick={() => setView('stylist')}>Style a look</Button>}>
          Tap Save on any look, on Home or in the Stylist, and it will wait for you here.
        </EmptyState>
      )}
    </div>
  );
};
