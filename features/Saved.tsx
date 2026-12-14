import React, { useState } from 'react';
import { useProfile } from '../contexts/ProfileContext';
import { useOpenLook } from '../contexts/FeatureStateContext';
import { useLive } from '../contexts/useLive';
import { listSaved, unsaveLook } from '../services/dbService';
import { LookThumb, allOwned } from '../components/OutfitCard';
import { useToast } from '../components/Toast';
import { Button, Chip, EmptyState, PageHeader, Skeleton } from '../components/ui';
import { BookmarkIcon, TrashIcon } from '../components/Icons';
import type { View } from '../App';

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** Every look you saved, newest first. Open one in the Stylist or remove it. */
export const Saved: React.FC<{ setView: (view: View) => void }> = ({ setView }) => {
  const { uid } = useProfile();
  const showLook = useOpenLook();
  const toast = useToast();
  const saved = useLive(() => listSaved(uid), [uid]);
  const [own, setOwn] = useState(false);
  const owned = (saved ?? []).filter(s => allOwned(s.look.items));
  const shown = own ? owned : saved ?? [];

  return (
    <div>
      <PageHeader title="Saved looks" intro="Looks you kept for later. Open one to see the pieces again." />
      {!saved ? (
        <div className="grid gap-5 grid-cols-2 lg:grid-cols-3" aria-hidden="true">{[0, 1, 2].map(i => <Skeleton key={i} className="aspect-[4/5]" />)}</div>
      ) : saved.length ? (
        <>
        {owned.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-5" role="group" aria-label="Show">
            <Chip selected={!own} onClick={() => setOwn(false)}>All <span className="num text-xs opacity-70">{saved.length}</span></Chip>
            <Chip selected={own} onClick={() => setOwn(true)}>From my wardrobe <span className="num text-xs opacity-70">{owned.length}</span></Chip>
          </div>
        )}
        <ul className="grid gap-x-6 gap-y-12 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map(s => (
            <li key={s.id}>
              <LookThumb look={s.look} tall onOpen={() => showLook(s.look)} className="h-full">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-ink-3">Saved {day(s.at)}, {s.look.items.length} pieces</p>
                  <Button variant="ghost" size="sm" aria-label={`Remove ${s.look.name} from saved`}
                    onClick={async () => { await unsaveLook(uid, s.key); toast('Removed from saved'); }}>
                    <TrashIcon className="w-4 h-4" />Remove
                  </Button>
                </div>
              </LookThumb>
            </li>
          ))}
        </ul>
        </>
      ) : (
        <EmptyState icon={<BookmarkIcon className="w-6 h-6" />} title="No saved looks yet"
          action={<Button onClick={() => setView('stylist')}>Style a look</Button>}>
          Save any look, on Home, in Discover or in the Studio, and it waits for you here.
        </EmptyState>
      )}
    </div>
  );
};
