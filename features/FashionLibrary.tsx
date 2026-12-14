import React, { useRef, useState } from 'react';
import { getFashionStyleInfo, STYLES } from '../services/styleEngine';
import { useProfile } from '../contexts/ProfileContext';
import { Button, ErrorNote, PageHeader, ProductImage, ShopNote, Skeleton, fieldClass } from '../components/ui';
import { ExternalIcon, SearchIcon } from '../components/Icons';
import type { FashionStyleInfo } from '../types';

const ALL = [...STYLES].map(s => s.styleName).sort((a, b) => a.localeCompare(b));

export const FashionLibrary: React.FC = () => {
    const { gender } = useProfile();
    const [query, setQuery] = useState('');
    const [result, setResult] = useState<(FashionStyleInfo & { closestTo?: string }) | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const resultRef = useRef<HTMLDivElement>(null);

    const search = async (q = query) => {
        if (!q.trim()) {
            setError('Type a style name or describe a look to search.');
            return;
        }
        setQuery(q);
        setIsLoading(true);
        setError(null);
        setResult(null);
        try {
            setResult(await getFashionStyleInfo(q, gender));
            requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
        } catch (e) {
            console.error(e);
            setError("That search didn't work. Try again in a moment.");
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div>
            <PageHeader title="Style library" intro={`${ALL.length} styles, from Gorpcore to Grandmillennial. Search by name or describe a look, like "hiking clothes worn in the city".`} />

            <form role="search" onSubmit={e => { e.preventDefault(); search(); }} className="flex gap-2 max-w-2xl">
                <label htmlFor="style-q" className="sr-only">Search styles</label>
                <div className="relative flex-1">
                    <SearchIcon className="w-5 h-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3 pointer-events-none" />
                    <input id="style-q" type="search" value={query} onChange={e => setQuery(e.target.value)} disabled={isLoading}
                        placeholder="Y2K, cottagecore, old money…" className={`${fieldClass} h-12 pl-11`} />
                </div>
                <Button type="submit" size="lg" disabled={isLoading}>{isLoading ? 'Searching…' : 'Search'}</Button>
            </form>
            {error && <div className="mt-4 max-w-2xl"><ErrorNote>{error}</ErrorNote></div>}

            <div ref={resultRef} className="scroll-mt-6">
                {isLoading && (
                    <div className="mt-10 space-y-4" aria-hidden="true">
                        <Skeleton className="h-10 w-1/3" /><Skeleton className="h-4 w-full max-w-2xl" /><Skeleton className="h-4 w-5/6 max-w-2xl" />
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-6">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="aspect-[3/4] rounded-card" />)}</div>
                    </div>
                )}

                {result && !isLoading && (
                    <article className="mt-10">
                        {result.closestTo && (
                            <p className="text-sm text-ink-2 mb-3 rounded-ctl bg-sunk px-3 py-2 inline-block">We don't have "{result.closestTo}" yet. This is the closest style we know.</p>
                        )}
                        <h2 className="display text-3xl md:text-4xl">{result.styleName}</h2>
                        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] mt-6">
                            <div>
                                <p className="text-ink-2 leading-relaxed whitespace-pre-wrap max-w-prose">{result.description}</p>
                                <h3 className="text-sm font-semibold mt-8 mb-3">Key elements</h3>
                                <ul className="flex flex-wrap gap-2">
                                    {result.keyElements.map(t => <li key={t} className="text-sm px-3 py-1.5 rounded-full bg-sunk">{t}</li>)}
                                </ul>
                                {result.sources.map(s => (
                                    <a key={s.uri} href={s.uri} target="_blank" rel="noopener noreferrer" className="mt-8 inline-flex items-center gap-1.5 text-sm text-ink-2 hover:text-ink underline">
                                        {s.title} <ExternalIcon className="w-3.5 h-3.5" /><span className="sr-only">(opens in a new tab)</span>
                                    </a>
                                ))}
                            </div>
                            <div>
                                <h3 className="text-lg font-semibold mb-4">{result.shoppableLook.lookName} look</h3>
                                <ul className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                                    {result.shoppableLook.items.map((item, i) => (
                                        <li key={i}>
                                            {item.image && <ProductImage src={item.image} alt="" className="aspect-[3/4] rounded-card" />}
                                            <p className="text-sm font-medium mt-2 line-clamp-2">{item.name}</p>
                                            <a href={item.purchaseUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline">
                                                Search on Myntra <ExternalIcon className="w-3 h-3" /><span className="sr-only">(opens in a new tab)</span>
                                            </a>
                                        </li>
                                    ))}
                                </ul>
                                <ShopNote className="mt-5" />
                            </div>
                        </div>
                    </article>
                )}
            </div>

            <section aria-labelledby="browse-h" className="mt-14 pt-8 border-t border-line">
                <h2 id="browse-h" className="text-lg font-semibold mb-4">Browse every style</h2>
                <ul className="flex flex-wrap gap-2">
                    {ALL.map(s => (
                        <li key={s}>
                            <button onClick={() => search(s)} disabled={isLoading}
                                className={`text-sm px-3.5 py-2 rounded-full border transition-colors ${result?.styleName === s ? 'bg-ink text-bg border-ink' : 'bg-surface border-line text-ink-2 hover:text-ink hover:border-ink-3'}`}>{s}</button>
                        </li>
                    ))}
                </ul>
            </section>
        </div>
    );
};
