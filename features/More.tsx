import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../contexts/ThemeContext';
import { BagIcon, BookIcon, BookmarkIcon, ChatIcon, CompassIcon, DownloadIcon, HeartIcon, MoonIcon, ShieldIcon, SparkIcon, SunIcon, TrendIcon, UserIcon } from '../components/Icons';
import { PageHeader } from '../components/ui';

/** Phone menu for the screens that don't fit in the tab bar. */
export const More: React.FC = () => {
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
    { to: '/corrections', label: 'Photo corrections', hint: 'Export your fixes to wardrobe photos', Icon: ShieldIcon },
    { to: '/your-data', label: 'Your data', hint: 'What is stored in this browser; download or delete it', Icon: DownloadIcon },
    { to: '/about', label: 'About', hint: 'How Fashion Fusion works, and its limits', Icon: CompassIcon },
  ];
  const row = 'w-full flex items-center gap-4 px-1 py-4 min-h-14 text-left can-hover:hover:bg-sunk transition-colors';
  return (
    <div>
      <PageHeader title="More" />
      <ul className="border-y border-line divide-y divide-line">
        {links.map(({ to, label, hint, Icon }) => (
          <li key={to}>
            <button onClick={() => navigate(to)} className={row}>
              <Icon className="w-5 h-5 text-ink-2" />
              <span><span className="block display text-xl">{label}</span><span className="block text-sm text-ink-3">{hint}</span></span>
            </button>
          </li>
        ))}
      </ul>
      <ul className="mt-6 border-y border-line divide-y divide-line">
        <li><button onClick={toggleTheme} className={row}>{theme === 'light' ? <MoonIcon className="w-5 h-5 text-ink-2" /> : <SunIcon className="w-5 h-5 text-ink-2" />}<span className="font-semibold">{theme === 'light' ? 'Dark mode' : 'Light mode'}</span></button></li>
      </ul>
    </div>
  );
};
