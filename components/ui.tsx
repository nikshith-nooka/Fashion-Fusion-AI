// Shared building blocks so every screen uses the same buttons, fields, chips, photos and states.
import React, { useId } from 'react';
import { AlertIcon } from './Icons';
import { useOnline } from '../contexts/usePwa';

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; size?: 'md' | 'lg' | 'sm' };

const VARIANTS = {
  primary: 'bg-accent text-on-accent hover:bg-accent/90 shadow-lift',
  secondary: 'bg-surface text-ink border border-line hover:border-ink-3',
  ghost: 'text-ink-2 hover:text-ink hover:bg-sunk',
  danger: 'bg-surface text-danger border border-line hover:border-danger',
};
const SIZES = { sm: 'h-9 px-3.5 text-sm', md: 'h-11 px-5 text-[0.9375rem]', lg: 'h-12 px-6 text-base' };

export const buttonClass = (variant: keyof typeof VARIANTS = 'primary', size: keyof typeof SIZES = 'md') =>
  `inline-flex items-center justify-center gap-2 rounded-ctl font-semibold whitespace-nowrap transition-[background-color,border-color,color,transform] duration-150 ease-out active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none ${VARIANTS[variant]} ${SIZES[size]}`;

export const Button: React.FC<ButtonProps> = ({ variant = 'primary', size = 'md', className = '', type = 'button', ...rest }) => (
  <button type={type} className={`${buttonClass(variant, size)} ${className}`} {...rest} />
);

/** A choice that stays selected (aria-pressed). Used for occasions, styles, colours, sizes. */
export const Chip: React.FC<{ selected: boolean; onClick: () => void; children: React.ReactNode; className?: string; disabled?: boolean }> = ({ selected, onClick, children, className = '', disabled }) => (
  <button type="button" aria-pressed={selected} onClick={onClick} disabled={disabled}
    className={`inline-flex items-center gap-2 min-h-10 px-3.5 rounded-full border text-sm font-medium transition-colors duration-150 disabled:opacity-50 ${selected ? 'bg-ink text-bg border-ink' : 'bg-surface text-ink-2 border-line hover:border-ink-3 hover:text-ink'} ${className}`}>
    {children}
  </button>
);

export const fieldClass = 'w-full h-11 px-3.5 rounded-ctl bg-surface border border-line text-ink placeholder:text-ink-3 transition-colors focus:outline-none focus-visible:outline-none focus:border-accent focus:ring-2 focus:ring-accent/25 disabled:opacity-60 aria-[invalid=true]:border-danger aria-[invalid=true]:ring-danger/20';

/** Label, control and an error or hint underneath, wired with aria-describedby. */
export const Field: React.FC<{ label: string; hint?: string; error?: string | null; optional?: boolean; children: (props: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean }) => React.ReactNode }> = ({ label, hint, error, optional, children }) => {
  const id = useId();
  const note = error || hint ? `${id}-note` : undefined;
  return (
    <div>
      <div className="flex items-baseline justify-between mb-1.5">
        <label htmlFor={id} className="text-sm font-semibold text-ink">{label}</label>
        {optional && <span className="text-ink-3 text-xs">Optional</span>}
      </div>
      {children({ id, 'aria-describedby': note, 'aria-invalid': !!error || undefined })}
      {(error || hint) && <p id={note} className={`mt-1.5 text-xs ${error ? 'text-danger' : 'text-ink-3'}`}>{error || hint}</p>}
    </div>
  );
};

/** Accessible on/off switch. */
export const Switch: React.FC<{ checked: boolean; onChange: (v: boolean) => void; label: string; description?: string; disabled?: boolean }> = ({ checked, onChange, label, description, disabled }) => (
  <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} disabled={disabled}
    className="w-full flex items-center justify-between gap-4 text-left rounded-ctl border border-line bg-surface px-4 py-3 hover:border-ink-3 transition-colors disabled:opacity-50">
    <span>
      <span className="block text-sm font-semibold">{label}</span>
      {description && <span className="block text-xs text-ink-3 mt-0.5">{description}</span>}
    </span>
    <span className={`relative shrink-0 w-11 h-6 rounded-full transition-colors ${checked ? 'bg-accent' : 'bg-line'}`}>
      <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-surface shadow-lift transition-transform duration-200 ease-out ${checked ? 'translate-x-5' : ''}`} />
    </span>
  </button>
);

/** A product photo on its tile. Catalogue photos are 240x320 with white backgrounds. */
export const ProductImage: React.FC<{ src: string; alt: string; className?: string; contain?: boolean; eager?: boolean }> = ({ src, alt, className = '', contain = true, eager }) => (
  <div className={`bg-tile overflow-hidden ${className}`}>
    <img src={src} alt={alt} width={240} height={320} loading={eager ? 'eager' : 'lazy'} decoding="async"
      className={`w-full h-full product ${contain ? 'object-contain' : 'object-cover'}`} />
  </div>
);

export const Skeleton: React.FC<{ className?: string }> = ({ className = '' }) => <div className={`skeleton rounded-ctl ${className}`} aria-hidden="true" />;

export const PageHeader: React.FC<{ title: string; intro?: React.ReactNode; actions?: React.ReactNode }> = ({ title, intro, actions }) => (
  <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between mb-8">
    <div className="max-w-2xl">
      <h1 className="display text-3xl md:text-4xl">{title}</h1>
      {intro && <p className="mt-2 text-ink-2 text-base md:text-lg">{intro}</p>}
    </div>
    {actions && <div className="flex gap-2 shrink-0">{actions}</div>}
  </header>
);

export const ErrorNote: React.FC<{ title?: string; children: React.ReactNode; action?: React.ReactNode }> = ({ title, children, action }) => (
  <div role="alert" className="flex gap-3 rounded-card bg-danger-soft text-ink p-4">
    <AlertIcon className="w-5 h-5 shrink-0 text-danger mt-0.5" />
    <div className="flex-1 text-sm">
      {title && <p className="font-semibold mb-0.5">{title}</p>}
      <p className="text-ink-2">{children}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  </div>
);

export const EmptyState: React.FC<{ icon: React.ReactNode; title: string; children: React.ReactNode; action?: React.ReactNode }> = ({ icon, title, children, action }) => (
  <div className="flex flex-col items-center text-center rounded-card border border-dashed border-line px-6 py-14">
    <div className="w-12 h-12 rounded-full bg-accent-soft text-accent flex items-center justify-center mb-4">{icon}</div>
    <h2 className="text-lg font-semibold">{title}</h2>
    <p className="text-ink-2 text-sm mt-1 max-w-sm">{children}</p>
    {action && <div className="mt-5">{action}</div>}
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

/** "Are you sure?" on a native <dialog>: focus stays inside, Escape or the backdrop cancels. */
export const ConfirmDialog: React.FC<{ title: string; children: React.ReactNode; confirmLabel: string; danger?: boolean; busy?: boolean;
  onConfirm: () => void; onClose: () => void }> = ({ title, children, confirmLabel, danger, busy, onConfirm, onClose }) => {
  const ref = React.useRef<HTMLDialogElement>(null);
  React.useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} onClose={onClose} onClick={e => { if (e.target === ref.current && !busy) onClose(); }} aria-labelledby="confirm-title"
      className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-card bg-surface text-ink p-0 shadow-pop backdrop:bg-ink/40">
      <div className="p-6">
        <h2 id="confirm-title" className="text-lg font-semibold">{title}</h2>
        <div className="text-sm text-ink-2 mt-2 space-y-2">{children}</div>
        <div className="flex gap-3 mt-6">
          <Button variant="secondary" className="flex-1" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant={danger ? 'danger' : 'primary'} className="flex-1" onClick={onConfirm} disabled={busy}>{busy ? 'Working…' : confirmLabel}</Button>
        </div>
      </div>
    </dialog>
  );
};
