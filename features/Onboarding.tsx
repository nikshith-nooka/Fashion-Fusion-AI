import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useLocation, useNavigate } from 'react-router-dom';
import { safeNext } from '../services/next';
import { useProfile } from '../contexts/ProfileContext';
import { useToast } from '../components/Toast';
import { Wordmark } from '../components/Sidebar';
import { Button, Chip, EditorialImage, Field, fieldClass, SHOTS } from '../components/ui';
import { CheckIcon } from '../components/Icons';
import { CATALOG, pieceFromCatalog, rankOutfits, type RankedOutfit } from '../services/styleEngine';
import { hexOf } from '../services/colour';
import { LookCollage, Swatches } from '../components/OutfitCard';
import { dur, ease, springs } from '../components/motion';
import {
  AGE_RANGES, BOTTOM_SIZES, brandsInCatalog, BUDGETS, CLIMATE_CHOICES, COLOUR_CHOICES, FITS, OCCASION_CHOICES, REGIONS, SHOE_SIZES,
  STYLE_CHOICES, styleImage, tasteFromPreferences, TOP_SIZES,
} from '../services/personalise';
import type { FashionCategory, Preferences } from '../types';

type EditorProps = { value: Preferences; onChange: (p: Preferences) => void };
const toggle = (list: string[], x: string) => (list.includes(x) ? list.filter(v => v !== x) : [...list, x]);
const GroupLabel: React.FC<{ children: React.ReactNode; optional?: boolean; id?: string }> = ({ children, optional, id }) => (
  <p id={id} className="flex items-baseline justify-between text-sm font-semibold mb-3">{children}{optional && <span className="font-normal text-xs text-ink-3">Optional</span>}</p>
);

const img = (type: string, gender: 'Men' | 'Women') => pieceFromCatalog(CATALOG.find(i => i.type === type && i.gender === gender)!).image;
const CATEGORY_CARDS: { id: Exclude<FashionCategory, ''>; label: string; images: string[] }[] = [
  { id: 'womenswear', label: 'Womenswear', images: [img('Dress', 'Women')] },
  { id: 'menswear', label: 'Menswear', images: [img('Blazer', 'Men')] },
  { id: 'both', label: 'Both', images: [img('Top', 'Women'), img('Shirt', 'Men')] },
];

const CategoryEditor: React.FC<EditorProps> = ({ value, onChange }) => (
  <div>
    <div role="radiogroup" aria-label="Collection" className="grid grid-cols-3 gap-3 sm:gap-4">
      {CATEGORY_CARDS.map(c => {
        const on = value.category === c.id;
        return (
          <button key={c.id} type="button" role="radio" aria-checked={on} onClick={() => onChange({ ...value, category: on ? '' : c.id })}
            className={`group relative text-left rounded-card border overflow-hidden transition-[border-color,transform] active:scale-[0.98] ${on ? 'border-ink ring-1 ring-ink' : 'border-line can-hover:hover:border-ink-3'}`}>
            <div className="bg-tile aspect-[3/4] flex">
              {c.images.map(src => <img key={src} src={src} alt="" width={240} height={320} className="flex-1 min-w-0 object-contain product" />)}
            </div>
            <span className="flex items-center justify-between px-3 py-3 bg-surface display text-lg">
              {c.label}
              <span className={`w-5 h-5 rounded-full flex items-center justify-center ${on ? 'bg-ink text-bg' : 'border border-line'}`}>{on && <CheckIcon className="w-3.5 h-3.5" />}</span>
            </span>
          </button>
        );
      })}
    </div>
    <p className="mt-4 text-sm text-ink-2">This only decides which collection we show you. It isn't a question about gender, and you can change it any time.</p>
  </div>
);

const AboutEditor: React.FC<EditorProps> = ({ value, onChange }) => (
  <div className="space-y-8">
    <div role="group" aria-labelledby="age-label">
      <GroupLabel id="age-label" optional>Age range</GroupLabel>
      <div className="flex flex-wrap gap-2">
        {AGE_RANGES.map(a => <Chip key={a} selected={value.ageRange === a} onClick={() => onChange({ ...value, ageRange: value.ageRange === a ? '' : a })}>{a}</Chip>)}
      </div>
    </div>
    <Field label="Country or region" optional>
      {p => (
        <select {...p} value={value.region} onChange={e => onChange({ ...value, region: e.target.value })} className={fieldClass}>
          <option value="">Choose one</option>
          {REGIONS.map(r => <option key={r} value={r}>{r}</option>)}
        </select>
      )}
    </Field>
  </div>
);

const StylesEditor: React.FC<EditorProps> = ({ value, onChange }) => (
  <div className="grid grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-6">
    {STYLE_CHOICES.map(s => {
      const on = value.styles.includes(s.id);
      return (
        <button key={s.id} type="button" aria-pressed={on} onClick={() => onChange({ ...value, styles: toggle(value.styles, s.id) })}
          className="group relative flex flex-col text-left transition-transform active:scale-[0.98]">
          <div className={`bg-tile aspect-[3/4] w-full overflow-hidden rounded-card ring-inset transition-shadow ${on ? 'ring-2 ring-ink' : 'ring-1 ring-line can-hover:group-hover:ring-ink-3'}`}>
            <img src={styleImage(s.id, value.category)} alt="" width={240} height={320} loading="lazy"
              className="w-full h-full object-contain product transition-transform duration-500 ease-out can-hover:group-hover:scale-[1.03]" />
          </div>
          <span className="block pt-3">
            <span className="block display text-2xl">{s.label}</span>
            <span className="block text-sm text-ink-2 mt-0.5">{s.blurb}</span>
          </span>
          <AnimatePresence>
            {on && (
              <motion.span initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }} transition={springs.pop}
                className="absolute top-3 right-3 w-8 h-8 rounded-full bg-ink text-bg flex items-center justify-center"><CheckIcon className="w-4 h-4" /></motion.span>
            )}
          </AnimatePresence>
        </button>
      );
    })}
  </div>
);

const ColoursEditor: React.FC<EditorProps> = ({ value, onChange }) => (
  <div>
    <div className="mb-8" aria-live="polite">
      <p className="text-sm text-ink-3 mb-2">{value.colours.length ? `Your palette, ${value.colours.length} colour${value.colours.length === 1 ? '' : 's'}` : 'Your palette appears here as you choose'}</p>
      <div className="flex h-16 sm:h-20 rounded-card overflow-hidden border border-line bg-surface">
        <AnimatePresence initial={false}>
          {value.colours.map(c => (
            <motion.span key={c} layout initial={{ opacity: 0, flexGrow: 0 }} animate={{ opacity: 1, flexGrow: 1 }} exit={{ opacity: 0, flexGrow: 0 }}
              transition={{ duration: dur.base, ease: ease.out }} className="basis-0 min-w-0" style={{ backgroundColor: hexOf(c) }} title={c} />
          ))}
        </AnimatePresence>
      </div>
    </div>
    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
      {COLOUR_CHOICES.map(c => {
        const on = value.colours.includes(c.name);
        return (
          <button key={c.name} type="button" aria-pressed={on} onClick={() => onChange({ ...value, colours: toggle(value.colours, c.name) })}
            className={`flex flex-col items-center gap-2 rounded-card py-3 px-1 transition-colors ${on ? 'bg-sunk' : 'can-hover:hover:bg-sunk'}`}>
            <motion.span whileTap={{ scale: 0.9 }} className={`relative w-12 h-12 rounded-full flex items-center justify-center ring-offset-2 ring-offset-bg ${on ? 'ring-2 ring-ink' : 'ring-1 ring-ink/15'}`} style={{ backgroundColor: c.hex }}>
              {on && <CheckIcon className={`w-5 h-5 ${['White', 'Cream', 'Beige'].includes(c.name) ? 'text-black' : 'text-white'}`} />}
            </motion.span>
            <span className="text-xs text-center leading-tight">{c.name}</span>
          </button>
        );
      })}
    </div>
  </div>
);

const FitEditor: React.FC<EditorProps> = ({ value, onChange }) => {
  const size = (k: keyof Preferences['sizes'], v: string) => onChange({ ...value, sizes: { ...value.sizes, [k]: v } });
  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Field label="Tops" optional>{p => <select {...p} value={value.sizes.top} onChange={e => size('top', e.target.value)} className={fieldClass}><option value="">Not set</option>{TOP_SIZES.map(s => <option key={s}>{s}</option>)}</select>}</Field>
        <Field label="Bottoms (waist)" optional>{p => <select {...p} value={value.sizes.bottom} onChange={e => size('bottom', e.target.value)} className={fieldClass}><option value="">Not set</option>{BOTTOM_SIZES.map(s => <option key={s}>{s}</option>)}</select>}</Field>
        <Field label="Shoes" optional>{p => <select {...p} value={value.sizes.shoe} onChange={e => size('shoe', e.target.value)} className={fieldClass}><option value="">Not set</option>{SHOE_SIZES.map(s => <option key={s}>{s}</option>)}</select>}</Field>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
        <Field label="Height (cm)" optional>
          {p => <input {...p} type="number" inputMode="numeric" min={100} max={230} placeholder="e.g. 168" value={value.height}
            onChange={e => onChange({ ...value, height: e.target.value.replace(/\D/g, '').slice(0, 3) })} className={fieldClass} />}
        </Field>
        <div role="group" aria-labelledby="fit-label" className="sm:col-span-2">
          <GroupLabel id="fit-label" optional>How you like things to fit</GroupLabel>
          <div className="flex flex-wrap gap-2">
            {FITS.map(f => <Chip key={f} selected={value.fit === f} onClick={() => onChange({ ...value, fit: value.fit === f ? '' : f })}>{f}</Chip>)}
          </div>
        </div>
      </div>
    </div>
  );
};

const ShoppingEditor: React.FC<EditorProps> = ({ value, onChange }) => (
  <div className="space-y-8">
    <div role="group" aria-labelledby="budget-label">
      <GroupLabel id="budget-label" optional>Budget</GroupLabel>
      <div className="flex flex-wrap gap-2">
        {BUDGETS.map(b => <Chip key={b} selected={value.budget === b} onClick={() => onChange({ ...value, budget: value.budget === b ? '' : b })}>{b}</Chip>)}
      </div>
      <p className="text-xs text-ink-3 mt-2">Saved to your profile. Myntra lets you filter its search results by price.</p>
    </div>
    <div role="group" aria-labelledby="brand-label">
      <GroupLabel id="brand-label" optional>Brands you like</GroupLabel>
      <div className="flex flex-wrap gap-2">
        {brandsInCatalog(value.category).map(b => <Chip key={b.name} selected={value.brands.includes(b.name)} onClick={() => onChange({ ...value, brands: toggle(value.brands, b.name) })}>{b.name}</Chip>)}
      </div>
      <p className="text-xs text-ink-3 mt-2">Brands with pieces in our sample catalogue. Your home screen shows picks from the ones you choose.</p>
    </div>
  </div>
);

const DaysEditor: React.FC<EditorProps> = ({ value, onChange }) => (
  <div className="space-y-8">
    <div role="group" aria-labelledby="occ-label">
      <GroupLabel id="occ-label" optional>What do you dress for most?</GroupLabel>
      <div className="flex flex-wrap gap-2">
        {OCCASION_CHOICES.map(o => <Chip key={o.id} selected={value.occasions.includes(o.id)} onClick={() => onChange({ ...value, occasions: toggle(value.occasions, o.id) })}>{o.label}</Chip>)}
      </div>
    </div>
    <div role="group" aria-labelledby="climate-label">
      <GroupLabel id="climate-label" optional>Your weather</GroupLabel>
      <div className="flex flex-wrap gap-2">
        {CLIMATE_CHOICES.map(c => <Chip key={c.id} selected={value.climate.includes(c.id)} onClick={() => onChange({ ...value, climate: toggle(value.climate, c.id) })}>{c.label}</Chip>)}
      </div>
    </div>
  </div>
);

/** The question groups. Profile reuses the same editors to change answers later. */
export const STEPS: { id: string; title: string; intro: string; fields: (keyof Preferences)[]; Editor: React.FC<EditorProps> }[] = [
  { id: 'category', title: 'Which collection should we show you?', intro: 'Pick one, or both.', fields: ['category'], Editor: CategoryEditor },
  { id: 'about', title: 'A little about you', intro: 'Kept with your profile for later. Both questions are optional.', fields: ['ageRange', 'region'], Editor: AboutEditor },
  { id: 'styles', title: 'Which styles feel like you?', intro: 'Choose as many as you like. Your looks lean towards these.', fields: ['styles'], Editor: StylesEditor },
  { id: 'colours', title: 'Colours you love wearing', intro: 'We bring these into your looks first.', fields: ['colours'], Editor: ColoursEditor },
  { id: 'fit', title: 'Sizes and fit', intro: 'Your fit leans your looks towards slimmer or looser pieces. Sizes are saved so you have them handy when you shop.', fields: ['sizes', 'height', 'fit'], Editor: FitEditor },
  { id: 'shopping', title: 'How you shop', intro: 'Brands you pick show up more often in your looks. Budget is saved for when we can show prices.', fields: ['budget', 'brands'], Editor: ShoppingEditor },
  { id: 'days', title: 'Where you wear it', intro: 'Your looks are built for these occasions, with pieces that suit your weather.', fields: ['occasions', 'climate'], Editor: DaysEditor },
];

const CATEGORY_LABEL = { menswear: 'Menswear', womenswear: 'Womenswear', both: 'Menswear and womenswear', '': '' };
const GENDER_OF = { menswear: 'Male', womenswear: 'Female', both: '', '': '' } as const;

/** The last screen: what we heard, in plain words, and the first look built from it. */
const Reveal: React.FC<{ draft: Preferences; hasDNA: boolean; busy: boolean; onFinish: (to: string) => void; headingRef: React.Ref<HTMLHeadingElement> }> = ({ draft, hasDNA, busy, onFinish, headingRef }) => {
  const [look, setLook] = useState<RankedOutfit | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    const occ = OCCASION_CHOICES.find(o => o.id === draft.occasions[0]);
    rankOutfits({ gender: GENDER_OF[draft.category], occasion: occ?.occasion, mood: occ?.mood, taste: tasteFromPreferences(draft) }, { n: 1, seed: 1 })
      .then(l => { if (live) setLook(l[0] ?? null); }).catch(e => { console.error(e); if (live) setLook(null); });
    return () => { live = false; };
  }, [draft]);
  const styles = draft.styles.map(s => STYLE_CHOICES.find(c => c.id === s)?.label).filter(Boolean).join(', ');
  const occasions = draft.occasions.map(o => OCCASION_CHOICES.find(c => c.id === o)?.label).filter(Boolean).join(', ');
  const fit = [draft.fit && `${draft.fit} fit`, draft.sizes.top && `tops ${draft.sizes.top}`, draft.sizes.bottom && `waist ${draft.sizes.bottom}`, draft.sizes.shoe && draft.sizes.shoe].filter(Boolean).join(', ');
  const rows: [string, React.ReactNode][] = ([
    ['Collection', CATEGORY_LABEL[draft.category]],
    ['Styles', styles],
    ['Colours', draft.colours.length ? <Swatches palette={draft.colours.map(c => ({ name: c, hex: hexOf(c) }))} showNames /> : ''],
    ['Fit', fit],
    ['Budget', draft.budget],
    ['Dressing for', occasions],
  ] as [string, React.ReactNode][]).filter(([, v]) => !!v);

  return (
    <div className="grid gap-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-12 items-start">
      <div>
        <h1 ref={headingRef} tabIndex={-1} className="display text-4xl sm:text-5xl focus:outline-none">Your style profile is ready.</h1>
        {rows.length ? (
          <dl className="mt-8 divide-y divide-line border-y border-line">
            {rows.map(([k, v], i) => (
              <motion.div key={k} className="py-3 grid grid-cols-[7.5rem_1fr] gap-4 text-sm" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: dur.base, ease: ease.out, delay: 0.08 * i }}>
                <dt className="text-ink-3">{k}</dt><dd>{v}</dd>
              </motion.div>
            ))}
          </dl>
        ) : <p className="mt-4 text-ink-2">You skipped the questions, so your looks start broad. Answer them any time in Profile.</p>}
        <p className="mt-6 text-ink-2">{hasDNA ? 'Your Style DNA still applies on top of these answers.' : 'For a named style and a palette, take the five-question Style DNA quiz too.'}</p>
        <div className="mt-8 flex flex-col sm:flex-row gap-3">
          <Button size="lg" onClick={() => onFinish('/')} disabled={busy}>Go to my home</Button>
          <Button size="lg" variant="secondary" onClick={() => onFinish('/quiz')} disabled={busy}>{hasDNA ? 'Retake the quiz' : 'Take the Style DNA quiz'}</Button>
        </div>
      </div>
      <figure>
        {look === undefined ? <div className="skeleton aspect-[4/5]" aria-hidden="true" /> : look ? (
          <motion.div initial={{ opacity: 0, clipPath: 'inset(0 0 100% 0)' }} animate={{ opacity: 1, clipPath: 'inset(0 0 0% 0)' }} transition={{ duration: dur.reveal, ease: ease.out }}>
            <LookCollage items={look.items} />
          </motion.div>
        ) : null}
        {look && <figcaption className="mt-3 text-sm text-ink-2">Your first look: <span className="display text-lg text-ink">{look.name}</span></figcaption>}
      </figure>
    </div>
  );
};

export const Onboarding: React.FC = () => {
  const { username, preferences, styleDNA, savePreferences, finishOnboarding } = useProfile();
  const navigate = useNavigate();
  const toast = useToast();
  const [draft, setDraft] = useState<Preferences>(preferences);
  // -1 is the welcome screen, STEPS.length the reveal.
  const [index, setIndex] = useState(-1);
  const [dir, setDir] = useState(1);
  const [saving, setSaving] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const total = STEPS.length;
  const step = STEPS[index];
  const first = useRef(true);

  useEffect(() => {
    if (first.current) { first.current = false; return; }
    heading.current?.focus();
  }, [index]);

  const go = (to: number) => { setDir(to > index ? 1 : -1); setIndex(to); };
  const next = async () => {
    setSaving(true);
    try { await savePreferences(draft); go(index + 1); }
    catch (e) { console.error(e); toast("Couldn't save that answer. Try again.", 'error'); }
    finally { setSaving(false); }
  };
  const skip = () => {
    // Skip this question: keep whatever was saved before, drop changes made on this screen.
    const restored = { ...draft };
    for (const f of step.fields) (restored as Record<string, unknown>)[f] = preferences[f];
    setDraft(restored);
    go(index + 1);
  };
  const from = safeNext((useLocation().state as { from?: string } | null)?.from);
  const finish = async (to: string, skipped: boolean) => {
    setSaving(true);
    try {
      await savePreferences(draft);
      await finishOnboarding(skipped);
      toast(skipped ? 'You can finish your profile any time from Profile.' : 'Your profile is set up.');
      navigate(to === '/' && from ? from : to, { replace: true });
    } catch (e) { console.error(e); toast("Couldn't save your answers. Try again.", 'error'); setSaving(false); }
  };
  const name = username === 'Guest' ? '' : `, ${username}`;

  return (
    <div className="min-h-full flex flex-col">
      <header className="sticky top-0 z-10 bg-bg">
        <div className="max-w-4xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between">
          <Wordmark />
          <Button variant="ghost" size="sm" onClick={() => finish('/', true)} disabled={saving}>Skip setup</Button>
        </div>
        {step && (
          <div className="max-w-4xl mx-auto px-5 sm:px-8">
            <div className="flex items-center justify-between text-xs text-ink-3 mb-2">
              <span className="num">{index + 1} of {total}</span>
              <span>Every question is optional</span>
            </div>
            <div className="h-px bg-line relative" role="progressbar" aria-label="Setup progress" aria-valuemin={1} aria-valuemax={total} aria-valuenow={index + 1}>
              <motion.div className="absolute inset-y-[-1px] left-0 right-0 origin-left bg-ink" initial={false} animate={{ scaleX: (index + 1) / total }} transition={{ duration: dur.slow, ease: ease.out }} />
            </div>
          </div>
        )}
      </header>

      <main id="main" className="flex-1 w-full max-w-4xl mx-auto px-5 sm:px-8 pt-10 pb-32">
        <AnimatePresence mode="wait" initial={false} custom={dir}>
          <motion.section key={index} custom={dir}
            initial={{ opacity: 0, x: 24 * dir }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 * dir }}
            transition={{ duration: dur.base, ease: ease.out }}>
            {index === -1 ? (
              <div className="grid gap-10 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] md:gap-12 items-end">
                <div className="md:pb-8">
                  <h1 ref={heading} tabIndex={-1} className="display text-5xl sm:text-6xl display-tight focus:outline-none">Welcome{name}.</h1>
                  <p className="mt-5 text-lg text-ink-2 max-w-md">Seven short questions about what you wear and where. Every look after this is built from your answers, on this device.</p>
                  <p className="mt-3 text-sm text-ink-3">Takes about two minutes. Skip anything you like.</p>
                  <Button size="lg" className="mt-8" onClick={() => go(0)}>Let's begin</Button>
                </div>
                <EditorialImage shot={SHOTS.rail} imgClassName="object-[62%_20%]" alt="A rail of jackets and shirts in a studio" sizes="(min-width: 768px) 40vw, 90vw" className="aspect-[4/5]" eager />
              </div>
            ) : step ? (
              <>
                <h1 ref={heading} tabIndex={-1} className="display text-4xl sm:text-5xl focus:outline-none">{step.title}</h1>
                <p className="mt-3 mb-10 text-ink-2 max-w-prose">{step.intro}</p>
                <step.Editor value={draft} onChange={setDraft} />
              </>
            ) : (
              <Reveal draft={draft} hasDNA={!!styleDNA} busy={saving} onFinish={to => finish(to, false)} headingRef={heading} />
            )}
          </motion.section>
        </AnimatePresence>
      </main>

      {step && (
        <footer className="fixed bottom-0 inset-x-0 bg-surface border-t border-line pb-[env(safe-area-inset-bottom)]">
          <div className="max-w-4xl mx-auto px-5 sm:px-8 h-[4.5rem] flex items-center gap-3">
            <Button variant="secondary" onClick={() => go(index - 1)} disabled={saving}>Back</Button>
            <Button variant="ghost" className="ml-auto" onClick={skip} disabled={saving}>Skip</Button>
            <Button onClick={next} disabled={saving} className="min-w-32">{saving ? 'Saving…' : index === total - 1 ? 'See my profile' : 'Continue'}</Button>
          </div>
        </footer>
      )}
    </div>
  );
};
