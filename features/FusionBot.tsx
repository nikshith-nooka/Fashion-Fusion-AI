import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { startChat, sendMessageStream, type ChatSession } from '../services/chat';
import { useProfile } from '../contexts/ProfileContext';
import { useCloudAI } from '../services/cloudAI';
import { ChatIcon, SendIcon } from '../components/Icons';
import type { ChatMessage } from '../types';

const STARTERS = ['What should I wear to a summer wedding?', 'Do navy and brown go together?', 'How should a blazer fit?', "What's my Style DNA?"];

export const FusionBot: React.FC = () => {
    const profile = useProfile();
    const [chatInstance, setChatInstance] = useState<ChatSession | null>(null);
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [input, setInput] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const cloud = useCloudAI(isLoading);
    const listRef = useRef<HTMLDivElement | null>(null);
    const inputRef = useRef<HTMLTextAreaElement | null>(null);

    useEffect(() => {
        setChatInstance(startChat(profile));
        setMessages([{
            id: 'initial',
            role: 'model',
            content: `Hi ${profile.username === 'Guest' ? 'there' : profile.username}, I'm FusionBot. Ask me what to wear somewhere, whether two colours work, or how something should fit.`,
        }]);
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
    }, [messages]);

    // Keep the bot's view of your profile (wardrobe, Style DNA) current without restarting the chat.
    useEffect(() => {
        if (chatInstance) chatInstance.profile = profile;
    }, [chatInstance, profile]);

    const send = async (text = input) => {
        if (!text.trim() || isLoading || !chatInstance) return;
        const userMessage: ChatMessage = { id: Date.now().toString(), role: 'user', content: text };
        setMessages(prev => [...prev, userMessage]);
        setInput('');
        setIsLoading(true);
        const modelMessageId = (Date.now() + 1).toString();
        setMessages(prev => [...prev, { id: modelMessageId, role: 'model', content: '' }]);
        try {
            let reply = '';
            for await (const chunk of sendMessageStream(chatInstance, text)) {
                reply += chunk.text;
                setMessages(prev => prev.map(msg => (msg.id === modelMessageId ? { ...msg, content: reply } : msg)));
            }
        } catch (error) {
            console.error(error);
            setMessages(prev => prev.map(msg => (msg.id === modelMessageId ? { ...msg, content: "Something went wrong with that answer. Try asking again." } : msg)));
        } finally {
            setIsLoading(false);
            inputRef.current?.focus();
        }
    };

    const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            send();
        }
    };

    return (
        <div className="flex flex-col h-[calc(100dvh-10rem)] md:h-[calc(100dvh-5rem)] rounded-card bg-surface border border-line overflow-hidden">
            <div className="flex items-center gap-3 px-5 py-4 border-b border-line">
                <span className="w-9 h-9 rounded-full bg-accent text-on-accent flex items-center justify-center"><ChatIcon className="w-5 h-5" /></span>
                <div>
                    <h1 className="font-semibold leading-tight">FusionBot</h1>
                    <p className="text-xs text-ink-3">Style answers from your profile and our style notes · {cloud ? 'Cloud AI: connected' : 'Answering on this device'}</p>
                </div>
            </div>
            <div ref={listRef} className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 space-y-4" role="log" aria-live="polite" aria-label="Conversation">
                {messages.map(msg => (
                    <motion.div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                        initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}>
                        <div className={`max-w-[85%] sm:max-w-lg px-4 py-3 rounded-2xl text-[0.9375rem] leading-relaxed whitespace-pre-wrap ${msg.role === 'user' ? 'bg-accent text-on-accent rounded-br-md' : 'bg-sunk text-ink rounded-bl-md'}`}>
                            {msg.content || <span className="inline-flex gap-1 py-1.5" aria-label="FusionBot is typing">{[0, 1, 2].map(i => <span key={i} className="w-1.5 h-1.5 rounded-full bg-ink-3 animate-pulse" style={{ animationDelay: `${i * 150}ms` }} />)}</span>}
                        </div>
                    </motion.div>
                ))}
                {messages.length === 1 && (
                    <div className="pt-2 flex flex-wrap gap-2" aria-label="Try asking">
                        {STARTERS.map(s => (
                            <button key={s} onClick={() => send(s)} className="text-sm px-3.5 py-2 rounded-full border border-line text-ink-2 hover:text-ink hover:border-ink-3 transition-colors">{s}</button>
                        ))}
                    </div>
                )}
            </div>
            <form onSubmit={e => { e.preventDefault(); send(); }} className="p-3 sm:p-4 border-t border-line">
                <div className="flex items-end gap-2 rounded-ctl border border-line bg-bg focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/25 transition-colors px-2 py-1.5">
                    <label htmlFor="chat-input" className="sr-only">Ask a style question</label>
                    <textarea id="chat-input" ref={inputRef} value={input} onChange={e => setInput(e.target.value)} onKeyDown={handleKeyDown}
                        placeholder="Ask a style question" rows={1} disabled={isLoading}
                        className="flex-1 resize-none bg-transparent px-2 py-2 text-ink placeholder:text-ink-3 focus:outline-none focus-visible:outline-none max-h-32" />
                    <button type="submit" disabled={isLoading || !input.trim()} aria-label="Send"
                        className="w-10 h-10 shrink-0 rounded-ctl bg-accent text-on-accent flex items-center justify-center disabled:opacity-40 transition-opacity">
                        <SendIcon className="w-5 h-5" />
                    </button>
                </div>
            </form>
        </div>
    );
};
