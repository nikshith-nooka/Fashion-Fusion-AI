import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { createUser, loginUser, continueAsGuest, AuthError, EMAIL_RE } from '../services/dbService';
import { CATALOG, pieceFromCatalog } from '../services/styleEngine';
import { useTheme } from '../contexts/ThemeContext';
import { Wordmark } from '../components/Sidebar';
import { Button, Field, ErrorNote, fieldClass, buttonClass } from '../components/ui';
import { ArrowLeftIcon, EyeIcon, EyeOffIcon, MoonIcon, SunIcon } from '../components/Icons';

// A lookbook wall from the catalogue: one piece of each kind, across both lines.
const WALL_TYPES = ['Dress', 'Blazer', 'Sports Shoes', 'Kurta', 'Handbag', 'Jacket', 'Heels', 'Sunglasses', 'Jeans'];
const WALL = WALL_TYPES.map(t => CATALOG.find(i => i.type === t)!).filter(Boolean).map(i => ({ src: pieceFromCatalog(i).image, alt: i.name }));

const ThemeButton: React.FC = () => {
  const { theme, toggleTheme } = useTheme();
  return (
    <button onClick={toggleTheme} aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
      className="w-10 h-10 flex items-center justify-center rounded-full text-ink-2 hover:bg-sunk transition-colors">
      {theme === 'light' ? <MoonIcon /> : <SunIcon />}
    </button>
  );
};

/** The photo wall: the one animated moment, tiles settling in from a slight blur. */
const LookbookWall: React.FC<{ className?: string; count?: number }> = ({ className = '', count = 9 }) => (
  <div className={`grid grid-cols-3 gap-3 ${className}`} aria-hidden="true">
    {WALL.slice(0, count).map((w, i) => (
      <motion.div key={w.src} className={`bg-tile rounded-card overflow-hidden aspect-[3/4] ${i % 3 === 1 ? 'translate-y-6' : ''}`}
        initial={{ opacity: 0, filter: 'blur(8px)' }} animate={{ opacity: 1, filter: 'blur(0px)' }}
        transition={{ duration: 0.7, delay: 0.05 * i, ease: [0.22, 1, 0.36, 1] }}>
        <img src={w.src} alt="" width={240} height={320} className="w-full h-full object-contain product" />
      </motion.div>
    ))}
  </div>
);

const Frame: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="min-h-full flex flex-col lg:flex-row">
    <div className="flex-1 flex flex-col px-5 sm:px-10 lg:px-16 py-6">
      <div className="flex items-center justify-between"><Wordmark /><ThemeButton /></div>
      <main id="main" className="flex-1 flex flex-col justify-center py-10 w-full max-w-md mx-auto lg:mx-0 lg:max-w-lg">{children}</main>
    </div>
    <div className="hidden lg:flex w-[46%] max-w-[720px] bg-surface border-l border-line items-center justify-center p-12 overflow-hidden">
      <LookbookWall className="w-full max-w-[520px] -mt-6" />
    </div>
  </div>
);

const STEPS = [
  ['Tell us your taste', 'A few quick taps: what you shop for, colours you like, where you dress up.'],
  ['Get looks for your day', 'Pick a mood or an occasion and get a full outfit from real catalogue pieces.'],
  ['Add your own clothes', 'Snap your wardrobe and we style what you already own first.'],
];

const Welcome: React.FC = () => {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const guest = async () => {
    setBusy(true);
    setError(null);
    try { await continueAsGuest(); } catch (e) { console.error(e); setError("Couldn't open a guest session. Check that this browser allows site storage, then try again."); setBusy(false); }
  };
  return (
    <Frame>
      <LookbookWall className="lg:hidden mb-10 max-w-xs" count={3} />
      <h1 className="display text-4xl sm:text-5xl">Outfits for your day, from real clothes.</h1>
      <p className="mt-4 text-lg text-ink-2 max-w-md">Tell us what you like and where you're going. We put together looks from real catalogue pieces and the clothes you already own.</p>
      <div className="mt-8 flex flex-col sm:flex-row gap-3">
        <Link to="/signup" className={buttonClass('primary', 'lg')}>Create account</Link>
        <Link to="/login" className={buttonClass('secondary', 'lg')}>Log in</Link>
      </div>
      <button onClick={guest} disabled={busy} className="mt-5 self-center sm:self-start text-sm font-semibold text-accent hover:underline disabled:opacity-50">
        {busy ? 'Opening…' : 'Continue as guest'}
      </button>
      {error && <div className="mt-4"><ErrorNote>{error}</ErrorNote></div>}
      <ol className="mt-12 grid gap-5 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3 border-t border-line pt-8">
        {STEPS.map(([title, text], i) => (
          <li key={title} className="flex gap-3 sm:flex-col sm:gap-2 lg:flex-row xl:flex-col">
            <span className="num shrink-0 w-7 h-7 rounded-full bg-accent-soft text-accent text-sm font-semibold flex items-center justify-center">{i + 1}</span>
            <span><span className="block font-semibold text-sm">{title}</span><span className="block text-sm text-ink-3 mt-0.5">{text}</span></span>
          </li>
        ))}
      </ol>
      <p className="mt-8 text-xs text-ink-3">Your account, answers and photos are saved in this browser on this device.</p>
    </Frame>
  );
};

type Errors = Partial<Record<'name' | 'email' | 'password' | 'form', string>>;

const AuthForm: React.FC<{ mode: 'signup' | 'login' }> = ({ mode }) => {
  const signup = mode === 'signup';
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);

  const check = (): Errors => {
    const e: Errors = {};
    if (signup && !/^[\w.\- ]{2,30}$/.test(name.trim())) e.name = name.trim() ? 'Use 2 to 30 letters, numbers, spaces, dots or dashes.' : 'Enter a display name.';
    if (signup && !EMAIL_RE.test(email.trim())) e.email = email.trim() ? 'Enter an email like name@example.com.' : 'Enter your email.';
    if (!signup && !email.trim()) e.email = 'Enter your email.';
    if (signup && password.length < 6) e.password = password ? 'Use at least 6 characters.' : 'Choose a password.';
    if (!signup && !password) e.password = 'Enter your password.';
    return e;
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const e = check();
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      if (signup) await createUser(name, password, email);
      else await loginUser(email, password);
      navigate(signup ? '/onboarding' : '/', { replace: true });
    } catch (err) {
      if (err instanceof AuthError) {
        const field = ({ 'invalid-username': 'name', 'username-taken': 'name', 'invalid-email': 'email', 'email-taken': 'email', 'weak-password': 'password', 'invalid-credential': 'form' } as const)[err.code];
        setErrors({ [field]: err.message });
      } else {
        console.error(err);
        setErrors({ form: "Couldn't save to this browser's storage. Make sure site storage is allowed, then try again." });
      }
      setBusy(false);
    }
  };

  return (
    <Frame>
      <Link to="/" className="self-start -ml-2 mb-8 inline-flex items-center gap-1.5 h-9 px-2 rounded-ctl text-sm font-semibold text-ink-2 hover:text-ink hover:bg-sunk">
        <ArrowLeftIcon className="w-4 h-4" />Back
      </Link>
      <h1 className="display text-3xl sm:text-4xl">{signup ? 'Create your account' : 'Welcome back'}</h1>
      <p className="mt-2 text-ink-2">{signup ? 'It takes a minute. Next come a few optional questions so your looks fit you.' : 'Log in to your looks, wardrobe and answers.'}</p>
      <form onSubmit={submit} noValidate className="mt-8 space-y-5">
        {errors.form && <ErrorNote>{errors.form}</ErrorNote>}
        {signup && (
          <Field label="Display name" hint="What we call you in the app." error={errors.name}>
            {p => <input {...p} value={name} onChange={e => setName(e.target.value)} autoComplete="nickname" className={fieldClass} />}
          </Field>
        )}
        <Field label={signup ? 'Email' : 'Email or name'} error={errors.email} hint={signup ? 'You log in with this.' : 'Accounts made before email sign-in use their name.'}>
          {p => <input {...p} type={signup ? 'email' : 'text'} inputMode="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete={signup ? 'email' : 'username'} autoCapitalize="none" spellCheck={false} className={fieldClass} />}
        </Field>
        <Field label="Password" hint={signup ? 'At least 6 characters.' : undefined} error={errors.password}>
          {p => (
            <div className="relative">
              <input {...p} type={show ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} autoComplete={signup ? 'new-password' : 'current-password'} className={`${fieldClass} pr-12`} />
              <button type="button" onClick={() => setShow(s => !s)} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show}
                className="absolute right-1 top-1 w-9 h-9 flex items-center justify-center rounded-ctl text-ink-3 hover:text-ink">
                {show ? <EyeOffIcon /> : <EyeIcon />}
              </button>
            </div>
          )}
        </Field>
        <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? (signup ? 'Creating account…' : 'Logging in…') : signup ? 'Create account' : 'Log in'}</Button>
      </form>
      <p className="mt-6 text-sm text-ink-2">
        {signup ? 'Already have an account?' : 'New here?'}{' '}
        <Link to={signup ? '/login' : '/signup'} className="font-semibold text-accent hover:underline">{signup ? 'Log in' : 'Create an account'}</Link>
      </p>
    </Frame>
  );
};

/** Signed-out screens: welcome at /, sign up at /signup, log in at /login. */
export const Auth: React.FC = () => {
  const { pathname } = useLocation();
  if (pathname.startsWith('/signup')) return <AuthForm key="signup" mode="signup" />;
  if (pathname.startsWith('/login')) return <AuthForm key="login" mode="login" />;
  return <Welcome />;
};
