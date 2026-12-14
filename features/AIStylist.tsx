import React, { useState, useCallback, useEffect, useRef } from 'react';
import { OutfitCard, OutfitSkeleton, SaveLookButton } from '../components/OutfitCard';
import { addRecent } from '../services/dbService';
import { generateOutfitsForMood } from '../services/styleEngine';
import { generateImageForOutfit } from '../services/collage';
import { OCCASION_CHOICES, tasteFromPreferences } from '../services/personalise';
import { useProfile } from '../contexts/ProfileContext';
import { useFeatureState } from '../contexts/FeatureStateContext';
import { useToast } from '../components/Toast';
import { Button, Chip, ErrorNote, PageHeader, Switch, fieldClass } from '../components/ui';
import { ShuffleIcon, SparkIcon } from '../components/Icons';

const occasions = ['Casual Hangout', 'Date Night', 'Office / Professional', 'Formal Event', 'Creative / Artsy', 'Workout / Fitness', 'Cozy Day In'];
const IDEAS = ['Rainy Monday, want to feel put together', 'Beach day, bright colours', 'Cousin\'s wedding', 'All black, a bit edgy', 'Cosy Sunday in pastels'];

export const AIStylist: React.FC = () => {
    const { uid, styleDNA, bodyProfile, gender, wardrobe, preferences } = useProfile();
    const {
        stylistResult: outfit, setStylistResult: setOutfit,
        isStylistLoading: isLoading, setIsStylistLoading: setIsLoading,
        stylistError: error, setStylistError: setError,
    } = useFeatureState();
    const toast = useToast();
    const resultRef = useRef<HTMLDivElement>(null);

    const [mood, setMood] = useState<string>('');
    const [occasion, setOccasion] = useState<string>('');
    const [useWardrobe, setUseWardrobe] = useState<boolean>(false);
    const [loadingText, setLoadingText] = useState<string>('');

    // Every look shown here, wherever it came from, goes to the top of "Recently viewed".
    useEffect(() => { if (outfit) addRecent(uid, outfit).catch(console.error); }, [outfit, uid]);

    // Your onboarding occasions come first.
    const mine = preferences.occasions.map(id => OCCASION_CHOICES.find(o => o.id === id)?.occasion).filter((o): o is string => !!o);
    const ordered = [...new Set([...mine, ...occasions])];

    const handleGenerate = useCallback(async () => {
        if (!mood.trim() && !occasion) {
            setError('Describe your mood or pick an occasion first.');
            return;
        }
        setIsLoading(true);
        setError(null);
        setOutfit(null);
        try {
            setLoadingText('Picking pieces for you…');
            const outfitIdea = await generateOutfitsForMood(mood, occasion, gender, useWardrobe, wardrobe, styleDNA ?? undefined, bodyProfile ?? undefined,
                undefined, undefined, tasteFromPreferences(preferences));
            setLoadingText('Laying out your look…');
            const { pieces, ...outfitData } = outfitIdea;
            const mainImageUrl = await generateImageForOutfit(pieces);
            setOutfit({ ...outfitData, imageUrl: mainImageUrl });
            toast('Your look is ready');
            requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
        } catch (e: unknown) {
            console.error(e);
            setError(e instanceof Error && e.message.startsWith('We ') ? e.message : "We couldn't style that. Try again, or try a different occasion.");
        } finally {
            setIsLoading(false);
            setLoadingText('');
        }
    }, [mood, occasion, gender, useWardrobe, wardrobe, styleDNA, bodyProfile, preferences, setIsLoading, setError, setOutfit, toast]);

    return (
        <div>
            <PageHeader title="Stylist" intro="Tell us how you feel or where you're going. We put a full outfit together from real pieces." />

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
                    description={wardrobe.length ? `Start from the ${wardrobe.length} piece${wardrobe.length === 1 ? '' : 's'} you've added, then fill gaps from the catalogue.` : 'Your wardrobe is empty, so pieces will come from the catalogue.'} />
                {error && <ErrorNote>{error}</ErrorNote>}
                <div className="flex flex-col sm:flex-row gap-3">
                    <Button type="submit" size="lg" disabled={isLoading} className="sm:min-w-48"><SparkIcon className="w-5 h-5" />{isLoading ? 'Styling…' : 'Style me'}</Button>
                    {(mood || occasion) && !isLoading && <Button variant="ghost" size="lg" onClick={() => { setMood(''); setOccasion(''); setError(null); }}>Clear</Button>}
                </div>
            </form>

            <div ref={resultRef} className="scroll-mt-6 mt-12">
                {isLoading && (
                    <>
                        <p role="status" className="text-sm text-ink-2 mb-6">{loadingText}</p>
                        <OutfitSkeleton />
                    </>
                )}
                {!isLoading && outfit && (
                    <OutfitCard outfit={outfit} actions={<>
                        <SaveLookButton items={outfit.items} getLook={() => outfit} />
                        {(mood.trim() || occasion) && <Button variant="secondary" size="sm" onClick={handleGenerate}><ShuffleIcon className="w-4 h-4" />Another look</Button>}
                    </>} />
                )}
            </div>
        </div>
    );
};
