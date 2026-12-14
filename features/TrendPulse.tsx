import React from 'react';
import { getTrendCards } from '../services/styleEngine';
import { PageHeader, ProductImage } from '../components/ui';
import { ExternalIcon } from '../components/Icons';

const { cards, from, to, allViews } = getTrendCards();

export const TrendPulse: React.FC = () => (
    <div>
        <PageHeader title="Trend Pulse" intro={`The styles holding people's attention, ranked from public Wikipedia reading between ${from} and ${to}. It measures interest, not sales.`} />
        <ol className="border-t border-line">
            {cards.map(c => (
                <li key={c.styleName} className="border-b border-line py-6 sm:py-8 grid grid-cols-[auto_minmax(0,1fr)] sm:grid-cols-[auto_9rem_minmax(0,1fr)] gap-4 sm:gap-8 items-start">
                    <span className="num display text-4xl sm:text-5xl text-ink-3 w-10 sm:w-14" aria-label={`Rank ${c.rank}`}>{c.rank}</span>
                    {c.image && <ProductImage src={c.image} alt="" className="hidden sm:block aspect-[3/4] rounded-card bg-tile" />}
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                            <h2 className="display text-2xl sm:text-3xl">{c.styleName}</h2>
                            <p className="text-sm text-ink-2 num">
                                About {c.monthlyReaders.toLocaleString('en-IN')} readers a month,{' '}
                                <span className={c.change >= 0 ? 'text-ok font-semibold' : 'text-ink-2'}>{c.change >= 0 ? `up ${c.change}%` : `down ${-c.change}%`}</span>
                            </p>
                        </div>
                        <p className="text-ink-2 text-sm mt-2 max-w-prose">{c.intro}</p>
                        <ul className="flex flex-wrap gap-1.5 mt-3">{c.keyPieces.map(k => <li key={k} className="text-xs px-2.5 py-1 rounded-full border border-line">{k}</li>)}</ul>
                        <a href={c.source.uri} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1 text-xs text-ink-3 hover:text-ink underline">
                            {c.source.title} <ExternalIcon className="w-3 h-3" /><span className="sr-only">(opens in a new tab)</span>
                        </a>
                    </div>
                </li>
            ))}
        </ol>
        <p className="mt-8 text-sm text-ink-3 max-w-prose">
            Change compares the last three months with the nine before. Photos are catalogue pieces typical of each style.{' '}
            <a href={allViews} target="_blank" rel="noopener noreferrer" className="underline hover:text-ink">See the page views on Wikimedia<span className="sr-only"> (opens in a new tab)</span></a>.
        </p>
    </div>
);
