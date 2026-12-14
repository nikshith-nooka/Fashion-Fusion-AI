// Compare two or three looks side by side: a tray that collects them, and a drawer with the engine's numbers lined up.
import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Button, Drawer } from './ui';
import { LookCollage, Swatches } from './OutfitCard';
import { CloseIcon, ColumnsIcon } from './Icons';
import { compareLooks } from '../services/studio';
import type { RankedOutfit } from '../services/outfits';
import { dur, ease } from './motion';

export const COMPARE_MAX = 3;

/** The looks picked for comparison (by key) and the helpers the cards need. */
export function useCompare() {
  const [picked, setPicked] = useState<RankedOutfit[]>([]);
  return {
    picked,
    clear: () => setPicked([]),
    remove: (key: string) => setPicked(ps => ps.filter(p => p.key !== key)),
    /** Keeps a picked look current when it is changed in the Studio. */
    update: (look: RankedOutfit, oldKey: string) => setPicked(ps => ps.map(p => (p.key === oldKey ? look : p))),
    propsFor: (look: RankedOutfit) => ({
      on: picked.some(p => p.key === look.key),
      full: picked.length >= COMPARE_MAX,
      toggle: () => setPicked(ps => (ps.some(p => p.key === look.key) ? ps.filter(p => p.key !== look.key) : ps.length >= COMPARE_MAX ? ps : [...ps, look])),
    }),
  };
}

type Compare = ReturnType<typeof useCompare>;

/** A slim bar above the bottom tabs while looks are picked: thumbnails, "Compare", "Clear". */
export const CompareTray: React.FC<{ compare: Compare; reference: RankedOutfit[]; onOpenLook: (l: RankedOutfit) => void }> = ({ compare, reference, onOpenLook }) => {
  const [open, setOpen] = useState(false);
  const { picked } = compare;
  return (
    <>
      <AnimatePresence>
        {picked.length > 0 && (
          <motion.div role="region" aria-label="Looks to compare" className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] lg:bottom-6 z-30 px-4 pointer-events-none"
            initial={{ opacity: 0, transform: 'translateY(16px)' }} animate={{ opacity: 1, transform: 'translateY(0px)' }} exit={{ opacity: 0, transform: 'translateY(16px)' }}
            transition={{ duration: dur.base, ease: ease.out }}>
            <div className="pointer-events-auto mx-auto max-w-xl bg-ink text-bg shadow-pop flex items-center gap-3 pl-3 pr-2 py-2">
              <ul className="flex gap-1.5">
                {picked.map(l => (
                  <li key={l.key} className="relative w-10 h-12 bg-tile overflow-hidden">
                    <img src={l.items[0]?.image} alt={l.name} className="w-full h-full object-contain product" />
                  </li>
                ))}
                {Array.from({ length: COMPARE_MAX - picked.length }, (_, i) => <li key={i} className="w-10 h-12 border border-dashed border-bg/30" aria-hidden="true" />)}
              </ul>
              <p className="text-sm flex-1 min-w-0">{picked.length < 2 ? 'Pick one more look to compare' : `${picked.length} looks picked`}</p>
              <button onClick={compare.clear} className="h-10 px-3 text-sm text-bg/80 hover:text-bg">Clear</button>
              <button onClick={() => setOpen(true)} disabled={picked.length < 2}
                className="h-10 px-4 bg-bg text-ink text-sm font-medium inline-flex items-center gap-2 disabled:opacity-40"><ColumnsIcon className="w-4 h-4" />Compare</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {open && picked.length >= 2 && <CompareDrawer compare={compare} reference={reference} onClose={() => setOpen(false)} onOpenLook={l => { setOpen(false); onOpenLook(l); }} />}
    </>
  );
};

const CompareDrawer: React.FC<{ compare: Compare; reference: RankedOutfit[]; onClose: () => void; onOpenLook: (l: RankedOutfit) => void }> = ({ compare, reference, onClose, onOpenLook }) => {
  const looks = compare.picked;
  const { rows, shared } = compareLooks(looks, reference.length ? reference : looks);
  const cols = { gridTemplateColumns: `8.5rem repeat(${looks.length}, minmax(9rem, 1fr))` };
  return (
    <Drawer title={`Comparing ${looks.length} looks`} onClose={onClose} wide>
      <div className="overflow-x-auto -mx-6 px-6">
        <div className="min-w-[36rem]">
          <div className="grid gap-4" style={cols}>
            <div />
            {looks.map(l => (
              <div key={l.key}>
                <LookCollage items={l.items} className="aspect-[4/5]" />
                <p className="display text-lg leading-snug mt-3 line-clamp-2">{l.name}</p>
                <Swatches palette={l.palette} className="mt-2" />
                <div className="flex gap-1 mt-3 -ml-2">
                  <Button variant="ghost" size="sm" onClick={() => onOpenLook(l)}>Open</Button>
                  <Button variant="ghost" size="sm" onClick={() => compare.remove(l.key)} aria-label={`Remove ${l.name} from the comparison`}><CloseIcon className="w-4 h-4" />Remove</Button>
                </div>
              </div>
            ))}
          </div>
          <table className="w-full mt-6 text-sm">
            <caption className="sr-only">The looks side by side</caption>
            <tbody>
              {rows.map(r => (
                <tr key={r.label} className="grid gap-4 border-t border-line py-3" style={cols}>
                  <th scope="row" className="text-left font-normal text-ink-3">{r.label}</th>
                  {r.values.map((v, i) => (
                    <td key={i} className={`num ${r.best.includes(i) && r.best.length < looks.length ? 'font-semibold text-ink' : 'text-ink-2'}`}>
                      {typeof v === 'number' && r.label !== 'Pieces' ? `${v}` : v}
                      {r.best.includes(i) && r.best.length < looks.length && <span className="sr-only"> (highest)</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-xs text-ink-3 mt-6 max-w-prose">
        Compatibility is each look's engine score as a share of the best look in this list (100 = the best). The other rows are percentages from the
        engine's own explanation scores. Bold marks the highest in a row.{shared.length > 0 && ` ${shared.length} piece${shared.length === 1 ? ' appears' : 's appear'} in more than one of these looks.`}
      </p>
    </Drawer>
  );
};
