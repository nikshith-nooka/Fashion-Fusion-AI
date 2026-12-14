import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { createUser, loginUser, continueAsGuest, AuthError } from '../services/dbService';
import { useTheme } from '../contexts/ThemeContext';

const SunIcon = () => <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M12 3v2.25m6.364.386l-1.591 1.591M21 12h-2.25m-.386 6.364l-1.591-1.591M12 18.75V21m-4.773-4.227l-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0z" /></svg>;
const MoonIcon = () => <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M21.752 15.002A9.718 9.718 0 0118 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 003 11.25c0 5.385 4.365 9.75 9.75 9.75 2.833 0 5.39-1.21 7.252-3.248z" /></svg>;
const GuestIcon = () => <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5"><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" /></svg>;


export const Auth: React.FC = () => {
    const [isLogin, setIsLogin] = useState(true);
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const { theme, toggleTheme } = useTheme();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setIsLoading(true);

        try {
            if (isLogin) {
                await loginUser(username, password);
            } else {
                await createUser(username, password);
            }
        } catch (err: any) {
            setError(err instanceof AuthError ? err.message : 'Something went wrong. Please try again.');
            if (!(err instanceof AuthError)) console.error(err);
        } finally {
            setIsLoading(false);
        }
    };
    
    const handleGuest = async () => {
        setError(null);
        setIsLoading(true);
        try {
            await continueAsGuest();
        } catch (err) {
            console.error(err);
            setError('Something went wrong. Please try again.');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="h-screen w-screen flex items-center justify-center p-4 relative overflow-hidden">
             <div className="absolute inset-0 -z-10 h-full w-full bg-white bg-[linear-gradient(to_right,#8080800a_1px,transparent_1px),linear-gradient(to_bottom,#8080800a_1px,transparent_1px)] bg-[size:14px_24px] dark:bg-black dark:bg-[linear-gradient(to_right,#ffffff0a_1px,transparent_1px),linear-gradient(to_bottom,#ffffff0a_1px,transparent_1px)]"></div>
             <motion.div
                initial={{ filter: 'blur(100px)'}}
                animate={{ filter: 'blur(40px)'}}
                transition={{ duration: 2, repeat: Infinity, repeatType: 'reverse', ease: 'easeInOut' }}
                className="absolute top-1/2 left-1/2 h-96 w-96 bg-fuchsia-600/30 dark:bg-fuchsia-900/50 rounded-full"
             />
             <motion.div
                initial={{ filter: 'blur(100px)'}}
                animate={{ filter: 'blur(40px)'}}
                transition={{ duration: 3, repeat: Infinity, repeatType: 'reverse', ease: 'easeInOut', delay: 1 }}
                className="absolute top-1/3 right-1/4 h-80 w-80 bg-cyan-400/30 dark:bg-cyan-800/50 rounded-full"
             />

            <motion.div
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                className="w-full max-w-md bg-white/60 dark:bg-black/20 backdrop-blur-2xl border border-gray-300 dark:border-white/10 p-8 rounded-2xl shadow-2xl relative"
            >
                <button 
                    onClick={toggleTheme} 
                    aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
                    className="absolute top-4 right-4 w-10 h-10 flex items-center justify-center bg-black/5 dark:bg-white/5 rounded-full text-gray-600 dark:text-gray-300 hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
                >
                    {theme === 'light' ? <MoonIcon/> : <SunIcon/>}
                </button>
                <div className="text-center mb-8">
                    <h1 className="font-syne text-4xl font-extrabold tracking-tighter bg-gradient-to-r from-fuchsia-500 via-pink-500 to-cyan-400 bg-clip-text text-transparent">
                        Fashion Fusion
                    </h1>
                    <p className="text-gray-500 dark:text-gray-400 mt-2">{isLogin ? 'Welcome back!' : 'Create your profile.'}</p>
                </div>
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label className="text-sm font-bold text-gray-500 dark:text-gray-400 block mb-2">Username</label>
                        <input
                            type="text"
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            className="w-full p-3 text-gray-900 dark:text-gray-100 bg-gray-200/50 dark:bg-black/20 border-2 border-gray-300 dark:border-white/10 rounded-lg focus:ring-2 focus:ring-fuchsia-500 focus:border-fuchsia-500 transition-all duration-300"
                            required
                        />
                    </div>
                    <div>
                        <label className="text-sm font-bold text-gray-500 dark:text-gray-400 block mb-2">Password</label>
                        <input
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="w-full p-3 text-gray-900 dark:text-gray-100 bg-gray-200/50 dark:bg-black/20 border-2 border-gray-300 dark:border-white/10 rounded-lg focus:ring-2 focus:ring-fuchsia-500 focus:border-fuchsia-500 transition-all duration-300"
                            required
                        />
                    </div>
                    {error && <p className="text-red-500 dark:text-red-400 text-xs text-center pt-2">{error}</p>}
                    <button
                        type="submit"
                        disabled={isLoading}
                        className="w-full py-3 bg-gradient-to-r from-fuchsia-600 to-pink-600 text-white font-semibold rounded-lg shadow-lg hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed transition-transform duration-300"
                    >
                        {isLoading ? 'Loading...' : isLogin ? 'Login' : 'Sign Up'}
                    </button>
                </form>
                 <div className="my-6 flex items-center">
                    <div className="flex-grow border-t border-gray-300 dark:border-white/10"></div>
                    <span className="flex-shrink mx-4 text-gray-400 dark:text-gray-500 text-xs">OR</span>
                    <div className="flex-grow border-t border-gray-300 dark:border-white/10"></div>
                </div>
                
                 <button
                    onClick={handleGuest}
                    disabled={isLoading}
                    className="w-full py-3 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 font-semibold rounded-lg shadow-lg hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-300 flex items-center justify-center gap-2 border border-gray-300 dark:border-white/10"
                >
                    <GuestIcon />
                    Continue as Guest
                </button>

                 <p className="text-center text-sm mt-6">
                    <span className="text-gray-500 dark:text-gray-400">{isLogin ? "Don't have an account?" : 'Already have an account?'}</span>
                    <button type="button" onClick={() => { setIsLogin(!isLogin); setError(null); }} className="font-semibold text-cyan-500 dark:text-cyan-400 hover:underline ml-2">
                        {isLogin ? 'Sign Up' : 'Login'}
                    </button>
                </p>
            </motion.div>
        </div>
    );
};