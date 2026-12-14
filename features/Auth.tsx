import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { createUser, loginUser, continueAsGuest, AuthError, EMAIL_RE } from '../services/dbService';
import { ApiError, server, serverReachable } from '../services/api';
import { openServerAccount } from '../services/serverSync';
import { CATALOG, pieceFromCatalog } from '../services/styleEngine';
import { useTheme } from '../contexts/ThemeContext';
import { Wordmark } from '../components/Sidebar';
import { Button, Field, ErrorNote, fieldClass, buttonClass } from '../components/ui';
import { ArrowLeftIcon, EyeIcon, EyeOffIcon, MoonIcon, SunIcon } from '../components/Icons';

// A lookbook wall of nine hand-picked catalogue photos, alternating the women's and men's lines.
const WALL_IDS = [8483, 31729, 10289, 30777, 30709, 16196, 7304, 9810, 26991];
const WALL = WALL_IDS.map(id => CATALOG.find(i => i.image === `catalog/${id}.jpg`)).filter(i => !!i).map(i => ({ src: pieceFromCatalog(i).image, alt: i.name }));

const ThemeButton: React.FC = () => {
  const { theme, toggleTheme } = useTheme();
  return (
    <button onClick={toggleTheme} aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
      className="w-10 h-10 flex items-center justify-center rounded-full text-ink-2 hover:bg-sunk transition-colors">
      {theme === 'light' ? <MoonIcon /> : <SunIcon />}
    </button>
  );
};

/** The photo wall: a full grid of sharp catalogue photos on the shared grey tile. */
const LookbookWall: React.FC<{ className?: string; count?: number }> = ({ className = '', count = 9 }) => (
  <div className={`grid grid-cols-3 gap-3 ${className}`} aria-hidden="true">
    {WALL.slice(0, count).map(w => (
      <div key={w.src} className="bg-tile rounded-card overflow-hidden aspect-[3/4] p-2">
        <img src={w.src} alt="" width={240} height={320} decoding="async" className="w-full h-full object-contain product" />
      </div>
    ))}
  </div>
);

/** Whether the account server answers: null while checking. Without it, accounts live on this device only. */
export function useServerReachable(): boolean | null {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => { let live = true; serverReachable().then(r => { if (live) setOk(r); }); return () => { live = false; }; }, []);
  return ok;
}

const DeviceOnlyNote: React.FC<{ online: boolean | null }> = ({ online }) => (
  <p className="mt-6 text-xs text-ink-3">{online
    ? 'Your account is kept on our server, so your looks, wardrobe and answers sync across your devices.'
    : online === false ? "This device only: the account server can't be reached, so this account is saved in this browser." : '\u00a0'}</p>
);

const Frame: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="min-h-full flex flex-col lg:flex-row">
    <div className="flex-1 flex flex-col px-5 sm:px-10 lg:px-16 py-6">
      <div className="flex items-center justify-between"><Wordmark /><ThemeButton /></div>
      <main id="main" className="flex-1 flex flex-col justify-center py-10 w-full max-w-md mx-auto lg:mx-0 lg:max-w-lg">{children}</main>
    </div>
    <div className="hidden lg:flex w-[46%] max-w-[720px] bg-surface border-l border-line items-center justify-center p-12 overflow-hidden">
      <LookbookWall className="w-full max-w-[520px]" />
    </div>
  </div>
);

const STEPS = [
  ['Tell us your taste', 'A few quick taps: what you shop for, colours you like, where you dress up.'],
  ['Get looks for your day', 'Pick a mood or an occasion and get a full outfit from real catalogue pieces.'],
  ['Add your own clothes', 'Snap your wardrobe and we style what you already own first.'],
];

const Welcome: React.FC = () => {
  const online = useServerReachable();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const guest = async () => {
    setBusy(true);
    setError(null);
    try { await continueAsGuest(); } catch (e) { console.error(e); setError("Couldn't open a guest session. Check that this browser allows site storage, then try again."); setBusy(false); }
  };
  return (
    <Frame>
      <LookbookWall className="lg:hidden mb-10" count={3} />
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
      <p className="mt-8 text-xs text-ink-3">{online ? 'Accounts are kept on our server and sync across your devices. As a guest, everything stays in this browser.'
        : 'This device only: your account, answers and photos are saved in this browser on this device.'}</p>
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
  const online = useServerReachable();
  const minPassword = online ? 8 : 6; // server accounts ask for 8

  const check = (): Errors => {
    const e: Errors = {};
    if (signup && !/^[\w.\- ]{2,30}$/.test(name.trim())) e.name = name.trim() ? 'Use 2 to 30 letters, numbers, spaces, dots or dashes.' : 'Enter a display name.';
    if (signup && !EMAIL_RE.test(email.trim())) e.email = email.trim() ? 'Enter an email like name@example.com.' : 'Enter your email.';
    if (!signup && !email.trim()) e.email = 'Enter your email.';
    if (signup && password.length < minPassword) e.password = password ? `Use at least ${minPassword} characters.` : 'Choose a password.';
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
      if (online && signup) await openServerAccount((await server.signup(email.trim(), name.trim(), password)).user);
      else if (online) {
        try {
          await openServerAccount((await server.login(email.trim(), password)).user);
        } catch (err) {
          // Not a server account: it may be an account made on this device before, which still signs in here.
          if (!(err instanceof ApiError && err.code === 'invalid_credentials')) throw err;
          try { await loginUser(email, password); } catch { throw err; }
        }
      } else if (signup) await createUser(name, password, email);
      else await loginUser(email, password);
      navigate(signup ? '/onboarding' : '/', { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        const fields = err.details as { path: string; message: string }[] | undefined;
        const field = err.code === 'email_taken' ? 'email' : err.code === 'validation_error' ? (['email', 'password', 'username'].find(f => fields?.some(d => d.path.includes(f))) ?? 'form') : 'form';
        setErrors({ [field === 'username' ? 'name' : field]: err.code === 'validation_error' ? fields?.[0]?.message ?? err.message : err.message });
      } else if (err instanceof AuthError) {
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
        <Field label="Password" hint={signup ? `At least ${minPassword} characters.` : undefined} error={errors.password}>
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
        <Button type="submit" size="lg" className="w-full" disabled={busy || online === null}>{busy ? (signup ? 'Creating account…' : 'Logging in…') : signup ? 'Create account' : 'Log in'}</Button>
      </form>
      <p className="mt-6 text-sm text-ink-2">
        {signup ? 'Already have an account?' : 'New here?'}{' '}
        <Link to={signup ? '/login' : '/signup'} className="font-semibold text-accent hover:underline">{signup ? 'Log in' : 'Create an account'}</Link>
        {!signup && online && <>{' · '}<Link to="/forgot" className="font-semibold text-accent hover:underline">Forgot password?</Link></>}
      </p>
      <DeviceOnlyNote online={online} />
    </Frame>
  );
};

const BackLink: React.FC<{ to?: string }> = ({ to = '/login' }) => (
  <Link to={to} className="self-start -ml-2 mb-8 inline-flex items-center gap-1.5 h-9 px-2 rounded-ctl text-sm font-semibold text-ink-2 hover:text-ink hover:bg-sunk">
    <ArrowLeftIcon className="w-4 h-4" />Back
  </Link>
);

/** Asks the server to email a reset link. Says plainly when the server has no email set up. */
const Forgot: React.FC = () => {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<boolean | null>(null); // true: sent (if the account exists); false: email isn't set up
  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!EMAIL_RE.test(email.trim())) { setError('Enter an email like name@example.com.'); return; }
    setBusy(true);
    setError(null);
    try { setDone((await server.forgot(email.trim())).emailConfigured); }
    catch (e) { setError(e instanceof ApiError && e.status ? e.message : "Can't reach the account server. Password reset needs a connection."); }
    finally { setBusy(false); }
  };
  return (
    <Frame>
      <BackLink />
      <h1 className="display text-3xl sm:text-4xl">Reset your password</h1>
      {done === true ? <p className="mt-4 text-ink-2" role="status">If there is an account for {email.trim()}, a reset link is on its way. It works once and expires in an hour.</p>
        : done === false ? <div className="mt-6" role="status"><ErrorNote>The reset email can't be sent: email isn't set up on this server. Ask whoever runs it to configure SMTP.</ErrorNote></div>
        : (
          <form onSubmit={submit} noValidate className="mt-8 space-y-5">
            <p className="text-ink-2">We'll email you a link to choose a new one. This works for server accounts; accounts kept only on this device can't be reset.</p>
            {error && <ErrorNote>{error}</ErrorNote>}
            <Field label="Email">
              {p => <input {...p} type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" autoCapitalize="none" spellCheck={false} className={fieldClass} />}
            </Field>
            <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</Button>
          </form>
        )}
    </Frame>
  );
};

/** The page the emailed link opens: choose a new password. Every device is signed out afterwards. */
const ResetPassword: React.FC = () => {
  const token = new URLSearchParams(useLocation().search).get('token') ?? '';
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (password.length < 8) { setError('Use at least 8 characters.'); return; }
    setBusy(true);
    setError(null);
    try { await server.reset(token, password); setDone(true); }
    catch (e) { setError(e instanceof ApiError && e.status ? e.message : "Can't reach the account server. Try again when you're online."); }
    finally { setBusy(false); }
  };
  return (
    <Frame>
      <BackLink />
      <h1 className="display text-3xl sm:text-4xl">Choose a new password</h1>
      {done ? (
        <div className="mt-4 space-y-4" role="status">
          <p className="text-ink-2">Your password is changed and every device was signed out. Log in with the new password.</p>
          <Link to="/login" className={buttonClass('primary', 'lg')}>Log in</Link>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="mt-8 space-y-5">
          {error && <ErrorNote>{error}</ErrorNote>}
          <Field label="New password" hint="At least 8 characters.">
            {p => <input {...p} type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" className={fieldClass} />}
          </Field>
          <Button type="submit" size="lg" className="w-full" disabled={busy || !token}>{busy ? 'Saving…' : 'Save new password'}</Button>
        </form>
      )}
    </Frame>
  );
};

const VerifyEmail: React.FC = () => {
  const token = new URLSearchParams(useLocation().search).get('token') ?? '';
  const [state, setState] = useState<'busy' | 'ok' | string>('busy');
  useEffect(() => { server.verifyEmail(token).then(() => setState('ok'), e => setState(e instanceof Error ? e.message : 'That link did not work.')); }, [token]);
  return (
    <Frame>
      <BackLink to="/" />
      <h1 className="display text-3xl sm:text-4xl">Confirm your email</h1>
      <p className="mt-4 text-ink-2" role="status">{state === 'busy' ? 'Checking the link…' : state === 'ok' ? 'Thanks, your email is confirmed.' : state}</p>
    </Frame>
  );
};

/** Signed-out screens: welcome at /, sign up at /signup, log in at /login, password reset at /forgot and /reset-password. */
export const Auth: React.FC = () => {
  const { pathname } = useLocation();
  if (pathname.startsWith('/forgot')) return <Forgot />;
  if (pathname.startsWith('/reset-password')) return <ResetPassword />;
  if (pathname.startsWith('/verify-email')) return <VerifyEmail />;
  if (pathname.startsWith('/signup')) return <AuthForm key="signup" mode="signup" />;
  if (pathname.startsWith('/login')) return <AuthForm key="login" mode="login" />;
  return <Welcome />;
};
