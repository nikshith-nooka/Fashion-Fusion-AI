import React, { useState, useCallback, useEffect, useRef } from 'react';
import { LookCard, LookCardSkeleton, OutfitCard, OutfitSkeleton, SaveLookButton } from '../components/OutfitCard';
import { LookDetail } from '../components/LookDetail';
import { describeLook, piecesFromItems, rankOutfits, type OutfitRequest, type RankedOutfit } from '../services/styleEngine';
import { OCCASION_CHOICES, tasteFromPreferences } from '../services/personalise';
import { useProfile } from '../contexts/ProfileContext';
import { useFeatureState, type StylistList } from '../contexts/FeatureStateContext';
import { useFeedback } from '../contexts/useFeedback';
import { useToast } from '../components/Toast';
import { Button, Chip, ErrorNote, PageHeader, Switch, fieldClass } from '../components/ui';
import { ShuffleIcon, SparkIcon } from '../components/Icons';

const occasions = ['Casual Hangout', 'Date Night', 'Office / Professional', 'Formal Event', 'Creative / Artsy', 'Workout / Fitness', 'Cozy Day In'];
const IDEAS = ['Rainy Monday, want to feel put together', 'Beach day, bright colours', 'Cousin\'s wedding', 'All black, a bit edgy', 'Cosy Sunday in pastels'];
const LIST_SIZE = 24;
const PAGE = 12;

export const AIStylist: React.FC = () => {
    const { styleDNA, bodyProfile, gender, wardrobe, preferences } = useProfile();
    const {
        stylistResult: opened, setStylistResult: setOpened,
        isStylistLoading: isLoading, setIsStylistLoading: setIsLoading,
        stylistError: error, setStylistError: setError,
        stylistList: list, setStylistList: setList,
        stylistOpen: open, setStylistOpen: setOpen,
    } = useFeatureState();
    const fb = useFeedback();
    const toast = useToast();
    const ready = wardrobe.filter(w => w.available !== false).length;
    const resultRef = useRef<HTMLDivElement>(null);

    const [mood, setMood] = useState<string>('');
    const [occasion, setOccasion] = useState<string>('');
    const [useWardrobe, setUseWardrobe] = useState<boolean>(false);
    const [shown, setShown] = useState(PAGE);
    const [openedLook, setOpenedLook] = useState<RankedOutfit | null>(null);

    // Your onboarding occasions come first.
    const mine = preferences.occasions.map(id => OCCASION_CHOICES.find(o => o.id === id)?.occasion).filter((o): o is string => !!o);
    const ordered = [...new Set([...mine, ...occasions])];
    const baseReq: OutfitRequest = { gender, wardrobe, styleDNA: styleDNA ?? undefined, bodyProfile: bodyProfile ?? undefined,
        taste: tasteFromPreferences(preferences) };
    const openedPieces = opened ? piecesFromItems(opened.items, wardrobe) : null;

    // A look opened from Home, Saved or Recently viewed: find its pieces so it can be changed here too.
    useEffect(() => {
        setOpenedLook(null);
        if (openedPieces) describeLook(openedPieces, { ...baseReq, feedback: fb.model }, { name: opened!.name }).then(setOpenedLook).catch(console.error);
    }, [opened]); // eslint-disable-line react-hooks/exhaustive-deps

    const scrollToResult = () => requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));

    const run = useCallback(async (make: () => Promise<StylistList>, done: string) => {
        setIsLoading(true);
        setError(null);
        setOpen(null);
        setOpened(null);
        try {
            const next = await make();
            if (!next.outfits.length) throw new Error("We couldn't put a look together for that. Try a different occasion.");
            setList(next);
            setShown(PAGE);
            toast(done);
            scrollToResult();
        } catch (e: unknown) {
            console.error(e);
            setError(e instanceof Error && e.message.startsWith('We ') ? e.message : "We couldn't style that. Try again, or try a different occasion.");
        } finally {
            setIsLoading(false);
        }
    }, [setIsLoading, setError, setOpen, setOpened, setList, toast]);

    const handleGenerate = () => {
        if (!mood.trim() && !occasion) {
            setError('Describe your mood or pick an occasion first.');
            return;
        }
        const req: OutfitRequest = { ...baseReq, mood, occasion, useWardrobe };
        const seed = Date.now() % 100000;
        run(async () => ({ req, seed, outfits: await rankOutfits({ ...req, feedback: fb.model }, { n: LIST_SIZE, seed }) }), 'Your looks are ready');
    };
    const regenerate = () => {
        if (!list) return;
        const seed = list.seed + 1;
        run(async () => ({ req: list.req, seed, outfits: await rankOutfits({ ...list.req, feedback: fb.model }, { n: LIST_SIZE, seed, avoid: list.outfits }) }), 'Here are new looks');
    };
    const similar = (look: RankedOutfit) => {
        const req = list?.req ?? baseReq;
        const seed = list?.seed ?? 1;
        run(async () => ({ req, seed, similarTo: look.name,
            outfits: await rankOutfits({ ...req, feedback: fb.model }, { n: LIST_SIZE, seed, like: look, avoid: [look] }) }), 'Here are looks like that one');
    };

    // Hidden looks and pieces leave the list straight away.
    const visible = (list?.outfits ?? []).filter(o => !fb.model.hiddenLooks.has(o.key) && !o.pieces.some(p => fb.model.hiddenPieces.has(p.image)));
    const detail = open ?? openedLook;
    const replace = (look: RankedOutfit) => {
        if (open) {
            setOpen(look);
            setList(l => l && { ...l, outfits: l.outfits.map(o => (o.key === open.key ? look : o)) });
        } else setOpenedLook(look);
    };

    return (
        <div>
            <PageHeader title="Stylist" intro="Tell us how you feel or where you're going. We put together full outfits from real pieces, best match first." />

            <form className="rounded-card bg-surface border border-line p-5 sm:p-6 space-y-6" onSubmit={e => { e.preventDefault(); handleGenerate(); }}>
                <div>
                    <label htmlFor="mood" className="block text-sm font-semibold mb-1.5">Your mood or plans</label>
                    <textarea id="mood" value={mood} onChange={(e) => setMood(e.target.value)} disabled={isLoading} rows={3}
                        placeholder="For example: first day at a new job, want to look sharp but relaxed"
                        className={`${fieldClass} h-auto py-3 resize-none`} />
                    <div className="flex flex-wrap gap-2 mt-3" aria-label="Ideas">
                        {IDEAS.map(i => (
                            <button key={i} type="button" onClick={() => setMood(i)} disabled={isLoading}
                                className="text-xs px-3 py-1.5 rounded-full bg-sunk text-ink-2 hover:text-ink transition-colors">{i}</button>
                        ))}
                    </div>
                </div>
                <div role="group" aria-labelledby="occ-label">
                    <p id="occ-label" className="text-sm font-semibold mb-3">Occasion</p>
                    <div className="flex flex-wrap gap-2">
                        {ordered.map(o => <Chip key={o} selected={occasion === o} disabled={isLoading} onClick={() => setOccasion(occasion === o ? '' : o)}>{o}</Chip>)}
                    </div>
                </div>
                <Switch checked={useWardrobe} onChange={setUseWardrobe} disabled={isLoading} label="Use my wardrobe"
                    description={ready ? `Start from the ${ready} ready-to-wear piece${ready === 1 ? '' : 's'} you've added, then fill gaps from the catalogue.` : wardrobe.length ? 'None of your pieces is marked ready to wear, so pieces will come from the catalogue.' : 'Your wardrobe is empty, so pieces will come from the catalogue.'} />
                {error && <ErrorNote>{error}</ErrorNote>}
                <div className="flex flex-col sm:flex-row gap-3">
                    <Button type="submit" size="lg" disabled={isLoading} className="sm:min-w-48"><SparkIcon className="w-5 h-5" />{isLoading ? 'Styling…' : 'Style me'}</Button>
                    {(mood || occasion) && !isLoading && <Button variant="ghost" size="lg" onClick={() => { setMood(''); setOccasion(''); setError(null); }}>Clear</Button>}
                </div>
            </form>

            <div ref={resultRef} className="scroll-mt-6 mt-12">
                {isLoading ? (
                    <>
                        <p role="status" className="text-sm text-ink-2 mb-6">Picking pieces for you…</p>
                        <ul className="grid gap-5 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map(i => <li key={i}><LookCardSkeleton /></li>)}</ul>
                    </>
                ) : detail ? (
                    <LookDetail look={detail} req={list && open ? list.req : baseReq} onChange={replace} onSimilar={similar}
                        onBack={open && list ? () => { setOpen(null); scrollToResult(); } : undefined}
                        onHidden={() => { if (open) { setOpen(null); scrollToResult(); } else setOpened(null); }} />
                ) : opened ? (
                    // While a stored look is read back show a placeholder; a look whose pieces are gone is shown as it was saved.
                    openedPieces ? <OutfitSkeleton /> : <OutfitCard outfit={opened} actions={<SaveLookButton items={opened.items} getLook={() => opened} />} />
                ) : list && visible.length ? (
                    <section aria-labelledby="list-h">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between mb-5">
                            <div>
                                <h2 id="list-h" className="text-xl font-semibold">{list.similarTo ? `Looks like the ${list.similarTo}` : `${visible.length} looks for you`}</h2>
                                <p className="text-sm text-ink-3 mt-1">Best match first. Open one to swap pieces, try other colours or tell us what you think.</p>
                            </div>
                            <Button variant="secondary" size="sm" onClick={regenerate}><ShuffleIcon className="w-4 h-4" />New looks</Button>
                        </div>
                        <ul className="grid gap-5 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
                            {visible.slice(0, shown).map(o => <li key={o.key}><LookCard look={o} onOpen={() => { setOpen(o); scrollToResult(); }} /></li>)}
                        </ul>
                        {visible.length > shown && (
                            <div className="flex justify-center mt-8"><Button variant="secondary" onClick={() => setShown(visible.length)}>Show {visible.length - shown} more looks</Button></div>
                        )}
                    </section>
                ) : list ? (
                    <ErrorNote action={<Button size="sm" variant="secondary" onClick={regenerate}>New looks</Button>}>You've hidden every look in this list.</ErrorNote>
                ) : null}
            </div>
        </div>
    );
};
