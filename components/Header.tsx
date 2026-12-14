import React from 'react';
import { useTheme } from '../contexts/ThemeContext';
import { useProfile } from '../contexts/ProfileContext';
import { Wordmark } from './Sidebar';
import { MoonIcon, SunIcon } from './Icons';
import type { View } from '../App';

/** Phone top bar: wordmark, theme switch and a shortcut to your profile. Desktop uses the sidebar instead. */
export const Header: React.FC<{ setView: (view: View) => void }> = ({ setView }) => {
  const { theme, toggleTheme } = useTheme();
  const { username } = useProfile();
  return (
    <header className="md:hidden sticky top-0 z-30 h-14 shrink-0 flex items-center justify-between px-4 border-b border-line bg-surface">
      <button onClick={() => setView('dashboard')} aria-label="Fashion Fusion, home" className="rounded-ctl"><Wordmark /></button>
      <div className="flex items-center gap-1">
        <button onClick={toggleTheme} aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          className="w-10 h-10 flex items-center justify-center rounded-full text-ink-2 hover:bg-sunk">
          {theme === 'light' ? <MoonIcon /> : <SunIcon />}
        </button>
        <button onClick={() => setView('profile')} aria-label="Your profile"
          className="w-9 h-9 rounded-full bg-accent-soft text-accent font-semibold text-sm flex items-center justify-center">
          {username.charAt(0).toUpperCase()}
        </button>
      </div>
    </header>
  );
};
