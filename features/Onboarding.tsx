import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useProfile } from '../contexts/ProfileContext';
import { useToast } from '../components/Toast';
import { Wordmark } from '../components/Sidebar';
import { Button, Chip, Field, fieldClass } from '../components/ui';
import { CheckIcon } from '../components/Icons';
import { CATALOG, pieceFromCatalog } from '../services/styleEngine';
import {
  AGE_RANGES, BOTTOM_SIZES, brandsInCatalog, BUDGETS, CLIMATE_CHOICES, COLOUR_CHOICES, FITS, OCCASION_CHOICES, REGIONS, SHOE_SIZES,
  STYLE_CHOICES, styleImage, TOP_SIZES,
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
            className={`group relative text-left rounded-card border-2 overflow-hidden transition-colors ${on ? 'border-accent' : 'border-line hover:border-ink-3'}`}>
            <div className="bg-tile aspect-[3/4] flex">
              {c.images.map(src => <img key={src} src={src} alt="" width={240} height={320} className="flex-1 min-w-0 object-contain product" />)}
            </div>
            <span className="flex items-center justify-between px-3 py-2.5 bg-surface text-sm font-semibold">
              {c.label}
              <span className={`w-5 h-5 rounded-full flex items-center justify-center ${on ? 'bg-accent text-on-accent' : 'border border-line'}`}>{on && <CheckIcon className="w-3.5 h-3.5" />}</span>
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
  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
    {STYLE_CHOICES.map(s => {
      const on = value.styles.includes(s.id);
      return (
        <button key={s.id} type="button" aria-pressed={on} onClick={() => onChange({ ...value, styles: toggle(value.styles, s.id) })}
          className={`relative flex flex-col text-left rounded-card border-2 overflow-hidden transition-colors ${on ? 'border-accent' : 'border-line hover:border-ink-3'}`}>
          <div className="bg-tile aspect-[4/5] w-full"><img src={styleImage(s.id, value.category)} alt="" width={240} height={320} loading="lazy" className="w-full h-full object-contain product" /></div>
          <span className="block flex-1 w-full px-3 py-2.5 bg-surface">
            <span className="block text-sm font-semibold">{s.label}</span>
            <span className="block text-xs text-ink-3">{s.blurb}</span>
          </span>
          {on && <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-accent text-on-accent flex items-center justify-center shadow-lift"><CheckIcon className="w-4 h-4" /></span>}
        </button>
      );
    })}
  </div>
);

const ColoursEditor: React.FC<EditorProps> = ({ value, onChange }) => (
  <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
    {COLOUR_CHOICES.map(c => {
      const on = value.colours.includes(c.name);
      return (
        <button key={c.name} type="button" aria-pressed={on} onClick={() => onChange({ ...value, colours: toggle(value.colours, c.name) })}
          className={`flex flex-col items-center gap-2 rounded-card border-2 py-3 px-1 transition-colors ${on ? 'border-accent bg-accent-soft' : 'border-transparent hover:bg-sunk'}`}>
          <span className="relative w-11 h-11 rounded-full border border-ink/15 flex items-center justify-center" style={{ backgroundColor: c.hex }}>
            {on && <CheckIcon className={`w-5 h-5 ${['White', 'Cream', 'Beige'].includes(c.name) ? 'text-black' : 'text-white'}`} />}
          </span>
          <span className="text-xs font-medium text-center leading-tight">{c.name}</span>
        </button>
      );
    })}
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

export const Onboarding: React.FC = () => {
  const { username, preferences, styleDNA, savePreferences, finishOnboarding } = useProfile();
  const navigate = useNavigate();
  const toast = useToast();
  const [draft, setDraft] = useState<Preferences>(preferences);
  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState(1);
  const [saving, setSaving] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const total = STEPS.length + 1; // + the Style DNA quiz offer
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
  const finish = async (to: string, skipped: boolean) => {
    setSaving(true);
    try {
      await savePreferences(draft);
      await finishOnboarding(skipped);
      toast(skipped ? 'You can finish your profile any time from Profile.' : 'Your profile is set up.');
      navigate(to, { replace: true });
    } catch (e) { console.error(e); toast("Couldn't save your answers. Try again.", 'error'); setSaving(false); }
  };

  return (
    <div className="min-h-full flex flex-col">
      <header className="sticky top-0 z-10 bg-bg/95 backdrop-blur">
        <div className="max-w-3xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between">
          <Wordmark />
          <Button variant="ghost" size="sm" onClick={() => finish('/', true)} disabled={saving}>Skip setup</Button>
        </div>
        <div className="max-w-3xl mx-auto px-5 sm:px-8">
          <div className="flex items-center justify-between text-xs text-ink-3 mb-2">
            <span className="num">Step {index + 1} of {total}</span>
            <span>Every question is optional</span>
          </div>
          <div className="h-1.5 rounded-full bg-sunk overflow-hidden" role="progressbar" aria-label="Setup progress" aria-valuemin={1} aria-valuemax={total} aria-valuenow={index + 1}>
            <motion.div className="h-full selvedge rounded-full" initial={false} animate={{ width: `${((index + 1) / total) * 100}%` }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }} />
          </div>
        </div>
      </header>

      <main id="main" className="flex-1 w-full max-w-3xl mx-auto px-5 sm:px-8 pt-10 pb-32">
        <AnimatePresence mode="wait" initial={false} custom={dir}>
          <motion.section key={index} custom={dir}
            initial={{ opacity: 0, x: 24 * dir }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 * dir }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}>
            {step ? (
              <>
                {index === 0 && <p className="text-ink-2 mb-2">Hi {username}. A few quick questions so your looks fit you.</p>}
                <h1 ref={heading} tabIndex={-1} className="display text-3xl sm:text-4xl focus:outline-none">{step.title}</h1>
                <p className="mt-2 mb-8 text-ink-2">{step.intro}</p>
                <step.Editor value={draft} onChange={setDraft} />
              </>
            ) : (
              <div className="max-w-xl">
                <h1 ref={heading} tabIndex={-1} className="display text-3xl sm:text-4xl focus:outline-none">{styleDNA ? 'Retake the Style DNA quiz?' : 'One more thing: your Style DNA'}</h1>
                <p className="mt-3 text-ink-2 text-lg">
                  {styleDNA ? `Your Style DNA is ${styleDNA.title}. Take the quiz again if your taste has changed.` : 'Five quick questions about how you like to dress. We name your style, give you a colour palette, and tune every look to it.'}
                </p>
                <div className="mt-8 flex flex-col sm:flex-row gap-3">
                  <Button size="lg" onClick={() => finish('/quiz', false)} disabled={saving}>{styleDNA ? 'Retake the quiz' : 'Take the quiz'}</Button>
                  <Button size="lg" variant="secondary" onClick={() => finish('/', false)} disabled={saving}>Go to my home</Button>
                </div>
              </div>
            )}
          </motion.section>
        </AnimatePresence>
      </main>

      <footer className="fixed bottom-0 inset-x-0 bg-surface/95 backdrop-blur border-t border-line pb-[env(safe-area-inset-bottom)]">
        <div className="max-w-3xl mx-auto px-5 sm:px-8 h-[4.5rem] flex items-center gap-3">
          <Button variant="secondary" onClick={() => go(index - 1)} disabled={index === 0 || saving}>Back</Button>
          {step && <Button variant="ghost" className="ml-auto" onClick={skip} disabled={saving}>Skip</Button>}
          {step && <Button onClick={next} disabled={saving} className="min-w-32">{saving ? 'Saving…' : 'Continue'}</Button>}
        </div>
      </footer>
    </div>
  );
};
