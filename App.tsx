import React, { useState, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { getCurrentUser, logout, onAuthChange } from './services/dbService';
import { Sidebar } from './components/Sidebar';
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
import { ProfileProvider } from './contexts/ProfileContext';
import { FeatureStateProvider } from './contexts/FeatureStateContext';
import { LoadingSpinner } from './components/LoadingSpinner';
import type { UserProfile } from './types';

export type View = 'dashboard' | 'stylist' | 'bot' | 'trends' | 'quiz' | 'wardrobe' | 'profile' | 'library' | 'admin';

// One URL per screen.
export const PATHS: Record<View, string> = {
  dashboard: '/', stylist: '/stylist', library: '/library', bot: '/bot', trends: '/trends',
  wardrobe: '/wardrobe', profile: '/profile', quiz: '/quiz', admin: '/admin',
};
const viewOf = (path: string) => (Object.keys(PATHS) as View[]).find(v => PATHS[v] === path.replace(/\/+$/, '') || (v === 'dashboard' && path === '/'));

const App: React.FC = () => {
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const location = useLocation();
  const navigate = useNavigate();
  const activeView = viewOf(location.pathname);
  const isAdmin = currentUser?.username.toLowerCase() === 'nikki';
  const setActiveView = (view: View) => navigate(PATHS[view]);

  useEffect(() => {
    getCurrentUser().then(user => {
      setCurrentUser(user);
      setAuthLoading(false);
    });
    return onAuthChange(setCurrentUser);
  }, []);

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const renderActiveView = () => {
    switch (activeView) {
      case 'stylist': return <AIStylist />;
      case 'bot': return <FusionBot />;
      case 'trends': return <TrendPulse />;
      case 'quiz': return <StyleQuiz setView={setActiveView} />;
      case 'wardrobe': return <DigitalWardrobe />;
      case 'profile': return <Profile />;
      case 'library': return <FashionLibrary />;
      case 'admin': return <AdminStats />;
      case 'dashboard':
      default:
        return <Dashboard setView={setActiveView} />;
    }
  };

  if (authLoading) {
      return (
          <div className="h-screen w-screen flex items-center justify-center">
              <LoadingSpinner text="Initializing Fashion Fusion..."/>
          </div>
      )
  }

  if (!currentUser) {
    return <Auth />;
  }

  if (!activeView || (activeView === 'admin' && !isAdmin)) {
    return <Navigate to="/" replace />;
  }

  return (
    <ProfileProvider userProfile={currentUser}>
      <FeatureStateProvider>
        <div className="flex h-screen w-screen text-gray-900 dark:text-gray-100">
          <Sidebar activeView={activeView} setActiveView={setActiveView} onLogout={handleLogout} isAdmin={isAdmin} />
          <div className="flex-1 flex flex-col overflow-hidden">
            <Header />
            <main className="flex-1 overflow-y-auto p-4 sm:p-6 md:p-8">
                <AnimatePresence mode="wait">
                     <motion.div
                        key={activeView}
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -20 }}
                        transition={{ duration: 0.3 }}
                     >
                        {renderActiveView()}
                    </motion.div>
                </AnimatePresence>
            </main>
          </div>
        </div>
      </FeatureStateProvider>
    </ProfileProvider>
  );
};

export default App;
