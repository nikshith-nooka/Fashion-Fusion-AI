// Navigation. Wide screens: a masthead with the wordmark, the main sections as text links, and quiet icons for
// saved looks, wishlist, theme and profile. Phones and tablets: a slim masthead and a bottom tab bar.
import React from 'react';
import { motion } from 'framer-motion';
import { useTheme } from '../contexts/ThemeContext';
import { useProfile } from '../contexts/ProfileContext';
import type { View } from '../App';
import { BookmarkIcon, ChatIcon, CompassIcon, HangerIcon, HeartIcon, HomeIcon, MoonIcon, MoreIcon, SearchIcon, SparkIcon, SunIcon } from './Icons';
import { IconButton } from './ui';
import { springs } from './motion';

export const NAV: { view: View; label: string }[] = [
  { view: 'dashboard', label: 'Home' },
  { view: 'stylist', label: 'Studio' },
  { view: 'discover', label: 'Discover' },
  { view: 'shop', label: 'Shop' },
  { view: 'wardrobe', label: 'Wardrobe' },
  { view: 'bot', label: 'Stylist chat' },
];

/** The wordmark: Bodoni Moda, set like a masthead. */
export const Wordmark: React.FC<{ className?: string }> = ({ className = '' }) => (
  <span className={`display text-[1.4rem] leading-none tracking-[-0.01em] whitespace-nowrap ${className}`}>Fashion Fusion</span>
);

export const ThemeToggle: React.FC = () => {
  const { theme, toggleTheme } = useTheme();
  return (
    <IconButton label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'} onClick={toggleTheme}>
      {theme === 'light' ? <MoonIcon /> : <SunIcon />}
    </IconButton>
  );
};

const here = (active: View | undefined, view: View) => active === view || (view === 'shop' && active === 'product');

export const TopBar: React.FC<{ activeView: View | undefined; setActiveView: (view: View) => void }> = ({ activeView, setActiveView }) => {
  const { username } = useProfile();
  return (
    <header className="sticky top-0 z-30 bg-bg border-b border-line">
      <div className="mx-auto max-w-page px-5 sm:px-8 h-16 lg:h-[4.5rem] flex items-center gap-6">
        <button onClick={() => setActiveView('dashboard')} aria-label="Fashion Fusion, home" className="shrink-0 py-3"><Wordmark /></button>
        <nav aria-label="Main" className="hidden lg:block flex-1">
          <ul className="flex items-center justify-center gap-1 xl:gap-3">
            {NAV.map(({ view, label }) => {
              const on = here(activeView, view);
              return (
                <li key={view} className="relative">
                  <button onClick={() => setActiveView(view)} aria-current={on ? 'page' : undefined}
                    className={`h-11 px-3 text-[0.9375rem] transition-colors ${on ? 'text-ink' : 'text-ink-2 hover:text-ink'}`}>{label}</button>
                  {on && <motion.span layoutId="nav-underline" transition={springs.snappy} className="absolute left-3 right-3 bottom-1.5 h-px bg-ink" aria-hidden="true" />}
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="ml-auto lg:ml-0 flex items-center gap-0.5">
          <IconButton label="Search the shop" className="lg:hidden" onClick={() => setActiveView('shop')}><SearchIcon /></IconButton>
          <IconButton label="Saved looks" onClick={() => setActiveView('saved')} aria-current={activeView === 'saved' ? 'page' : undefined}
            className={activeView === 'saved' ? '!text-ink' : ''}><BookmarkIcon className={`w-5 h-5 ${activeView === 'saved' ? 'fill-current' : ''}`} /></IconButton>
          <IconButton label="Wishlist" onClick={() => setActiveView('wishlist')} aria-current={activeView === 'wishlist' ? 'page' : undefined}
            className="hidden sm:inline-flex"><HeartIcon className={`w-5 h-5 ${activeView === 'wishlist' ? 'fill-current text-selvedge' : ''}`} /></IconButton>
          <ThemeToggle />
          <button onClick={() => setActiveView('more')} aria-label="More: profile, library, trends and settings" title="More"
            className="hidden lg:inline-flex h-10 items-center gap-2 pl-1 pr-3 ml-1 rounded-ctl border border-ink/15 hover:border-ink transition-colors">
            <span className="w-8 h-8 rounded-full bg-ink text-bg text-sm font-medium flex items-center justify-center" aria-hidden="true">{username.charAt(0).toUpperCase()}</span>
            <span className="text-sm">More</span>
          </button>
          <button onClick={() => setActiveView('profile')} aria-label="Your profile"
            className="lg:hidden w-10 h-10 coarse:w-11 coarse:h-11 inline-flex items-center justify-center">
            <span className="w-8 h-8 rounded-full bg-ink text-bg text-sm font-medium flex items-center justify-center">{username.charAt(0).toUpperCase()}</span>
          </button>
        </div>
      </div>
    </header>
  );
};

const TABS: { view: View; label: string; Icon: React.FC<{ className?: string }> }[] = [
  { view: 'dashboard', label: 'Home', Icon: HomeIcon },
  { view: 'discover', label: 'Discover', Icon: CompassIcon },
  { view: 'stylist', label: 'Studio', Icon: SparkIcon },
  { view: 'wardrobe', label: 'Wardrobe', Icon: HangerIcon },
  { view: 'bot', label: 'Chat', Icon: ChatIcon },
  { view: 'more', label: 'More', Icon: MoreIcon },
];
const UNDER_MORE: View[] = ['more', 'library', 'trends', 'profile', 'quiz', 'corrections', 'about', 'data', 'shop', 'product', 'wishlist', 'saved'];

export const BottomTabs: React.FC<{ activeView: View | undefined; setActiveView: (view: View) => void }> = ({ activeView, setActiveView }) => (
  <nav aria-label="Main" className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-surface border-t border-line pb-[env(safe-area-inset-bottom)]">
    <ul className="grid grid-cols-6 max-w-xl mx-auto">
      {TABS.map(({ view, label, Icon }) => {
        const active = view === 'more' ? !!activeView && UNDER_MORE.includes(activeView) : activeView === view;
        return (
          <li key={view} className="relative">
            <button onClick={() => setActiveView(view)} aria-current={active ? 'page' : undefined}
              className={`w-full h-16 flex flex-col items-center justify-center gap-1 text-[0.6875rem] tracking-[0.01em] transition-colors ${active ? 'text-ink' : 'text-ink-3'}`}>
              <Icon className="w-[22px] h-[22px]" />{label}
            </button>
            {active && <motion.span layoutId="tab-mark" transition={springs.snappy} className="absolute top-0 left-1/2 -translate-x-1/2 w-6 h-px bg-ink" aria-hidden="true" />}
          </li>
        );
      })}
    </ul>
  </nav>
);
