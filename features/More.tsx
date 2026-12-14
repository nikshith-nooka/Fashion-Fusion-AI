import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../contexts/ThemeContext';
import { BagIcon, BookIcon, BookmarkIcon, ChatIcon, HeartIcon, LogoutIcon, MoonIcon, ShieldIcon, SparkIcon, SunIcon, TrendIcon, UserIcon } from '../components/Icons';
import { PageHeader } from '../components/ui';

/** Phone menu for the screens that don't fit in the tab bar. */
export const More: React.FC<{ isAdmin: boolean; onLogout: () => void }> = ({ isAdmin, onLogout }) => {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const links = [
    { to: '/shop', label: 'Shop', hint: 'Search every piece in the catalogue', Icon: BagIcon },
    { to: '/wishlist', label: 'Wishlist', hint: 'Pieces you want to remember', Icon: HeartIcon },
    { to: '/saved', label: 'Saved looks', hint: 'Looks you kept to wear later', Icon: BookmarkIcon },
    { to: '/bot', label: 'FusionBot', hint: 'Ask what to wear or if colours go', Icon: ChatIcon },
    { to: '/library', label: 'Style library', hint: 'Look up any style and get a starter look', Icon: BookIcon },
    { to: '/trends', label: 'Trend Pulse', hint: 'Styles people are reading about', Icon: TrendIcon },
    { to: '/quiz', label: 'Style DNA quiz', hint: 'Five questions about your taste', Icon: SparkIcon },
    { to: '/profile', label: 'Profile', hint: 'Your answers, sizes and preferences', Icon: UserIcon },
    ...(isAdmin ? [{ to: '/admin', label: 'Admin', hint: 'Accounts on this device', Icon: ShieldIcon }] : []),
  ];
  const row = 'w-full flex items-center gap-4 px-4 py-3.5 text-left hover:bg-sunk transition-colors';
  return (
    <div>
      <PageHeader title="More" />
      <ul className="rounded-card bg-surface border border-line divide-y divide-line overflow-hidden">
        {links.map(({ to, label, hint, Icon }) => (
          <li key={to}>
            <button onClick={() => navigate(to)} className={row}>
              <Icon className="w-5 h-5 text-accent" />
              <span><span className="block font-semibold">{label}</span><span className="block text-sm text-ink-3">{hint}</span></span>
            </button>
          </li>
        ))}
      </ul>
      <ul className="mt-6 rounded-card bg-surface border border-line divide-y divide-line overflow-hidden">
        <li><button onClick={toggleTheme} className={row}>{theme === 'light' ? <MoonIcon className="w-5 h-5 text-ink-2" /> : <SunIcon className="w-5 h-5 text-ink-2" />}<span className="font-semibold">{theme === 'light' ? 'Dark mode' : 'Light mode'}</span></button></li>
        <li><button onClick={onLogout} className={row}><LogoutIcon className="w-5 h-5 text-ink-2" /><span className="font-semibold">Log out</span></button></li>
      </ul>
    </div>
  );
};
