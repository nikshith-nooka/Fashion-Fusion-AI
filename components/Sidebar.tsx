import React from 'react';
import { useTheme } from '../contexts/ThemeContext';
import { useProfile } from '../contexts/ProfileContext';
import type { View } from '../App';
import { BagIcon, BookIcon, BookmarkIcon, ChatIcon, CompassIcon, HangerIcon, HeartIcon, HomeIcon, LogoutIcon, MoonIcon, MoreIcon, ShieldIcon, SparkIcon, SunIcon, TrendIcon, UserIcon } from './Icons';

export const NAV: { view: View; label: string; Icon: React.FC<{ className?: string }> }[] = [
  { view: 'dashboard', label: 'Home', Icon: HomeIcon },
  { view: 'stylist', label: 'Stylist', Icon: SparkIcon },
  { view: 'discover', label: 'Discover', Icon: CompassIcon },
  { view: 'shop', label: 'Shop', Icon: BagIcon },
  { view: 'wardrobe', label: 'Wardrobe', Icon: HangerIcon },
  { view: 'saved', label: 'Saved', Icon: BookmarkIcon },
  { view: 'wishlist', label: 'Wishlist', Icon: HeartIcon },
  { view: 'bot', label: 'FusionBot', Icon: ChatIcon },
  { view: 'library', label: 'Style library', Icon: BookIcon },
  { view: 'trends', label: 'Trend Pulse', Icon: TrendIcon },
  { view: 'profile', label: 'Profile', Icon: UserIcon },
];

/** The wordmark: wide Archivo with the selvedge thread under it. */
export const Wordmark: React.FC<{ className?: string }> = ({ className = '' }) => (
  <span className={`inline-flex flex-col gap-1 ${className}`}>
    <span className="display text-[1.15rem] leading-none">Fashion Fusion</span>
    <span className="selvedge h-[3px] w-10 rounded-full" />
  </span>
);

const itemClass = (active: boolean) =>
  `w-full flex items-center gap-3 h-10 px-3 rounded-ctl text-[0.9375rem] transition-colors ${active ? 'bg-accent-soft text-ink font-semibold' : 'text-ink-2 hover:text-ink hover:bg-sunk'}`;

export const Sidebar: React.FC<{ activeView: View; setActiveView: (view: View) => void; onLogout: () => void; isAdmin: boolean }> = ({ activeView, setActiveView, onLogout, isAdmin }) => {
  const { theme, toggleTheme } = useTheme();
  const { username, email } = useProfile();
  const here = (view: View) => activeView === view || (view === 'shop' && activeView === 'product');
  return (
    <div className="hidden md:block w-60 shrink-0 border-r border-line bg-surface">
    <nav aria-label="Main" className="flex flex-col h-screen sticky top-0 px-3 py-6">
      <button onClick={() => setActiveView('dashboard')} className="px-3 mb-8 text-left rounded-ctl" aria-label="Fashion Fusion, home"><Wordmark /></button>
      <ul className="space-y-0.5">
        {NAV.map(({ view, label, Icon }) => (
          <li key={view}>
            <button onClick={() => setActiveView(view)} aria-current={here(view) ? 'page' : undefined} className={itemClass(here(view))}>
              <Icon className={`w-5 h-5 ${here(view) ? 'text-accent' : ''}`} />{label}
            </button>
          </li>
        ))}
        {isAdmin && (
          <li>
            <button onClick={() => setActiveView('admin')} aria-current={activeView === 'admin' ? 'page' : undefined} className={itemClass(activeView === 'admin')}>
              <ShieldIcon className={`w-5 h-5 ${activeView === 'admin' ? 'text-accent' : ''}`} />Admin
            </button>
          </li>
        )}
      </ul>
      <div className="mt-auto space-y-0.5">
        <button onClick={toggleTheme} className={itemClass(false)}>
          {theme === 'light' ? <MoonIcon className="w-5 h-5" /> : <SunIcon className="w-5 h-5" />}{theme === 'light' ? 'Dark mode' : 'Light mode'}
        </button>
        <button onClick={onLogout} className={itemClass(false)}><LogoutIcon className="w-5 h-5" />Log out</button>
        <div className="px-3 pt-4 mt-3 border-t border-line">
          <p className="text-sm font-semibold truncate">{username}</p>
          <p className="text-xs text-ink-3 truncate">{email ?? (username === 'Guest' ? 'Guest on this device' : 'Saved on this device')}</p>
        </div>
      </div>
    </nav>
    </div>
  );
};

const TABS: { view: View; label: string; Icon: React.FC<{ className?: string }> }[] = [
  { view: 'dashboard', label: 'Home', Icon: HomeIcon },
  { view: 'stylist', label: 'Stylist', Icon: SparkIcon },
  { view: 'discover', label: 'Discover', Icon: CompassIcon },
  { view: 'wardrobe', label: 'Wardrobe', Icon: HangerIcon },
  { view: 'more', label: 'More', Icon: MoreIcon },
];
const UNDER_MORE: View[] = ['more', 'bot', 'saved', 'library', 'trends', 'profile', 'quiz', 'admin', 'shop', 'product', 'wishlist'];

export const BottomTabs: React.FC<{ activeView: View; setActiveView: (view: View) => void }> = ({ activeView, setActiveView }) => (
  <nav aria-label="Main" className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-surface/95 backdrop-blur border-t border-line pb-[env(safe-area-inset-bottom)]">
    <ul className="grid grid-cols-5">
      {TABS.map(({ view, label, Icon }) => {
        const active = view === 'more' ? UNDER_MORE.includes(activeView) : activeView === view;
        return (
          <li key={view}>
            <button onClick={() => setActiveView(view)} aria-current={active ? 'page' : undefined}
              className={`w-full h-16 flex flex-col items-center justify-center gap-1 text-[0.6875rem] font-semibold ${active ? 'text-accent' : 'text-ink-3'}`}>
              <Icon className="w-6 h-6" />{label}
            </button>
          </li>
        );
      })}
    </ul>
  </nav>
);
