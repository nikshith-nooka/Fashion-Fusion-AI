import React, { useState, useEffect, Suspense, lazy } from 'react';
import { MotionConfig, motion } from 'framer-motion';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { openGuest } from './services/dbService';
import { TopBar, BottomTabs } from './components/Sidebar';
import { ProfileProvider, useProfile } from './contexts/ProfileContext';
import { FeatureStateProvider } from './contexts/FeatureStateContext';
import { ToastProvider } from './components/Toast';
import { LoadingSpinner } from './components/LoadingSpinner';
import { AppStatus } from './components/AppStatus';
import { pageIn } from './components/motion';
import { ErrorNote } from './components/ui';
import type { UserProfile } from './types';
import { PATHS, pageMeta, viewOf, type View } from './services/pages';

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
const Landing = named(() => import('./features/Landing'), 'Landing');
const YourData = named(() => import('./features/YourData'), 'YourData');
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

// Open before (or without) the setup questions: browsing the catalogue, how it works, and what is stored.
const OPEN: View[] = ['discover', 'shop', 'product', 'about', 'data'];

const ScreenFallback: React.FC = () => <div className="py-24"><LoadingSpinner text="Opening" /></div>;

/** The app: navigation, the current screen, and the setup gate. Home is the landing page until setup is done or skipped. */
const Shell: React.FC = () => {
  const { onboarding } = useProfile();
  const location = useLocation();
  const navigate = useNavigate();
  const activeView = viewOf(location.pathname);
  const setActiveView = (view: View) => navigate(PATHS[view]);

  useEffect(() => { window.scrollTo(0, 0); }, [location.pathname]);

  // One title and description per page.
  useEffect(() => {
    const { title, description } = pageMeta(location.pathname, !onboarding.done);
    document.title = title;
    document.querySelector('meta[name="description"]')?.setAttribute('content', description);
  }, [location.pathname, onboarding.done]);

  if (activeView === 'dashboard' && !onboarding.done) return <Suspense fallback={<ScreenFallback />}><Landing /></Suspense>;
  // The setup questions come first; the page asked for is kept, so finishing them goes back to it.
  if (activeView && !onboarding.done && activeView !== 'onboarding' && !OPEN.includes(activeView))
    return <Navigate to="/onboarding" replace state={activeView === 'dashboard' ? undefined : { from: location.pathname + location.search }} />;
  if (activeView === 'onboarding') return <Suspense fallback={<ScreenFallback />}><Onboarding /></Suspense>;

  const screens: Record<Exclude<View, 'onboarding'>, React.ReactNode> = {
    dashboard: <Dashboard setView={setActiveView} />, stylist: <AIStylist />, discover: <Discover />, bot: <FusionBot />, trends: <TrendPulse />,
    quiz: <StyleQuiz setView={setActiveView} />, wardrobe: <DigitalWardrobe />, profile: <Profile setView={setActiveView} />,
    library: <FashionLibrary />, corrections: <Corrections />, more: <More />, saved: <Saved setView={setActiveView} />,
    shop: <Shop />, product: <Product key={location.pathname} />, wishlist: <Wishlist />, about: <About />, data: <YourData />,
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
  const [guest, setGuest] = useState<UserProfile | null>(null);
  const [failed, setFailed] = useState(false);

  // One guest space per browser. Opening the database first moves any data from older versions into it (services/dbService.ts).
  useEffect(() => { openGuest().then(setGuest, e => { console.error(e); setFailed(true); }); }, []);

  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <AppStatus />
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[70] focus:bg-surface focus:px-4 focus:py-2 focus:shadow-pop">Skip to content</a>
        {failed ? (
          <main id="main" className="min-h-dvh flex items-center justify-center p-6">
            <ErrorNote>Fashion Fusion couldn't open its storage in this browser. Check that site data is allowed (private windows can block it), then reload.</ErrorNote>
          </main>
        ) : !guest ? (
          <div className="min-h-dvh flex items-center justify-center"><LoadingSpinner text="Opening Fashion Fusion" /></div>
        ) : (
          <ProfileProvider userProfile={guest}>
            <FeatureStateProvider>
              <Shell />
            </FeatureStateProvider>
          </ProfileProvider>
        )}
      </ToastProvider>
    </MotionConfig>
  );
};

export default App;
