import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProfile } from '../contexts/ProfileContext';
import { accountKind, clearFeedback, deleteAccount, exportUserData } from '../services/dbService';
import { server } from '../services/api';
import { stopSync } from '../services/serverSync';
import { AccountCard } from './Account';
import { useToast } from '../components/Toast';
import { STEPS } from './Onboarding';
import { OfflineCard } from './OfflineCard';
import { Button, Card, Chip, ConfirmDialog, Field, PageHeader, fieldClass } from '../components/ui';
import { DownloadIcon, PencilIcon, TrashIcon } from '../components/Icons';
import { BUDGETS, CLIMATE_CHOICES, OCCASION_CHOICES, STYLE_CHOICES, answeredCount } from '../services/personalise';
import { hexOf } from '../services/colour';
import type { BodyProfile, Preferences } from '../types';
import type { View } from '../App';

const bodyTypes: BodyProfile['bodyType'][] = ['Hourglass', 'Pear', 'Apple', 'Rectangle', 'Inverted Triangle'];
const CATEGORY_LABEL = { menswear: 'Menswear', womenswear: 'Womenswear', both: 'Menswear and womenswear', '': '' };
const join = (xs: string[]) => xs.filter(Boolean).join(', ');

/** Plain-language summary of one question group, or null when nothing is set. */
function summary(id: string, p: Preferences): React.ReactNode {
  switch (id) {
    case 'category': return CATEGORY_LABEL[p.category] || null;
    case 'about': return join([p.ageRange && `Age ${p.ageRange}`, p.region]) || null;
    case 'styles': return join(p.styles.map(s => STYLE_CHOICES.find(c => c.id === s)?.label ?? '')) || null;
    case 'colours': return p.colours.length ? (
      <span className="flex flex-wrap gap-x-3 gap-y-1.5">{p.colours.map(c => (
        <span key={c} className="inline-flex items-center gap-1.5 text-sm"><span className="w-4 h-4 rounded-full border border-ink/15" style={{ backgroundColor: hexOf(c) }} />{c}</span>
      ))}</span>
    ) : null;
    case 'fit': return join([p.sizes.top && `Tops ${p.sizes.top}`, p.sizes.bottom && `Waist ${p.sizes.bottom}`, p.sizes.shoe && `Shoes ${p.sizes.shoe}`,
      p.height && `${p.height} cm`, p.fit && `${p.fit} fit`]) || null;
    case 'shopping': return join([BUDGETS.includes(p.budget) ? p.budget : '', ...p.brands]) || null;
    case 'days': return join([...p.occasions.map(o => OCCASION_CHOICES.find(c => c.id === o)?.label ?? ''), ...p.climate.map(c => CLIMATE_CHOICES.find(x => x.id === c)?.label ?? '')]) || null;
    default: return null;
  }
}

const PROFILE_TITLES: Record<string, string> = {
  category: 'Collection', about: 'About you', styles: 'Styles', colours: 'Colours', fit: 'Sizes and fit', shopping: 'Shopping', days: 'Occasions and weather',
};

const Section: React.FC<{ step: (typeof STEPS)[number] }> = ({ step }) => {
  const { preferences, savePreferences } = useProfile();
  const toast = useToast();
  const [draft, setDraft] = useState<Preferences | null>(null);
  const [busy, setBusy] = useState(false);
  const text = summary(step.id, preferences);
  const save = async () => {
    if (!draft) return;
    setBusy(true);
    try { await savePreferences(draft); setDraft(null); toast(`${PROFILE_TITLES[step.id]} saved`); }
    catch (e) { console.error(e); toast("Couldn't save. Try again.", 'error'); }
    finally { setBusy(false); }
  };
  return (
    <li className="py-5 first:pt-0 last:pb-0">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 className="font-semibold">{PROFILE_TITLES[step.id]}</h3>
          {!draft && <div className={`mt-1 text-sm ${text ? 'text-ink-2' : 'text-ink-3'}`}>{text ?? 'Not set'}</div>}
        </div>
        {!draft && <Button variant="secondary" size="sm" onClick={() => setDraft(preferences)} aria-label={`Edit ${PROFILE_TITLES[step.id].toLowerCase()}`}><PencilIcon className="w-4 h-4" />Edit</Button>}
      </div>
      {draft && (
        <div className="mt-4">
          <p className="text-sm text-ink-2 mb-5">{step.intro}</p>
          <step.Editor value={draft} onChange={setDraft} />
          <div className="flex gap-2 mt-6">
            <Button onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
            <Button variant="ghost" onClick={() => setDraft(null)} disabled={busy}>Cancel</Button>
          </div>
        </div>
      )}
    </li>
  );
};

/** Download, reset, delete: what this device keeps about you, under your control. */
const YourData: React.FC = () => {
  const { uid, username, resetPreferences } = useProfile();
  const navigate = useNavigate();
  const toast = useToast();
  const [ask, setAsk] = useState<'reset' | 'feedback' | 'delete' | null>(null);
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState('');
  const guest = uid === 'guest';
  const onServer = accountKind(uid) === 'server';

  const download = async () => {
    try {
      const data = await exportUserData(uid);
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const a = Object.assign(document.createElement('a'), { href: url, download: `fashion-fusion-${username.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${data.exportedAt.slice(0, 10)}.json` });
      a.click();
      URL.revokeObjectURL(url);
      toast('Your data is downloading');
    } catch (e) { console.error(e); toast("Couldn't prepare your data. Try again.", 'error'); }
  };
  const run = async (fn: () => Promise<void>, done: string) => {
    setBusy(true);
    try { await fn(); toast(done); }
    catch (e) { console.error(e); toast(e instanceof Error && e.message ? e.message : 'Something went wrong. Try again.', 'error'); setBusy(false); setAsk(null); }
  };
  /** A server account is deleted on the server first (every copy, photos and sessions), then on this device. */
  const removeAccount = async () => {
    if (onServer) { await server.deleteAccount(password); stopSync(); }
    await deleteAccount(uid);
    navigate('/');
  };

  return (
    <Card className="p-5 sm:p-6">
      <h2 className="text-lg font-semibold">Your data</h2>
      <p className="text-sm text-ink-2 mt-1">{onServer ? 'Kept in this browser and, for syncing, on the account server.' : 'Everything is kept in this browser on this device. Nothing is sent anywhere.'}</p>
      <div className="mt-5 space-y-3">
        <Button variant="secondary" className="w-full" onClick={download}><DownloadIcon className="w-4 h-4" />Download my data</Button>
        <Button variant="secondary" className="w-full" onClick={() => setAsk('reset')}>Clear my answers</Button>
        <Button variant="secondary" className="w-full" onClick={() => setAsk('feedback')}>Clear likes and hidden looks</Button>
        <Button variant="danger" className="w-full" onClick={() => setAsk('delete')}><TrashIcon className="w-4 h-4" />{guest ? 'Clear guest data' : 'Delete my account'}</Button>
      </div>
      <p className="text-xs text-ink-3 mt-4">The download is a JSON file with your profile, answers, wardrobe details (not the photos), saved looks, recently viewed looks, and your likes, dislikes and hidden looks.</p>
      {ask === 'feedback' && (
        <ConfirmDialog title="Clear likes and hidden looks?" confirmLabel="Clear" busy={busy} onClose={() => setAsk(null)}
          onConfirm={() => run(async () => { await clearFeedback(uid); setBusy(false); setAsk(null); }, 'Likes and hidden looks cleared')}>
          <p>This forgets every like and dislike, and brings back looks and pieces you marked "Not interested" or "Not for me". Your saved looks stay, and still count as looks you like.</p>
        </ConfirmDialog>
      )}
      {ask === 'reset' && (
        <ConfirmDialog title="Clear your answers?" confirmLabel="Clear answers" busy={busy} onClose={() => setAsk(null)}
          onConfirm={() => run(async () => { await resetPreferences(); navigate('/onboarding'); }, 'Answers cleared')}>
          <p>This clears every setup answer (collection, styles, colours, sizes, brands, occasions and weather) and takes you back to setup, where you can skip any question.</p>
          <p>Your wardrobe, Style DNA and saved looks stay.</p>
        </ConfirmDialog>
      )}
      {ask === 'delete' && (
        <ConfirmDialog title={guest ? 'Clear guest data?' : 'Delete your account?'} confirmLabel={guest ? 'Clear guest data' : 'Delete account'} danger busy={busy}
          onClose={() => setAsk(null)} onConfirm={() => run(removeAccount, guest ? 'Guest data cleared' : 'Your account was deleted')}>
          <p>{guest ? 'This removes the guest profile' : 'This removes your account, profile'}, answers, wardrobe photos, saved looks, recently viewed looks, likes and hidden looks from this device{onServer ? ' and from the server, signs out every device' : ''}, then signs you out.</p>
          {onServer && <Field label="Your password">{p => <input {...p} type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" className={fieldClass} />}</Field>}
          <p>It can't be undone. Download your data first if you want a copy.</p>
        </ConfirmDialog>
      )}
    </Card>
  );
};

export const Profile: React.FC<{ setView: (view: View) => void }> = ({ setView }) => {
  const { username, email, uid, styleDNA, bodyProfile, setBodyProfile, preferences, wardrobe } = useProfile();
  const navigate = useNavigate();
  const toast = useToast();
  const { done, total } = answeredCount(preferences);

  return (
    <div>
      <PageHeader title="Profile" intro="Everything we use to style you. Change anything, any time." />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] items-start">
        <div className="space-y-6">
          {done < total && (
            <Card className="p-5 flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
              <div>
                <p className="font-semibold">You've answered {done} of {total} question groups</p>
                <p className="text-sm text-ink-2 mt-0.5">The more we know, the closer your looks get. It takes about a minute.</p>
              </div>
              <Button onClick={() => navigate('/onboarding')} className="shrink-0">Continue setup</Button>
            </Card>
          )}
          <Card className="p-5 sm:p-6">
            <h2 className="text-lg font-semibold mb-5">Your answers</h2>
            <ul className="divide-y divide-line">{STEPS.map(s => <Section key={s.id} step={s} />)}</ul>
          </Card>
          <Card className="p-5 sm:p-6">
            <h2 className="text-lg font-semibold">Body shape</h2>
            <p className="text-sm text-ink-2 mt-1 mb-4">Optional. Adds a fit tip to each look and favours pieces that suit your shape.</p>
            <div className="flex flex-wrap gap-2">
              {bodyTypes.map(type => (
                <Chip key={type} selected={bodyProfile.bodyType === type} onClick={() => {
                  const next = bodyProfile.bodyType === type ? '' : type;
                  setBodyProfile({ bodyType: next });
                  toast(next ? `Body shape set to ${next}` : 'Body shape cleared');
                }}>{type}</Chip>
              ))}
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <span className="w-12 h-12 rounded-full bg-accent-soft text-accent font-semibold text-lg flex items-center justify-center shrink-0">{username.charAt(0).toUpperCase()}</span>
              <div className="min-w-0">
                <p className="font-semibold truncate">{username}</p>
                <p className="text-sm text-ink-3 truncate">{email ?? (uid === 'guest' ? 'Guest' : 'Signs in with name')}</p>
              </div>
            </div>
            <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-ctl bg-sunk p-3"><dt className="text-ink-3 text-xs">Wardrobe</dt><dd className="num font-semibold text-lg">{wardrobe.length}</dd></div>
              <div className="rounded-ctl bg-sunk p-3"><dt className="text-ink-3 text-xs">Answers</dt><dd className="num font-semibold text-lg">{done}/{total}</dd></div>
            </dl>
            <p className="text-xs text-ink-3 mt-4">{uid === 'guest' ? 'Guest data is saved in this browser. Create an account to keep a separate, password-protected profile.'
              : accountKind(uid) === 'server' ? 'Your account syncs through the account server; a copy is kept in this browser so it works offline.' : 'Your account and photos are saved in this browser on this device.'}</p>
          </Card>

          <Card className="p-5 sm:p-6">
            <h2 className="text-lg font-semibold">Style DNA</h2>
            {styleDNA ? (
              <>
                <p className="display text-xl mt-3">{styleDNA.title}</p>
                <p className="text-sm text-ink-2 mt-2">{styleDNA.summary}</p>
                <div className="flex gap-1.5 mt-4" role="img" aria-label={`${styleDNA.colorPalette.name} palette`}>
                  {styleDNA.colorPalette.hexCodes.map(hex => <span key={hex} className="h-8 flex-1 rounded-md border border-ink/10" style={{ backgroundColor: hex }} />)}
                </div>
                <p className="text-xs text-ink-3 mt-2">{styleDNA.colorPalette.name}</p>
                <div className="flex flex-wrap gap-1.5 mt-4">{styleDNA.traits.map(t => <span key={t} className="text-xs font-medium px-2.5 py-1 rounded-full bg-sunk">{t}</span>)}</div>
                <Button variant="secondary" className="w-full mt-5" onClick={() => setView('quiz')}>Retake the quiz</Button>
              </>
            ) : (
              <>
                <p className="text-sm text-ink-2 mt-1">Five quick questions name your style and give you a colour palette that every look leans on.</p>
                <Button className="w-full mt-5" onClick={() => setView('quiz')}>Take the quiz</Button>
              </>
            )}
          </Card>

          <AccountCard />
          <YourData />
          <OfflineCard />
        </div>
      </div>
    </div>
  );
};
