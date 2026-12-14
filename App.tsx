import React, { useState, useEffect } from 'react';
import { MotionConfig } from 'framer-motion';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { accountKind, getCurrentUser, logout, onAuthChange } from './services/dbService';
import { signOutServer, startSync, stopSync } from './services/serverSync';
import { Sidebar, BottomTabs } from './components/Sidebar';
import { Header } from './components/Header';
import { Dashboard } from './features/Dashboard';
import { AIStylist } from './features/AIStylist';
import { FusionBot } from './features/FusionBot';
import { TrendPulse } from './features/TrendPulse';
import { StyleQuiz } from './features/StyleQuiz';
import { DigitalWardrobe } from './features/DigitalWardrobe';
import { Profile } from './features/Profile';
import { FashionLibrary } from './features/FashionLibrary';
import { Auth } from './features/Auth';
import { AdminStats } from './features/AdminStats';
import { Onboarding } from './features/Onboarding';
import { More } from './features/More';
import { Saved } from './features/Saved';
import { Discover } from './features/Discover';
import { Shop } from './features/Shop';
import { Product } from './features/Product';
import { Wishlist } from './features/Wishlist';
import { ProfileProvider, useProfile } from './contexts/ProfileContext';
import { FeatureStateProvider } from './contexts/FeatureStateContext';
import { ToastProvider } from './components/Toast';
import { LoadingSpinner } from './components/LoadingSpinner';
import { AppStatus } from './components/AppStatus';
import type { UserProfile } from './types';

export type View = 'dashboard' | 'stylist' | 'discover' | 'bot' | 'trends' | 'quiz' | 'wardrobe' | 'profile' | 'library' | 'admin' | 'onboarding' | 'more' | 'saved'
  | 'shop' | 'product' | 'wishlist';

// One URL per screen.
export const PATHS: Record<View, string> = {
  dashboard: '/', stylist: '/stylist', discover: '/discover', library: '/library', bot: '/bot', trends: '/trends',
  wardrobe: '/wardrobe', profile: '/profile', quiz: '/quiz', admin: '/admin', onboarding: '/onboarding', more: '/more', saved: '/saved',
  shop: '/shop', product: '/shop/', wishlist: '/wishlist', // a product is /shop/<catalogue id>
};
const viewOf = (path: string) => (/^\/shop\/\d+\/?$/.test(path) ? 'product'
  : (Object.keys(PATHS) as View[]).find(v => PATHS[v] === (path.replace(/\/+$/, '') || '/')));

/** The signed-in app: navigation, the current screen, and the onboarding gate. */
const Shell: React.FC<{ onLogout: () => void }> = ({ onLogout }) => {
  const { username, onboarding } = useProfile();
  const location = useLocation();
  const navigate = useNavigate();
  const activeView = viewOf(location.pathname);
  const isAdmin = username.toLowerCase() === 'nikki';
  const setActiveView = (view: View) => navigate(PATHS[view]);

  useEffect(() => { window.scrollTo(0, 0); }, [location.pathname]);

  if (!activeView || (activeView === 'admin' && !isAdmin)) return <Navigate to="/" replace />;
  if (!onboarding.done && activeView !== 'onboarding') return <Navigate to="/onboarding" replace />;
  if (activeView === 'onboarding') return <Onboarding />;

  const screens: Record<Exclude<View, 'onboarding'>, React.ReactNode> = {
    dashboard: <Dashboard setView={setActiveView} />, stylist: <AIStylist />, discover: <Discover />, bot: <FusionBot />, trends: <TrendPulse />,
    quiz: <StyleQuiz setView={setActiveView} />, wardrobe: <DigitalWardrobe />, profile: <Profile setView={setActiveView} />,
    library: <FashionLibrary />, admin: <AdminStats />, more: <More isAdmin={isAdmin} onLogout={onLogout} />, saved: <Saved setView={setActiveView} />,
    shop: <Shop />, product: <Product key={location.pathname} />, wishlist: <Wishlist />,
  };

  return (
    <div className="flex min-h-full">
      <Sidebar activeView={activeView} setActiveView={setActiveView} onLogout={onLogout} isAdmin={isAdmin} />
      <div className="flex-1 min-w-0 flex flex-col">
        <Header setView={setActiveView} />
        <main id="main" className="flex-1">
          <div className={`mx-auto w-full px-4 sm:px-6 lg:px-10 pt-6 md:pt-10 ${activeView === 'bot' ? 'max-w-4xl pb-20 md:pb-10' : 'max-w-6xl pb-28 md:pb-16'}`}>
            {screens[activeView]}
          </div>
        </main>
      </div>
      <BottomTabs activeView={activeView} setActiveView={setActiveView} />
    </div>
  );
};

const App: React.FC = () => {
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const navigate = useNavigate();
  const { pathname } = useLocation();

  useEffect(() => {
    getCurrentUser().then(user => {
      setCurrentUser(user);
      setAuthLoading(false);
    });
    return onAuthChange(setCurrentUser);
  }, []);

  // A server account syncs while it is signed in; device accounts and guests never send anything.
  const uid = currentUser?.uid;
  useEffect(() => {
    if (uid && accountKind(uid) === 'server') startSync(uid);
    else stopSync();
  }, [uid]);

  const handleLogout = async () => {
    if (uid && accountKind(uid) === 'server') await signOutServer();
    else await logout();
    navigate('/');
  };

  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <AppStatus />
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[70] focus:bg-surface focus:px-4 focus:py-2 focus:rounded-ctl focus:shadow-pop">Skip to content</a>
        {authLoading ? (
          <div className="h-full flex items-center justify-center"><LoadingSpinner text="Opening Fashion Fusion" /></div>
        ) : !currentUser || /^\/(reset-password|verify-email)/.test(pathname) ? (
          <Auth />
        ) : (
          <ProfileProvider key={currentUser.uid} userProfile={currentUser}>
            <FeatureStateProvider>
              <Shell onLogout={handleLogout} />
            </FeatureStateProvider>
          </ProfileProvider>
        )}
      </ToastProvider>
    </MotionConfig>
  );
};

export default App;
