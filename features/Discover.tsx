import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { LookCard, LookCardSkeleton } from '../components/OutfitCard';
import { LookDetail } from '../components/LookDetail';
import { CompareTray, useCompare } from '../components/Compare';
import { CATALOG, DISCOVER_CATEGORIES, rankOutfits, STYLE_LABEL, type OutfitFilters, type OutfitRequest, type RankedOutfit } from '../services/styleEngine';
import { compatibility } from '../services/studio';
import { tasteFromPreferences } from '../services/personalise';
import { useProfile } from '../contexts/ProfileContext';
import { useFeedback } from '../contexts/useFeedback';
import { Button, Drawer, EmptyState, ErrorNote, PageHeader, Switch, fieldClass } from '../components/ui';
import { CompassIcon, FilterIcon } from '../components/Icons';

const OCCASIONS = ['Casual Hangout', 'Date Night', 'Office / Professional', 'Formal Event', 'Creative / Artsy', 'Workout / Fitness', 'Cozy Day In'];
// Every colour with enough pieces to build looks around, A to Z.
const COLOURS = Object.entries(CATALOG.reduce<Record<string, number>>((n, i) => ({ ...n, [i.colour]: (n[i.colour] ?? 0) + 1 }), {}))
  .filter(([, n]) => n >= 20).map(([c]) => c).sort();
const WEATHER = [{ id: 'warm', label: 'Warm weather' }, { id: 'cold', label: 'Cold weather' }];
const PAGE = 12;

const Select: React.FC<{ label: string; value: string; onChange: (v: string) => void; any: string; options: { id: string; label: string }[] }> = ({ label, value, onChange, any, options }) => (
  <label className="block">
    <span className="block text-xs text-ink-3 mb-1.5">{label}</span>
    <select name={label.toLowerCase()} value={value} onChange={e => onChange(e.target.value)} className={`${fieldClass} h-11 text-sm`}>
      <option value="">{any}</option>
      {options.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
    </select>
  </label>
);

/** Browse ranked looks by category, with filters (in a drawer on phones), comparison and the Studio stage. */
export const Discover: React.FC = () => {
  const { styleDNA, bodyProfile, gender, wardrobe, preferences } = useProfile();
  const fb = useFeedback();
  const compare = useCompare();
  const [params, setParams] = useSearchParams();
  const category = DISCOVER_CATEGORIES.find(c => c.id === params.get('c')) ?? DISCOVER_CATEGORIES[0];
  const [filters, setFilters] = useState<OutfitFilters>({});
  const [useWardrobe, setUseWardrobe] = useState(false);
  const [looks, setLooks] = useState<RankedOutfit[] | null>(null);
  const [error, setError] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [open, setOpen] = useState<RankedOutfit | null>(null);
  const [drawer, setDrawer] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);

  const req: OutfitRequest = { category: category.id, gender, useWardrobe, wardrobe, styleDNA: styleDNA ?? undefined, bodyProfile: bodyProfile ?? undefined,
    taste: tasteFromPreferences(preferences), filters };
  const key = JSON.stringify([category.id, filters, useWardrobe, gender]);

  // Rank again when the category or a filter changes (not on every like, so the grid doesn't jump around).
  useEffect(() => {
    if (!fb.ready) return;
    let live = true;
    setLooks(null);
    setError(false);
    setOpen(null);
    setShown(PAGE);
    compare.clear();
    rankOutfits({ ...req, feedback: fb.model }, { n: 24, seed: 1 })
      .then(l => { if (live) setLooks(l); })
      .catch(e => { console.error(e); if (live) setError(true); });
    return () => { live = false; };
  }, [key, fb.ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // On a phone the categories scroll sideways: keep the chosen one in view (e.g. when opened from a link).
  const chipsRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = chipsRef.current, chip = nav?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!nav || !chip || nav.scrollWidth <= nav.clientWidth) return;
    nav.scrollLeft += chip.getBoundingClientRect().left - nav.getBoundingClientRect().left - (nav.clientWidth - chip.offsetWidth) / 2;
  }, [category.id]);

  const set = (patch: Partial<OutfitFilters>) => setFilters(f => ({ ...f, ...patch }));
  const count = Object.values(filters).filter(Boolean).length + (useWardrobe ? 1 : 0);
  const clear = () => { setFilters({}); setUseWardrobe(false); };
  const visible = (looks ?? []).filter(o => !fb.model.hiddenLooks.has(o.key) && !o.pieces.some(p => fb.model.hiddenPieces.has(p.image)));
  const toTop = () => requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));

  const filterFields = (
    <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
      <Select label="Style" value={filters.style ?? ''} onChange={v => set({ style: v })} any="Any style" options={Object.entries(STYLE_LABEL).map(([id, label]) => ({ id, label }))} />
      <Select label="Colour" value={filters.colour ?? ''} onChange={v => set({ colour: v })} any="Any colour" options={COLOURS.map(c => ({ id: c, label: c }))} />
      <Select label="Occasion" value={filters.occasion ?? ''} onChange={v => set({ occasion: v })} any="Any occasion" options={OCCASIONS.map(o => ({ id: o, label: o }))} />
      <Select label="Weather" value={filters.season ?? ''} onChange={v => set({ season: v })} any="Any weather" options={WEATHER} />
    </div>
  );
  const wardrobeSwitch = (
    <Switch checked={useWardrobe} onChange={setUseWardrobe} label="Use my wardrobe"
      description={wardrobe.length ? 'Start from your own pieces, then fill gaps from the catalogue.' : 'Your wardrobe is empty, so pieces come from the catalogue.'} />
  );

  return (
    <div>
      <PageHeader title="Discover" intro="Complete outfits by style and occasion, ranked for you from real catalogue pieces." />

      <nav ref={chipsRef} aria-label="Categories" className="rail gap-x-6 gap-y-2 md:flex-wrap -mx-5 px-5 sm:-mx-8 sm:px-8 pb-1">
        {DISCOVER_CATEGORIES.map(c => {
          const on = c.id === category.id;
          return (
            <button key={c.id} aria-current={on ? 'true' : undefined} onClick={() => setParams({ c: c.id }, { replace: true })}
              className={`display text-xl md:text-2xl py-1 coarse:py-2 whitespace-nowrap transition-colors border-b ${on ? 'text-ink border-ink' : 'text-ink-3 border-transparent hover:text-ink'}`}>{c.label}</button>
          );
        })}
      </nav>

      {/* Wide screens: the filters inline. Phones: one button that opens them in a drawer. */}
      <section aria-label="Filters" className="hidden md:block mt-10 border-y border-line py-5">
        {filterFields}
        <div className="mt-4 grid gap-3 grid-cols-[minmax(0,1fr)_auto] items-center">
          {wardrobeSwitch}
          {count > 0 && <Button variant="ghost" size="sm" onClick={clear}>Clear filters</Button>}
        </div>
        <p className="text-xs text-ink-3 mt-3">There's no budget filter: these sample listings don't include prices.</p>
      </section>
      <div className="md:hidden mt-8 flex items-center gap-3">
        <Button variant="secondary" onClick={() => setDrawer(true)} className="flex-1"><FilterIcon className="w-4 h-4" />Filters{count > 0 && <span className="num">({count})</span>}</Button>
        {count > 0 && <Button variant="ghost" onClick={clear}>Clear</Button>}
      </div>
      {drawer && (
        <Drawer title="Filters" onClose={() => setDrawer(false)}
          footer={<div className="flex gap-3"><Button variant="secondary" className="flex-1" onClick={clear} disabled={!count}>Clear</Button><Button className="flex-1" onClick={() => setDrawer(false)}>Show looks</Button></div>}>
          <div className="space-y-6">
            {filterFields}
            {wardrobeSwitch}
            <p className="text-xs text-ink-3">There's no budget filter: these sample listings don't include prices.</p>
          </div>
        </Drawer>
      )}

      <div ref={topRef} className="scroll-mt-24 mt-12">
        {open ? (
          <LookDetail look={open} req={req} backLabel={`All ${category.label} looks`} reference={looks ?? []} compare={compare.propsFor(open)}
            onBack={() => { setOpen(null); toTop(); }} onHidden={() => { setOpen(null); toTop(); }}
            onChange={l => { compare.update(l, open.key); setLooks(ls => ls && ls.map(o => (o.key === open.key ? l : o))); setOpen(l); }}
            onSimilar={l => { setOpen(null); setLooks(null); rankOutfits({ ...req, feedback: fb.model }, { n: 24, seed: 1, like: l, avoid: [l] }).then(setLooks); toTop(); }} />
        ) : error ? (
          <ErrorNote>We couldn't load these looks. Try another category.</ErrorNote>
        ) : !looks ? (
          <ul className="grid gap-x-6 gap-y-12 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">{[0, 1, 2].map(i => <li key={i}><LookCardSkeleton /></li>)}</ul>
        ) : visible.length ? (
          <section aria-labelledby="disc-h">
            <div className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-4 md:gap-12 mb-10 items-end">
              <h2 id="disc-h" className="display text-4xl md:text-5xl display-tight">{category.label}</h2>
              <p className="text-ink-2 max-w-xl">{category.blurb}. {visible.length} looks, best match first; the number on each is its compatibility out of 100.</p>
            </div>
            <ul className="grid gap-x-6 gap-y-14 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
              {visible.slice(0, shown).map((o, i) => (
                <li key={o.key} className={i % 3 === 1 ? 'lg:mt-16' : ''}>
                  <LookCard look={o} score={compatibility(o, looks).score} compare={compare.propsFor(o)} onOpen={() => { setOpen(o); toTop(); }} />
                </li>
              ))}
            </ul>
            {visible.length > shown && <div className="flex justify-center mt-16"><Button variant="secondary" onClick={() => setShown(visible.length)}>Show {visible.length - shown} more looks</Button></div>}
          </section>
        ) : (
          <EmptyState icon={<CompassIcon className="w-6 h-6" />} title="No looks match these filters"
            action={count ? <Button onClick={clear}>Clear filters</Button> : undefined}>
            {count ? 'Try fewer filters, or another category.' : 'Try another category.'}
          </EmptyState>
        )}
      </div>
      <CompareTray compare={compare} reference={looks ?? []} onOpenLook={l => { setOpen(l); toTop(); }} />
    </div>
  );
};
