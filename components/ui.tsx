// The design system's building blocks: buttons, fields, chips, photos, headings, drawers, dialogs and states.
// Every screen uses these, so the editorial look (ivory paper, charcoal ink, Bodoni headlines, hairline rules) holds everywhere.
import React, { useEffect, useId, useRef, useState } from 'react';
import { motion, useInView } from 'framer-motion';
import { AlertIcon, CloseIcon } from './Icons';
import { dur, ease } from './motion';
import { useOnline } from '../contexts/usePwa';

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'quiet'; size?: 'md' | 'lg' | 'sm' };

const VARIANTS = {
  primary: 'bg-ink text-bg hover:bg-ink/85',
  secondary: 'bg-transparent text-ink border border-ink/25 hover:border-ink',
  ghost: 'text-ink-2 hover:text-ink hover:bg-ink/[0.05]',
  danger: 'bg-transparent text-danger border border-danger/40 hover:border-danger',
  quiet: 'text-ink underline decoration-ink/30 hover:decoration-ink px-0',
};
const SIZES = { sm: 'h-10 coarse:h-11 px-4 text-sm', md: 'h-12 px-6 text-[0.9375rem]', lg: 'h-14 px-8 text-base' };

export const buttonClass = (variant: keyof typeof VARIANTS = 'primary', size: keyof typeof SIZES = 'md') =>
  `inline-flex items-center justify-center gap-2 rounded-ctl font-medium tracking-[0.01em] whitespace-nowrap select-none transition-[background-color,border-color,color,transform,text-decoration-color] duration-150 ease-out active:scale-[0.98] disabled:opacity-45 disabled:pointer-events-none ${VARIANTS[variant]} ${SIZES[size]}`;

export const Button: React.FC<ButtonProps> = ({ variant = 'primary', size = 'md', className = '', type = 'button', ...rest }) => (
  <button type={type} className={`${buttonClass(variant, size)} ${className}`} {...rest} />
);

/** A round icon-only control with a label for screen readers. 44px on touch screens. */
export const IconButton: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }> = ({ label, className = '', children, ...rest }) => (
  <button type="button" aria-label={label} title={label} className={`w-10 h-10 coarse:w-11 coarse:h-11 inline-flex items-center justify-center rounded-full text-ink-2 hover:text-ink hover:bg-ink/[0.06] transition-colors disabled:opacity-40 ${className}`} {...rest}>
    {children}
  </button>
);

/** A choice that stays selected (aria-pressed). Used for occasions, styles, colours, sizes, filters. */
export const Chip: React.FC<{ selected: boolean; onClick: () => void; children: React.ReactNode; className?: string; disabled?: boolean }> = ({ selected, onClick, children, className = '', disabled }) => (
  <button type="button" aria-pressed={selected} onClick={onClick} disabled={disabled}
    className={`inline-flex items-center gap-2 min-h-10 coarse:min-h-11 px-4 rounded-ctl border text-sm transition-colors duration-150 disabled:opacity-45 ${selected ? 'bg-ink text-bg border-ink' : 'bg-transparent text-ink-2 border-ink/20 hover:border-ink hover:text-ink'} ${className}`}>
    {children}
  </button>
);

export const fieldClass = 'w-full h-12 px-4 rounded-ctl bg-surface border border-line text-ink placeholder:text-ink-3 transition-colors focus:outline-none focus-visible:outline-none focus:border-ink focus:ring-1 focus:ring-ink disabled:opacity-60 aria-[invalid=true]:border-danger aria-[invalid=true]:ring-danger/30';

/** Label, control and an error or hint underneath, wired with aria-describedby. */
export const Field: React.FC<{ label: string; hint?: string; error?: string | null; optional?: boolean; children: (props: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean }) => React.ReactNode }> = ({ label, hint, error, optional, children }) => {
  const id = useId();
  const note = error || hint ? `${id}-note` : undefined;
  return (
    <div>
      <div className="flex items-baseline justify-between mb-2">
        <label htmlFor={id} className="text-sm font-medium text-ink">{label}</label>
        {optional && <span className="text-ink-3 text-xs">Optional</span>}
      </div>
      {children({ id, 'aria-describedby': note, 'aria-invalid': !!error || undefined })}
      {error
        ? <p id={note} className="mt-2 flex items-start gap-1.5 text-xs text-danger"><AlertIcon className="mt-px h-3.5 w-3.5 shrink-0" />{error}</p>
        : hint && <p id={note} className="mt-2 text-xs text-ink-3">{hint}</p>}
    </div>
  );
};

/** Accessible on/off switch. */
export const Switch: React.FC<{ checked: boolean; onChange: (v: boolean) => void; label: string; description?: string; disabled?: boolean }> = ({ checked, onChange, label, description, disabled }) => (
  <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} disabled={disabled}
    className="w-full flex items-center justify-between gap-4 text-left py-3 border-y border-line hover:border-ink/40 transition-colors disabled:opacity-50">
    <span>
      <span className="block text-sm font-medium">{label}</span>
      {description && <span className="block text-xs text-ink-3 mt-0.5">{description}</span>}
    </span>
    <span className={`relative shrink-0 w-11 h-6 rounded-full border transition-colors ${checked ? 'bg-ink border-ink' : 'bg-transparent border-ink/30'}`}>
      <span className={`absolute top-[3px] left-[3px] w-4 h-4 rounded-full transition-transform duration-200 ease-out ${checked ? 'translate-x-5 bg-bg' : 'bg-ink/60'}`} />
    </span>
  </button>
);

/** A product photo on its warm tile. Catalogue photos are 240x320 with white backgrounds. */
export const ProductImage: React.FC<{ src: string; alt: string; className?: string; contain?: boolean; eager?: boolean }> = ({ src, alt, className = '', contain = true, eager }) => (
  <div className={`bg-tile overflow-hidden ${className}`}>
    <img src={src} alt={alt} width={240} height={320} loading={eager ? 'eager' : 'lazy'} decoding="async"
      className={`w-full h-full product ${contain ? 'object-contain' : 'object-cover'}`} />
  </div>
);

// ---------------------------------------------------------------- Editorial photography

type Shot = { slug: string; widths: number[]; jpg: number; w: number; h: number };
/** The bundled editorial photos (public/editorial). Credits in README and DATASET.md. */
export const SHOTS = {
  hero: { slug: 'hero-street', widths: [800, 1600, 2200], jpg: 1200, w: 3779, h: 2524 },
  saree: { slug: 'saree', widths: [640, 1200], jpg: 1200, w: 1920, h: 2634 },
  night: { slug: 'night-city', widths: [640, 1200], jpg: 1200, w: 1920, h: 2876 },
  rail: { slug: 'studio-rail', widths: [800, 1600], jpg: 1200, w: 1920, h: 1054 },
  lace: { slug: 'lace-detail', widths: [640, 1000], jpg: 1000, w: 1920, h: 1278 },
  atelier: { slug: 'atelier-jacket', widths: [640, 1000], jpg: 1000, w: 1920, h: 2885 },
} satisfies Record<string, Shot>;

const base = `${import.meta.env?.BASE_URL ?? '/'}editorial/`;
const srcset = (s: Shot, ext: string) => s.widths.map(w => `${base}${s.slug}-${w}.${ext} ${w}w`).join(', ');

/**
 * An editorial photo: AVIF, then WebP, then JPEG, with responsive widths, lazy by default, and a soft reveal
 * (a clip from the bottom) the first time it scrolls into view.
 */
export const EditorialImage: React.FC<{ shot: Shot; alt: string; sizes: string; className?: string; imgClassName?: string; eager?: boolean; reveal?: boolean }> = ({ shot, alt, sizes, className = '', imgClassName = '', eager, reveal = true }) => {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true, margin: '0px 0px -10% 0px' });
  return (
    <div ref={ref} className={`relative overflow-hidden bg-sunk ${className}`}>
      <motion.picture className="block w-full h-full" initial={reveal ? { clipPath: 'inset(0 0 100% 0)' } : false}
        animate={!reveal || seen ? { clipPath: 'inset(0 0 0% 0)' } : undefined} transition={{ duration: dur.reveal, ease: ease.inOut }}>
        <source type="image/avif" srcSet={srcset(shot, 'avif')} sizes={sizes} />
        <source type="image/webp" srcSet={srcset(shot, 'webp')} sizes={sizes} />
        <img src={`${base}${shot.slug}-${shot.jpg}.jpg`} alt={alt} width={shot.w} height={shot.h} loading={eager ? 'eager' : 'lazy'} decoding="async"
          {...(eager ? { fetchpriority: 'high' } : {})} className={`w-full h-full object-cover ${imgClassName}`} />
      </motion.picture>
    </div>
  );
};

// ---------------------------------------------------------------- Headings and sections

export const PageHeader: React.FC<{ title: string; intro?: React.ReactNode; actions?: React.ReactNode }> = ({ title, intro, actions }) => (
  <header className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between mb-10 md:mb-14 pb-6 border-b border-line">
    <div className="max-w-3xl">
      <h1 className="display text-4xl md:text-5xl lg:text-6xl display-tight">{title}</h1>
      {intro && <p className="mt-4 text-ink-2 text-base md:text-lg max-w-2xl">{intro}</p>}
    </div>
    {actions && <div className="flex flex-wrap gap-2 shrink-0">{actions}</div>}
  </header>
);

/** A section heading: serif title, an optional line of context, and an optional action at the far end. */
export const SectionHead: React.FC<{ id?: string; title: string; note?: React.ReactNode; action?: React.ReactNode; className?: string }> = ({ id, title, note, action, className = '' }) => (
  <div className={`flex items-end justify-between gap-4 mb-6 ${className}`}>
    <div className="min-w-0">
      <h2 id={id} className="display text-2xl md:text-3xl">{title}</h2>
      {note && <p className="text-sm text-ink-3 mt-1.5 max-w-xl">{note}</p>}
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);

/** A horizontal, swipeable list. Children are the slides; widths are set by the caller. */
export const Rail: React.FC<{ label: string; children: React.ReactNode; className?: string }> = ({ label, children, className = '' }) => (
  <ul aria-label={label} tabIndex={0} className={`rail gap-4 md:gap-6 -mx-5 px-5 sm:-mx-8 sm:px-8 scroll-px-5 sm:scroll-px-8 pb-2 focus-visible:outline-offset-[-2px] ${className}`}>{children}</ul>
);

export const Skeleton: React.FC<{ className?: string }> = ({ className = '' }) => <div className={`skeleton rounded-ctl ${className}`} aria-hidden="true" />;

export const ErrorNote: React.FC<{ title?: string; children: React.ReactNode; action?: React.ReactNode }> = ({ title, children, action }) => (
  <div role="alert" className="flex gap-3 border-y border-danger/30 bg-danger-soft/60 text-ink px-4 py-4">
    <AlertIcon className="w-5 h-5 shrink-0 text-danger mt-0.5" />
    <div className="flex-1 text-sm">
      {title && <p className="font-medium mb-0.5">{title}</p>}
      <p className="text-ink-2">{children}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  </div>
);

/** An empty screen as an invitation: serif line, plain directions, the one action that fills it. */
export const EmptyState: React.FC<{ icon?: React.ReactNode; title: string; children: React.ReactNode; action?: React.ReactNode; aside?: React.ReactNode }> = ({ icon, title, children, action, aside }) => (
  <div className={`grid gap-8 border-t border-line pt-10 pb-6 ${aside ? 'md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center' : ''}`}>
    <div className="max-w-md">
      {icon && <div className="text-ink-3 mb-5 [&_svg]:w-6 [&_svg]:h-6" aria-hidden="true">{icon}</div>}
      <h2 className="display text-3xl md:text-4xl">{title}</h2>
      <p className="text-ink-2 mt-3">{children}</p>
      {action && <div className="mt-7">{action}</div>}
    </div>
    {aside}
  </div>
);

export const Card: React.FC<{ className?: string; children: React.ReactNode; as?: 'section' | 'div' | 'article' } & React.HTMLAttributes<HTMLElement>> = ({ className = '', children, as: Tag = 'section', ...rest }) => (
  <Tag className={`rounded-card bg-surface border border-line ${className}`} {...rest}>{children}</Tag>
);

/** After a link to another site: "(opens in a new tab)" for screen readers, or a visible "(needs internet)" when offline. */
export const WebLinkNote: React.FC = () => (useOnline()
  ? <span className="sr-only"> (opens in a new tab)</span>
  : <span className="font-normal no-underline text-ink-3"> (needs internet)</span>);

/** The honest note under every shop link. */
export const ShopNote: React.FC<{ className?: string }> = ({ className = '' }) => (
  <p className={`text-xs text-ink-3 ${className}`}>
    Pieces come from a sample of Myntra listings (2011 to 2017). "Search on Myntra" opens a search for similar items on the web (it needs a connection); the exact piece may no longer be sold.
  </p>
);

/** Where a price would be: the sample catalogue has none, so say so instead of inventing one. */
export const PriceNote: React.FC<{ className?: string; what?: string }> = ({ className = '', what = 'Prices' }) => (
  <p className={`flex items-baseline gap-3 text-sm text-ink-2 border-t border-line pt-3 ${className}`}>
    <span className="text-lg text-ink-3" aria-hidden="true">—</span>
    <span>{what} aren't available for this sample catalogue.</span>
  </p>
);

// ---------------------------------------------------------------- Dialogs and drawers

/** "Are you sure?" on a native <dialog>: focus stays inside, Escape or the backdrop cancels. */
export const ConfirmDialog: React.FC<{ title: string; children: React.ReactNode; confirmLabel: string; danger?: boolean; busy?: boolean;
  onConfirm: () => void; onClose: () => void }> = ({ title, children, confirmLabel, danger, busy, onConfirm, onClose }) => {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} onClose={onClose} onClick={e => { if (e.target === ref.current && !busy) onClose(); }} aria-labelledby="confirm-title"
      className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-card bg-surface text-ink p-0 shadow-pop backdrop:bg-ink/40">
      <motion.div className="p-7" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: dur.base, ease: ease.out }}>
        <h2 id="confirm-title" className="display text-2xl">{title}</h2>
        <div className="text-sm text-ink-2 mt-3 space-y-2">{children}</div>
        <div className="flex gap-3 mt-7">
          <Button variant="secondary" className="flex-1" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant={danger ? 'danger' : 'primary'} className="flex-1" onClick={onConfirm} disabled={busy}>{busy ? 'Working…' : confirmLabel}</Button>
        </div>
      </motion.div>
    </dialog>
  );
};

/**
 * A drawer on a native <dialog> (focus trapped, Escape closes): from the right on wide screens, from the bottom on
 * phones. Used for mobile filters, the outfit comparison and FusionBot history.
 */
export const Drawer: React.FC<{ title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean }> = ({ title, onClose, children, footer, wide }) => {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const [phone] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches);
  // Focus the heading, not the Close button: screen readers announce the drawer's title and no focus ring flashes on open.
  // Tab still reaches Close first, and the dialog keeps focus trapped.
  useEffect(() => { ref.current?.showModal(); heading.current?.focus(); }, []);
  return (
    <dialog ref={ref} onClose={onClose} onClick={e => { if (e.target === ref.current) onClose(); }} aria-labelledby={id}
      className={`p-0 m-0 bg-transparent max-w-none max-h-none backdrop:bg-ink/35 ${phone ? 'mt-auto w-full' : `ml-auto h-full ${wide ? 'w-[min(72rem,100vw)]' : 'w-[min(28rem,100vw)]'}`}`}>
      <motion.div className={`bg-surface text-ink flex flex-col shadow-pop ${phone ? 'max-h-[88dvh] rounded-t-[10px]' : 'h-dvh'}`}
        initial={{ transform: phone ? 'translateY(100%)' : 'translateX(100%)' }} animate={{ transform: 'translate(0, 0)' }}
        transition={{ duration: dur.slow, ease: ease.drawer }}>
        <div className="flex items-center justify-between gap-4 px-6 h-16 border-b border-line shrink-0">
          <h2 id={id} ref={heading} tabIndex={-1} className="display text-xl outline-none">{title}</h2>
          <IconButton label="Close" onClick={onClose}><CloseIcon /></IconButton>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-6 overscroll-contain">{children}</div>
        {footer && <div className="px-6 py-4 border-t border-line shrink-0 pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</div>}
      </motion.div>
    </dialog>
  );
};

/** A skeleton the shape of a look card, while the engine ranks. */
export const LookPlaceholder: React.FC<{ className?: string }> = ({ className = 'aspect-[4/5]' }) => (
  <div aria-hidden="true"><div className={`skeleton ${className}`} /><div className="skeleton h-4 w-2/3 mt-3" /></div>
);
