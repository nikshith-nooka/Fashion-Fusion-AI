// Profile > Account and sync: what kind of account this is, when it last synced and what is waiting, sign out of every device,
// and moving a guest or device account to a server account (its data is uploaded once).
import React, { useState } from 'react';
import { useProfile } from '../contexts/ProfileContext';
import { useLive } from '../contexts/useLive';
import { useToast } from '../components/Toast';
import { Button, Card, ConfirmDialog, ErrorNote, Field, fieldClass } from '../components/ui';
import { accountKind, db } from '../services/dbService';
import { ApiError, server } from '../services/api';
import { openServerAccount, signOutServer, syncNow, useSyncStatus } from '../services/serverSync';
import { useServerReachable } from './Auth';

const ago = (t: number) => {
  const s = Math.round((Date.now() - t) / 1000);
  return s < 60 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : new Date(t).toLocaleDateString();
};

const KIND_LABEL = { server: 'Server account: syncs across your devices', device: 'This device only', guest: 'Guest: this device only' };

/** Create or log in to a server account and move this account's data into it. */
const MoveDialog: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { uid, username } = useProfile();
  const toast = useToast();
  const [mode, setMode] = useState<'signup' | 'login'>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      const name = /^[\w.\- ]{2,30}$/.test(username) && username !== 'Guest' ? username : email.split('@')[0].replace(/[^\w.\- ]/g, '').slice(0, 30).padEnd(2, '_');
      const { user } = mode === 'signup' ? await server.signup(email.trim(), name, password) : await server.login(email.trim(), password);
      await openServerAccount(user, uid);
      toast('Moved to your server account. Uploading your data.');
    } catch (e) {
      setError(e instanceof ApiError ? (e.details as { message: string }[] | undefined)?.[0]?.message ?? e.message : "Couldn't move your data. Nothing was changed on the server; try again.");
      setBusy(false);
    }
  };
  return (
    <ConfirmDialog title="Move to a server account" confirmLabel={mode === 'signup' ? 'Create and move' : 'Log in and move'} busy={busy} onClose={onClose} onConfirm={go}>
      <p>Your profile, answers, wardrobe and photos, saved looks, wishlist and likes are uploaded once and then sync on every device you sign in on.
        {uid === 'guest' ? ' The guest profile on this device becomes this account.' : ' This device account becomes the server account; sign in with the server account from now on.'}</p>
      <div className="flex gap-2 pt-1">
        <Button size="sm" variant={mode === 'signup' ? 'primary' : 'secondary'} onClick={() => setMode('signup')}>New account</Button>
        <Button size="sm" variant={mode === 'login' ? 'primary' : 'secondary'} onClick={() => setMode('login')}>I have one</Button>
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      <Field label="Email">{p => <input {...p} type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" autoCapitalize="none" spellCheck={false} className={fieldClass} />}</Field>
      <Field label="Password" hint={mode === 'signup' ? 'At least 8 characters.' : undefined}>
        {p => <input {...p} type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} className={fieldClass} />}
      </Field>
    </ConfirmDialog>
  );
};

export const AccountCard: React.FC = () => {
  const { uid } = useProfile();
  const kind = accountKind(uid);
  const sync = useSyncStatus();
  const toast = useToast();
  const reachable = useServerReachable();
  const pending = useLive(() => db.outbox.where('uid').equals(uid).count(), [uid]); // undefined until it is counted
  const [ask, setAsk] = useState<'move' | 'all' | null>(null);
  const [busy, setBusy] = useState(false);

  const syncText = sync.state === 'syncing' ? 'Syncing…' : sync.state === 'offline' ? 'Offline: changes wait on this device until you reconnect.'
    : sync.state === 'error' ? `Couldn't sync: ${sync.message ?? 'the server did not answer'}. It tries again by itself.`
    : sync.lastSynced ? `Last synced ${ago(sync.lastSynced)}.` : 'Not synced yet.';

  return (
    <Card className="p-5 sm:p-6" aria-labelledby="account-h">
      <h2 id="account-h" className="display text-2xl">Account and sync</h2>
      <dl className="mt-4 space-y-2 text-sm">
        <div className="flex justify-between gap-3"><dt className="text-ink-3">Account</dt><dd className="font-medium text-right">{KIND_LABEL[kind]}</dd></div>
        {kind === 'server' && <>
          <div className="flex justify-between gap-3"><dt className="text-ink-3">Sync</dt><dd className="font-medium text-right" role="status">{syncText}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-ink-3">Waiting to sync</dt><dd className="num font-medium">{pending === undefined ? null : pending ? `${pending.toLocaleString()} ${pending === 1 ? 'change' : 'changes'}` : 'Nothing'}</dd></div>
        </>}
      </dl>
      {kind === 'server' ? (
        <div className="mt-5 space-y-3">
          <Button variant="secondary" className="w-full" onClick={() => void syncNow()} disabled={sync.state === 'syncing'}>Sync now</Button>
          <Button variant="secondary" className="w-full" onClick={() => setAsk('all')}>Sign out of all devices</Button>
        </div>
      ) : reachable ? (
        <>
          <p className="text-sm text-ink-2 mt-4">Keep your looks, wardrobe and answers on our server and use them on any device.</p>
          <Button className="w-full mt-4" onClick={() => setAsk('move')}>Move to a server account</Button>
        </>
      ) : (
        <p className="text-sm text-ink-2 mt-4">Everything stays in this browser. {reachable === false ? "The account server can't be reached right now." : ''}</p>
      )}
      {ask === 'move' && <MoveDialog onClose={() => setAsk(null)} />}
      {ask === 'all' && (
        <ConfirmDialog title="Sign out of all devices?" confirmLabel="Sign out everywhere" busy={busy} onClose={() => setAsk(null)}
          onConfirm={async () => {
            setBusy(true);
            try { await signOutServer(true); toast('Signed out of every device'); }
            catch { toast("Couldn't reach the server. Try again when you're online.", 'error'); setBusy(false); setAsk(null); }
          }}>
          <p>Every device signed in to this account, this one included, is signed out. Changes not yet synced stay on each device and sync after the next sign-in.</p>
        </ConfirmDialog>
      )}
    </Card>
  );
};
