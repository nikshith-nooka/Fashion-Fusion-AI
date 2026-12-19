import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { startChat, sendMessageStream, looksForPhoto, SOURCE_LABEL, type AnswerSource, type ChatSession } from '../services/chat';
import { analyzeClothingImage } from '../services/garments';
import { generateImageForOutfit } from '../services/collage';
import { useProfile } from '../contexts/ProfileContext';
import { useCloudAI } from '../services/cloudAI';
import { useOpenLook } from '../contexts/FeatureStateContext';
import { useToast } from '../components/Toast';
import { LookStrip } from '../components/OutfitCard';
import { Button } from '../components/ui';
import { dur, ease } from '../components/motion';
import { AlertIcon, CameraIcon, SendIcon, TrashIcon } from '../components/Icons';
import type { RankedOutfit } from '../services/styleEngine';
import type { ChatMessage, WardrobeItem } from '../types';

type Msg = ChatMessage & { looks?: RankedOutfit[]; photo?: string; error?: boolean; addable?: boolean; source?: AnswerSource };

/** Each prompt maps to an answer the bot really gives (see the "suggested prompts" tests). */
const PROMPTS = ['What should I wear today?', 'What should I wear to a college event?', 'Match these black trousers', 'Give me five combinations from my wardrobe', 'How do I build a minimal wardrobe?'];
const MAX_KEPT = 40;
const keyFor = (uid: string) => `ff-chat:${uid}`;

/** Past messages for this person, from this browser. Photos are not kept, only the words and the looks. */
function loadHistory(uid: string): Msg[] {
  try {
    const raw = localStorage.getItem(keyFor(uid));
    return raw ? (JSON.parse(raw) as Msg[]).filter(m => m.content) : [];
  } catch { return []; }
}
function saveHistory(uid: string, msgs: Msg[]) {
  const kept = msgs.filter(m => m.content && !m.error).slice(-MAX_KEPT).map(({ photo: _p, addable: _a, ...m }) => m);
  try { localStorage.setItem(keyFor(uid), JSON.stringify(kept)); }
  catch {
    // Over the storage quota (looks with your own photos are large): keep the words only.
    try { localStorage.setItem(keyFor(uid), JSON.stringify(kept.map(({ looks: _l, ...m }) => m))); } catch { /* storage unavailable */ }
  }
}

const InlineLook: React.FC<{ look: RankedOutfit }> = ({ look }) => {
  const showLook = useOpenLook();
  const [busy, setBusy] = useState(false);
  const open = async () => {
    setBusy(true);
    try { showLook({ name: look.name, description: look.description, items: look.items, imagePrompt: look.imagePrompt, imageUrl: await generateImageForOutfit(look.pieces) }); }
    catch (e) { console.error(e); setBusy(false); }
  };
  return (
    <li className="w-60 shrink-0 snap-start">
      <button onClick={open} disabled={busy} className="group text-left w-full">
        <LookStrip items={look.items} className="aspect-[2/1]" />
        <span className="block display text-lg mt-2 leading-snug line-clamp-1 group-hover:underline decoration-1 underline-offset-4">{look.name}</span>
        <span className="block text-xs text-ink-3 mt-0.5">{busy ? 'Opening…' : 'Open in the Studio'}</span>
      </button>
    </li>
  );
};

export const FusionBot: React.FC = () => {
  const profile = useProfile();
  const { uid, username, addWardrobeItem } = profile;
  const toast = useToast();
  const [session, setSession] = useState<ChatSession | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const cloud = useCloudAI(isLoading);
  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const files = useRef(new Map<string, { file: File; data: Omit<WardrobeItem, 'id' | 'imageUrl'> }>());

  // A fresh session per person, seeded with what they asked before so follow-ups have context.
  useEffect(() => {
    const past = loadHistory(uid);
    const s = startChat(profile);
    s.history = past.map(({ id, role, content }) => ({ id, role, content }));
    setSession(s);
    setMessages(past);
  }, [uid]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (session) session.profile = profile; }, [session, profile]);
  useEffect(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' }); }, [messages]);
  useEffect(() => { if (!isLoading && session) saveHistory(uid, messages); }, [isLoading, messages, uid, session]);

  const update = (id: string, patch: Partial<Msg>) => setMessages(prev => prev.map(m => (m.id === id ? { ...m, ...patch } : m)));

  const send = async (text = input) => {
    if (!text.trim() || isLoading || !session) return;
    const id = Date.now().toString();
    setMessages(prev => [...prev, { id: `${id}u`, role: 'user', content: text }, { id: `${id}m`, role: 'model', content: '' }]);
    setInput('');
    setIsLoading(true);
    try {
      let reply = '';
      for await (const chunk of sendMessageStream(session, text)) {
        reply += chunk.text;
        update(`${id}m`, { content: reply, ...(chunk.looks ? { looks: chunk.looks } : {}), ...(chunk.source ? { source: chunk.source } : {}) });
      }
    } catch (error) {
      console.error(error);
      update(`${id}m`, { content: 'Something went wrong with that answer. Try asking again.', error: true });
    } finally {
      setIsLoading(false);
      inputRef.current?.focus();
    }
  };

  // A photo goes to the wardrobe reader on this device; looks are built around what it reads.
  const sendPhoto = async (file: File) => {
    if (!session) return;
    const id = Date.now().toString();
    const photo = URL.createObjectURL(file);
    setMessages(prev => [...prev, { id: `${id}u`, role: 'user', content: 'Style this piece', photo }, { id: `${id}m`, role: 'model', content: '' }]);
    setIsLoading(true);
    try {
      const { features: _f, ...data } = await analyzeClothingImage(file);
      files.current.set(`${id}m`, { file, data });
      const r = await looksForPhoto(session, { ...data, id: `photo-${id}`, imageUrl: photo });
      update(`${id}m`, { content: r.text, looks: r.looks, addable: true, source: r.source });
    } catch (e) {
      console.error(e);
      update(`${id}m`, { content: "I couldn't read that photo. Try a clear, well-lit picture of one piece on a plain background.", error: true });
    } finally {
      setIsLoading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const addToWardrobe = async (msgId: string) => {
    const f = files.current.get(msgId);
    if (!f) return;
    try {
      await addWardrobeItem(f.data, f.file);
      files.current.delete(msgId);
      update(msgId, { addable: false });
      toast(`Added ${f.data.name} to your wardrobe`);
    } catch (e) { console.error(e); toast("Couldn't add it to your wardrobe. Try again.", 'error'); }
  };

  const clear = () => {
    setMessages([]);
    if (session) session.history = [];
    try { localStorage.removeItem(keyFor(uid)); } catch { /* storage unavailable */ }
  };

  return (
    <div className="flex flex-col h-[calc(100dvh-11rem)] lg:h-[calc(100dvh-8rem)]">
      <header className="flex items-end justify-between gap-4 pb-4 border-b border-line">
        <div>
          <h1 className="display text-3xl sm:text-4xl md:text-5xl">FusionBot</h1>
          <p className="text-xs sm:text-sm text-ink-3 mt-2 flex items-baseline gap-2">
            <span className={`w-2 h-2 rounded-full shrink-0 self-center ${cloud ? 'bg-ok' : 'bg-ink-3'}`} aria-hidden="true" />
            {cloud === null ? 'Checking for cloud AI…' : cloud ? 'Cloud AI: connected' : 'Cloud AI: not connected — answering on this device'}
          </p>
        </div>
        {messages.length > 0 && <Button variant="ghost" size="sm" onClick={clear} disabled={isLoading}><TrashIcon className="w-4 h-4" /><span className="sr-only sm:not-sr-only">Clear chat</span></Button>}
      </header>

      <div ref={listRef} className="flex-1 overflow-y-auto py-8 space-y-8" role="log" aria-live="polite" aria-label="Conversation">
        {messages.length === 0 && (
          <div className="max-w-xl">
            <p className="display text-3xl">Hi {username === 'Guest' ? 'there' : username}.</p>
            <p className="text-ink-2 mt-3">Ask what to wear somewhere, what goes with a piece you own, or send a photo of one piece. Answers come from your profile, your wardrobe and the catalogue.</p>
            <ul className="mt-8 border-t border-line" aria-label="Try asking">
              {PROMPTS.map(s => (
                <li key={s} className="border-b border-line">
                  <button onClick={() => send(s)} className="w-full text-left py-4 min-h-11 display text-xl can-hover:hover:pl-2 transition-[padding] duration-200 ease-out">{s}</button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <AnimatePresence initial={false}>
          {messages.map(msg => (
            <motion.div key={msg.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: dur.base, ease: ease.out }}
              className={msg.role === 'user' ? 'flex justify-end' : ''}>
              {msg.role === 'user' ? (
                <div className="max-w-[85%] sm:max-w-md">
                  {msg.photo && <img src={msg.photo} alt="Your photo" className="w-40 aspect-[4/5] object-cover rounded-card ml-auto mb-2" />}
                  <p className="bg-ink text-bg px-4 py-3 rounded-card leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                </div>
              ) : (
                <div className="max-w-2xl">
                  {msg.content ? (
                    msg.error
                      ? <p className="flex items-start gap-2 leading-relaxed whitespace-pre-wrap text-danger"><AlertIcon className="mt-1 h-4 w-4 shrink-0" />{msg.content}</p>
                      : <p className="leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                  ) : (
                    <span className="inline-flex gap-1.5 py-2" role="status" aria-label="FusionBot is answering">
                      {[0, 1, 2].map(i => <span key={i} className="w-1.5 h-1.5 rounded-full bg-ink-3 animate-pulse" style={{ animationDelay: `${i * 150}ms` }} />)}
                    </span>
                  )}
                  {msg.source && msg.content && !msg.error && (
                    <p className="mt-2 text-xs text-ink-3"><Link to="/about" className="link-quiet">Source: {SOURCE_LABEL[msg.source]}</Link></p>
                  )}
                  {!!msg.looks?.length && (
                    <ul className="rail flex gap-4 overflow-x-auto mt-4 pb-1" aria-label="Looks">
                      {msg.looks.map(l => <InlineLook key={l.key} look={l} />)}
                    </ul>
                  )}
                  {msg.addable && files.current.has(msg.id) && (
                    <Button size="sm" variant="secondary" className="mt-4" onClick={() => addToWardrobe(msg.id)}>Add this piece to my wardrobe</Button>
                  )}
                </div>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      <form onSubmit={e => { e.preventDefault(); send(); }} className="pt-3 border-t border-line">
        <input ref={fileRef} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true"
          onChange={e => { const f = e.target.files?.[0]; if (f) sendPhoto(f); }} />
        <div className="flex items-end gap-2 rounded-ctl border border-line bg-surface focus-within:border-ink transition-colors px-2 py-1.5">
          <button type="button" onClick={() => fileRef.current?.click()} disabled={isLoading} aria-label="Send a photo of one piece" title="Send a photo of one piece"
            className="w-11 h-11 shrink-0 rounded-ctl flex items-center justify-center text-ink-2 hover:text-ink hover:bg-sunk disabled:opacity-40 transition-colors">
            <CameraIcon className="w-5 h-5" />
          </button>
          <label htmlFor="chat-input" className="sr-only">Ask a style question</label>
          <textarea id="chat-input" ref={inputRef} value={input} onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
            placeholder="Ask a style question" rows={1} disabled={isLoading}
            className="flex-1 resize-none bg-transparent px-2 py-2.5 text-ink placeholder:text-ink-3 focus:outline-none focus-visible:outline-none max-h-32" />
          <button type="submit" disabled={isLoading || !input.trim()} aria-label="Send"
            className="w-11 h-11 shrink-0 rounded-ctl bg-ink text-bg flex items-center justify-center disabled:opacity-30 transition-opacity active:scale-95">
            <SendIcon className="w-5 h-5" />
          </button>
        </div>
      </form>
    </div>
  );
};
