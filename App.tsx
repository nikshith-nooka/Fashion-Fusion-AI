import React, { useState, useEffect, useRef, Suspense, lazy } from 'react';
import { MotionConfig, motion } from 'framer-motion';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { accountKind, getCurrentUser, logout, onAuthChange } from './services/dbService';
import { signOutServer, startSync, stopSync } from './services/serverSync';
import { TopBar, BottomTabs } from './components/Sidebar';
import { ProfileProvider, useProfile } from './contexts/ProfileContext';
import { FeatureStateProvider } from './contexts/FeatureStateContext';
import { ToastProvider } from './components/Toast';
import { LoadingSpinner } from './components/LoadingSpinner';
import { AppStatus } from './components/AppStatus';
import { pageIn } from './components/motion';
import type { UserProfile } from './types';
import { AUTH_PATH, PATHS, pageMeta, viewOf, type View } from './services/pages';
import { loginFor, safeNext } from './services/next';

export type { View } from './services/pages';

// Every screen is its own chunk, loaded when it is first opened.
const named = <K extends string>(load: () => Promise<Record<K, React.ComponentType<any>>>, name: K) => lazy(() => load().then(m => ({ default: m[name] }))); // eslint-disable-line @typescript-eslint/no-explicit-any
const Dashboard = named(() => import('./features/Dashboard'), 'Dashboard');
const AIStylist = named(() => import('./features/AIStylist'), 'AIStylist');
const FusionBot = named(() => import('./features/FusionBot'), 'FusionBot');
const TrendPulse = named(() => import('./features/TrendPulse'), 'TrendPulse');
const StyleQuiz = named(() => import('./features/StyleQuiz'), 'StyleQuiz');
const DigitalWardrobe = named(() => import('./features/DigitalWardrobe'), 'DigitalWardrobe');
const Profile = named(() => import('./features/Profile'), 'Profile');
const FashionLibrary = named(() => import('./features/FashionLibrary'), 'FashionLibrary');
const Auth = named(() => import('./features/Auth'), 'Auth');
const Corrections = named(() => import('./features/Corrections'), 'Corrections');
const Onboarding = named(() => import('./features/Onboarding'), 'Onboarding');
const More = named(() => import('./features/More'), 'More');
const Saved = named(() => import('./features/Saved'), 'Saved');
const Discover = named(() => import('./features/Discover'), 'Discover');
const Shop = named(() => import('./features/Shop'), 'Shop');
const Product = named(() => import('./features/Product'), 'Product');
const Wishlist = named(() => import('./features/Wishlist'), 'Wishlist');
const About = named(() => import('./features/About'), 'About');
const NotFound = named(() => import('./features/NotFound'), 'NotFound');
const Masthead = named(() => import('./features/Auth'), 'Masthead');

// Guests who came in through "Explore collections" can browse these before (or without) answering the setup questions.
const OPEN_TO_GUESTS: View[] = ['discover', 'shop', 'product'];
// Open to everyone, before the setup questions too.
const OPEN_TO_ALL: View[] = ['about'];

const ScreenFallback: React.FC = () => <div className="py-24"><LoadingSpinner text="Opening" /></div>;

/** A page open to logged-out visitors (About, not found): the landing masthead over the page. */
const OpenPage: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <Suspense fallback={<ScreenFallback />}>
    <div className="min-h-dvh flex flex-col">
      <Masthead />
      <main id="main" className="flex-1 mx-auto w-full max-w-page px-5 sm:px-8 pt-10 lg:pt-16 pb-24">{children}</main>
    </div>
  </Suspense>
);

/** The signed-in app: navigation, the current screen, and the onboarding gate. */
const Shell: React.FC<{ onLogout: () => void }> = ({ onLogout }) => {
  const { uid, onboarding } = useProfile();
  const location = useLocation();
  const navigate = useNavigate();
  const activeView = viewOf(location.pathname);
  const setActiveView = (view: View) => navigate(PATHS[view]);

  useEffect(() => { window.scrollTo(0, 0); }, [location.pathname]);

  // The setup questions come first; the page asked for is kept, so finishing them goes back to it.
  if (activeView && !onboarding.done && activeView !== 'onboarding' && !OPEN_TO_ALL.includes(activeView) && !(uid === 'guest' && OPEN_TO_GUESTS.includes(activeView)))
    return <Navigate to="/onboarding" replace state={activeView === 'dashboard' ? undefined : { from: location.pathname + location.search }} />;
  if (activeView === 'onboarding') return <Suspense fallback={<ScreenFallback />}><Onboarding /></Suspense>;

  const screens: Record<Exclude<View, 'onboarding'>, React.ReactNode> = {
    dashboard: <Dashboard setView={setActiveView} />, stylist: <AIStylist />, discover: <Discover />, bot: <FusionBot />, trends: <TrendPulse />,
    quiz: <StyleQuiz setView={setActiveView} />, wardrobe: <DigitalWardrobe />, profile: <Profile setView={setActiveView} />,
    library: <FashionLibrary />, corrections: <Corrections />, more: <More onLogout={onLogout} />, saved: <Saved setView={setActiveView} />,
    shop: <Shop />, product: <Product key={location.pathname} />, wishlist: <Wishlist />, about: <About />,
  };

  return (
    <div className="min-h-dvh flex flex-col">
      <TopBar activeView={activeView} setActiveView={setActiveView} />
      <main id="main" className="flex-1">
        <motion.div key={activeView === 'product' ? location.pathname : activeView ?? 'not-found'} {...pageIn}
          className={`mx-auto w-full px-5 sm:px-8 ${activeView === 'bot' ? 'max-w-5xl pt-4 lg:pt-8 pb-20 lg:pb-8' : activeView === 'dashboard' ? 'max-w-page pt-6 lg:pt-10 pb-32 lg:pb-24' : 'max-w-page pt-10 lg:pt-16 pb-32 lg:pb-24'}`}>
          <Suspense fallback={<ScreenFallback />}>{activeView ? screens[activeView] : <NotFound />}</Suspense>
        </motion.div>
      </main>
      <BottomTabs activeView={activeView} setActiveView={setActiveView} />
    </div>
  );
};

const App: React.FC = () => {
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const navigate = useNavigate();
  const { pathname, search, state } = useLocation();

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

  // Logging out or deleting the account ends the session on whatever page you were on: that goes home, not to log in again.
  // Only a visitor who arrives logged out is sent to log in and back.
  const hadUser = useRef(false);
  useEffect(() => {
    if (currentUser) hadUser.current = true;
    else if (pathname === '/') hadUser.current = false;
  }, [currentUser, pathname]);

  // One title and description per page.
  useEffect(() => {
    const { title, description } = pageMeta(pathname, !!currentUser);
    document.title = title;
    document.querySelector('meta[name="description"]')?.setAttribute('content', description);
  }, [pathname, currentUser]);

  const handleLogout = async () => {
    if (uid && accountKind(uid) === 'server') await signOutServer();
    else await logout();
    navigate('/');
  };

  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <AppStatus />
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[70] focus:bg-surface focus:px-4 focus:py-2 focus:shadow-pop">Skip to content</a>
        {authLoading ? (
          <div className="min-h-dvh flex items-center justify-center"><LoadingSpinner text="Opening Fashion Fusion" /></div>
        ) : /^\/(reset-password|verify-email)/.test(pathname) || (!currentUser && (AUTH_PATH.test(pathname) || pathname === '/')) ? (
          <Suspense fallback={<div className="min-h-dvh flex items-center justify-center"><LoadingSpinner text="Opening Fashion Fusion" /></div>}><Auth /></Suspense>
        ) : !currentUser ? (
          viewOf(pathname) === 'about' ? <OpenPage><About /></OpenPage>
            // "Explore collections" goes to the page first and opens the guest session a moment later.
            : (state as { exploring?: boolean } | null)?.exploring ? <div className="min-h-dvh flex items-center justify-center"><LoadingSpinner text="Opening Fashion Fusion" /></div>
            : viewOf(pathname) ? <Navigate to={hadUser.current ? '/' : loginFor(pathname + search)} replace />
            : <OpenPage><NotFound /></OpenPage>
        ) : AUTH_PATH.test(pathname) ? (
          <Navigate to={safeNext(new URLSearchParams(search).get('next')) ?? '/'} replace />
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
