// Outfit Studio: ask for looks by mood and occasion (or around a piece from your wardrobe), filter and page through
// the ranked list, compare two or three side by side, and open one on the Studio stage to change it piece by piece.
import React, { useState, useCallback, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { LookCard, LookCardSkeleton, OutfitCard, OutfitSkeleton, SaveLookButton } from '../components/OutfitCard';
import { LookDetail } from '../components/LookDetail';
import { CompareTray, useCompare } from '../components/Compare';
import { describeLook, pieceFromWardrobe, piecesFromItems, rankOutfits, type OutfitRequest, type RankedOutfit } from '../services/styleEngine';
import { compatibility } from '../services/studio';
import { OCCASION_CHOICES, tasteFromPreferences } from '../services/personalise';
import { useProfile } from '../contexts/ProfileContext';
import { useFeatureState, type StylistList } from '../contexts/FeatureStateContext';
import { useFeedback } from '../contexts/useFeedback';
import { useToast } from '../components/Toast';
import { Button, Chip, ErrorNote, PageHeader, ProductImage, Switch, fieldClass } from '../components/ui';
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon, RefreshIcon, SparkIcon } from '../components/Icons';
import { dur, ease } from '../components/motion';

const occasions = ['Casual Hangout', 'Date Night', 'Office / Professional', 'Formal Event', 'Creative / Artsy', 'Workout / Fitness', 'Cozy Day In'];
const IDEAS = ['Rainy Monday, want to feel put together', 'Beach day, bright colours', "Cousin's wedding", 'All black, a bit edgy', 'Cosy Sunday in pastels'];
const LIST_SIZE = 24;
const PAGE = 9;

type ListFilters = { style: string; colour: string; season: string };
const NO_FILTERS: ListFilters = { style: '', colour: '', season: '' };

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
    const compare = useCompare();
    const [params, setParams] = useSearchParams();
    const ready = wardrobe.filter(w => w.available !== false).length;
    const resultRef = useRef<HTMLDivElement>(null);

    const [mood, setMood] = useState<string>('');
    const [occasion, setOccasion] = useState<string>('');
    const [useWardrobe, setUseWardrobe] = useState<boolean>(false);
    const [page, setPage] = useState(0);
    const [filters, setFilters] = useState<ListFilters>(NO_FILTERS);
    const [openedLook, setOpenedLook] = useState<RankedOutfit | null>(null);

    // Your onboarding occasions come first.
    const mine = preferences.occasions.map(id => OCCASION_CHOICES.find(o => o.id === id)?.occasion).filter((o): o is string => !!o);
    const ordered = [...new Set([...mine, ...occasions])];
    const baseReq: OutfitRequest = { gender, wardrobe, styleDNA: styleDNA ?? undefined, bodyProfile: bodyProfile ?? undefined,
        taste: tasteFromPreferences(preferences) };
    const openedPieces = opened ? piecesFromItems(opened.items, wardrobe) : null;
    const anchorItem = wardrobe.find(w => w.id === params.get('piece'));

    // A look opened from Home, Saved or Recently viewed: find its pieces so it can be changed here too.
    useEffect(() => {
        setOpenedLook(null);
        if (openedPieces) describeLook(openedPieces, { ...baseReq, feedback: fb.model }, { name: opened!.name }).then(l => { setOpenedLook(l); showLook(); }).catch(console.error);
    }, [opened]); // eslint-disable-line react-hooks/exhaustive-deps

    const scrollToResult = () => requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    // An opened look sits below the form: bring it into view and move focus to it, so keyboard and screen reader users land on it.
    const showLook = () => requestAnimationFrame(() => { resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); resultRef.current?.focus({ preventScroll: true }); });

    const run = useCallback(async (make: () => Promise<StylistList>, done: string) => {
        setIsLoading(true);
        setError(null);
        setOpen(null);
        setOpened(null);
        compare.clear();
        try {
            const next = await make();
            if (!next.outfits.length) throw new Error("We couldn't put a look together for that. Try a different occasion.");
            setList(next);
            setPage(0);
            setFilters(NO_FILTERS);
            toast(done);
            scrollToResult();
        } catch (e: unknown) {
            console.error(e);
            setError(e instanceof Error && e.message.startsWith('We ') ? e.message : "We couldn't style that. Try again, or try a different occasion.");
        } finally {
            setIsLoading(false);
        }
    }, [setIsLoading, setError, setOpen, setOpened, setList, toast]); // eslint-disable-line react-hooks/exhaustive-deps

    // "Style this piece" from the wardrobe: looks built around one of your own pieces.
    useEffect(() => {
        if (!anchorItem || !fb.ready) return;
        const req: OutfitRequest = { ...baseReq, useWardrobe: true, anchor: pieceFromWardrobe(anchorItem), mood: '', occasion: '' };
        run(async () => ({ req, seed: 1, similarTo: undefined, outfits: await rankOutfits({ ...req, feedback: fb.model }, { n: LIST_SIZE, seed: 1 }) }), `Looks built around your ${anchorItem.name}`);
    }, [anchorItem?.id, fb.ready]); // eslint-disable-line react-hooks/exhaustive-deps

    const handleGenerate = () => {
        if (!mood.trim() && !occasion) {
            setError('Describe your mood or pick an occasion first.');
            return;
        }
        if (anchorItem) setParams({}, { replace: true });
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

    // Hidden looks and pieces leave the list straight away; then the list filters apply.
    const visible = (list?.outfits ?? []).filter(o => !fb.model.hiddenLooks.has(o.key) && !o.pieces.some(p => fb.model.hiddenPieces.has(p.image)));
    const facets = {
        style: [...new Set(visible.map(o => o.style))].sort(),
        colour: [...new Set(visible.flatMap(o => o.palette.map(c => c.name)))].sort(),
        season: [...new Set(visible.map(o => o.season))].sort(),
    };
    const filtered = visible.filter(o => (!filters.style || o.style === filters.style) && (!filters.colour || o.palette.some(c => c.name === filters.colour))
        && (!filters.season || o.season === filters.season));
    const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
    const pageLooks = filtered.slice(page * PAGE, page * PAGE + PAGE);
    const anyFilter = !!(filters.style || filters.colour || filters.season);
    const setFilter = (k: keyof ListFilters, v: string) => { setFilters(f => ({ ...f, [k]: v })); setPage(0); };

    const detail = open ?? openedLook;
    const replace = (look: RankedOutfit) => {
        if (open) {
            compare.update(look, open.key);
            setOpen(look);
            setList(l => l && { ...l, outfits: l.outfits.map(o => (o.key === open.key ? look : o)) });
        } else setOpenedLook(look);
    };
    const goPage = (n: number) => { setPage(n); scrollToResult(); };

    return (
        <div>
            <PageHeader title="Outfit Studio" intro="Tell us how you feel or where you're going. We build complete outfits from real pieces, best match first, and you change them piece by piece." />

            <form className="grid lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-x-12 gap-y-8" onSubmit={e => { e.preventDefault(); handleGenerate(); }}>
                <div>
                    <label htmlFor="mood" className="block display text-2xl mb-3">Your mood or plans</label>
                    <textarea id="mood" value={mood} onChange={(e) => setMood(e.target.value)} disabled={isLoading} rows={3}
                        placeholder="For example: first day at a new job, want to look sharp but relaxed"
                        className={`${fieldClass} h-auto py-3.5 resize-none text-base`} />
                    <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3" aria-label="Ideas">
                        {IDEAS.map(i => (
                            <button key={i} type="button" onClick={() => setMood(i)} disabled={isLoading} className="text-sm text-ink-2 hover:text-ink link-quiet py-1">{i}</button>
                        ))}
                    </div>
                </div>
                <div className="space-y-6">
                    <div role="group" aria-labelledby="occ-label">
                        <p id="occ-label" className="display text-2xl mb-3">Occasion</p>
                        <div className="flex flex-wrap gap-2">
                            {ordered.map(o => <Chip key={o} selected={occasion === o} disabled={isLoading} onClick={() => setOccasion(occasion === o ? '' : o)}>{o}</Chip>)}
                        </div>
                    </div>
                    <Switch checked={useWardrobe} onChange={setUseWardrobe} disabled={isLoading} label="Use my wardrobe"
                        description={ready ? `Start from the ${ready} ready-to-wear piece${ready === 1 ? '' : 's'} you've added, then fill gaps from the catalogue.` : wardrobe.length ? 'None of your pieces is marked ready to wear, so pieces will come from the catalogue.' : 'Your wardrobe is empty, so pieces will come from the catalogue.'} />
                </div>
                <div className="lg:col-span-2 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
                    {error && <div className="sm:order-last flex-1"><ErrorNote>{error}</ErrorNote></div>}
                    <Button type="submit" size="lg" disabled={isLoading} className="sm:min-w-56"><SparkIcon className="w-5 h-5" />{isLoading ? 'Styling…' : 'Style me'}</Button>
                    {(mood || occasion) && !isLoading && <Button variant="ghost" size="lg" onClick={() => { setMood(''); setOccasion(''); setError(null); }}>Clear</Button>}
                </div>
            </form>

            {anchorItem && !detail && (
                <div className="mt-10 flex items-center gap-4 border-y border-line py-4">
                    <ProductImage src={anchorItem.imageUrl} alt="" contain={false} className="w-14 h-16 shrink-0" />
                    <p className="text-sm text-ink-2 flex-1">Every look below is built around your <span className="text-ink">{anchorItem.name}</span>.</p>
                    <Button variant="ghost" size="sm" onClick={() => setParams({}, { replace: true })}><CloseIcon className="w-4 h-4" />Stop</Button>
                </div>
            )}

            <div ref={resultRef} tabIndex={-1} className="scroll-mt-24 mt-14 outline-none">
                {isLoading ? (
                    <>
                        <p role="status" className="text-sm text-ink-2 mb-6">Picking pieces for you…</p>
                        <ul className="grid gap-x-6 gap-y-12 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map(i => <li key={i}><LookCardSkeleton /></li>)}</ul>
                    </>
                ) : detail ? (
                    <LookDetail look={detail} req={list && open ? list.req : baseReq} onChange={replace} onSimilar={similar}
                        reference={open && list ? list.outfits : []} onRegenerate={list ? regenerate : undefined}
                        compare={open ? compare.propsFor(open) : undefined}
                        onBack={open && list ? () => { setOpen(null); scrollToResult(); } : undefined}
                        onHidden={() => { if (open) { setOpen(null); scrollToResult(); } else setOpened(null); }} />
                ) : opened ? (
                    // While a stored look is read back show a placeholder; a look whose pieces are gone is shown as it was saved.
                    openedPieces ? <OutfitSkeleton /> : <OutfitCard outfit={opened} actions={<SaveLookButton items={opened.items} getLook={() => opened} />} />
                ) : list && visible.length ? (
                    <section aria-labelledby="list-h">
                        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between mb-6">
                            <div>
                                <h2 id="list-h" className="display text-3xl md:text-4xl">{list.similarTo ? `Looks like the ${list.similarTo}` : anchorItem ? `Around your ${anchorItem.name}` : `${visible.length} looks for you`}</h2>
                                <p className="text-sm text-ink-3 mt-2">Best match first. The number on each look is its compatibility out of 100. Open one to change it, or pick up to three to compare.</p>
                            </div>
                            <Button variant="secondary" size="sm" onClick={regenerate}><RefreshIcon className="w-4 h-4" />Regenerate</Button>
                        </div>
                        <div role="group" aria-label="Filter these looks" className="flex flex-wrap items-center gap-2 mb-10 pb-6 border-b border-line">
                            {(['style', 'colour', 'season'] as const).map(k => (
                                <label key={k} className="relative">
                                    <span className="sr-only">{k}</span>
                                    <select name={`list-${k}`} value={filters[k]} onChange={e => setFilter(k, e.target.value)}
                                        className={`h-10 coarse:h-11 pl-4 pr-9 rounded-full border text-sm bg-transparent appearance-none ${filters[k] ? 'border-ink text-ink' : 'border-ink/20 text-ink-2'}`}>
                                        <option value="">{k === 'style' ? 'Any style' : k === 'colour' ? 'Any colour' : 'Any season'}</option>
                                        {facets[k].map(v => <option key={v} value={v}>{v}</option>)}
                                    </select>
                                    <ChevronRightIcon className="w-4 h-4 rotate-90 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-ink-3" />
                                </label>
                            ))}
                            {anyFilter && <Button variant="ghost" size="sm" onClick={() => { setFilters(NO_FILTERS); setPage(0); }}>Clear filters</Button>}
                            <span className="ml-auto text-sm text-ink-3 num" aria-live="polite">{filtered.length} of {visible.length}</span>
                        </div>
                        {filtered.length ? (
                            <AnimatePresence mode="wait">
                                <motion.ul key={`${page}-${JSON.stringify(filters)}`} className="grid gap-x-6 gap-y-14 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
                                    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: dur.fast, ease: ease.out }}>
                                    {pageLooks.map((o, i) => (
                                        <li key={o.key} className={i % 3 === 1 ? 'lg:mt-16' : ''}>
                                            <LookCard look={o} score={compatibility(o, list.outfits).score} compare={compare.propsFor(o)} onOpen={() => { setOpen(o); showLook(); }} />
                                        </li>
                                    ))}
                                </motion.ul>
                            </AnimatePresence>
                        ) : (
                            <p className="text-ink-2">No look in this list matches those filters. <button className="underline" onClick={() => setFilters(NO_FILTERS)}>Clear them</button>.</p>
                        )}
                        {pages > 1 && (
                            <nav aria-label="Pages" className="flex items-center justify-center gap-2 mt-16">
                                <Button variant="ghost" size="sm" disabled={page === 0} onClick={() => goPage(page - 1)} aria-label="Previous page"><ChevronLeftIcon className="w-4 h-4" /></Button>
                                {Array.from({ length: pages }, (_, n) => (
                                    <button key={n} onClick={() => goPage(n)} aria-current={n === page ? 'page' : undefined} aria-label={`Page ${n + 1}`}
                                        className={`w-10 h-10 coarse:w-11 coarse:h-11 num text-sm rounded-full transition-colors ${n === page ? 'bg-ink text-bg' : 'text-ink-2 hover:text-ink hover:bg-ink/5'}`}>{n + 1}</button>
                                ))}
                                <Button variant="ghost" size="sm" disabled={page >= pages - 1} onClick={() => goPage(page + 1)} aria-label="Next page"><ChevronRightIcon className="w-4 h-4" /></Button>
                            </nav>
                        )}
                    </section>
                ) : list ? (
                    <ErrorNote action={<Button size="sm" variant="secondary" onClick={regenerate}>New looks</Button>}>You've hidden every look in this list.</ErrorNote>
                ) : null}
            </div>
            <CompareTray compare={compare} reference={list?.outfits ?? []} onOpenLook={l => { setOpen(l); showLook(); }} />
        </div>
    );
};
