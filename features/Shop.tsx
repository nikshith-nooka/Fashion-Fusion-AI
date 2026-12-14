import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ProductCard } from '../components/ProductCard';
import { Button, Drawer, EmptyState, PageHeader, PriceNote, fieldClass } from '../components/ui';
import { FilterIcon, SearchIcon } from '../components/Icons';
import { CATALOG } from '../services/outfits';
import { filterOptions, searchCatalog, SEASON_WORD, USAGE_WORD, type ShopFilters, type ShopSort } from '../services/shop';

const PAGE = 24;
const FILTERS: { key: keyof ShopFilters; label: string; any: string; word?: (v: string) => string }[] = [
  { key: 'line', label: 'Line', any: 'Both lines', word: v => (v === 'Men' ? "Men's" : "Women's") },
  { key: 'category', label: 'Category', any: 'Any category', word: v => (v === 'Accessory' ? 'Accessories' : v) },
  { key: 'type', label: 'Type', any: 'Any type' },
  { key: 'colour', label: 'Colour', any: 'Any colour' },
  { key: 'brand', label: 'Brand', any: 'Any brand' },
  { key: 'usage', label: 'Made for', any: 'Any use', word: v => { const w = USAGE_WORD[v] ?? v; return w.charAt(0).toUpperCase() + w.slice(1); } },
  { key: 'season', label: 'Season', any: 'Any season', word: v => { const w = SEASON_WORD[v] ?? v; return w.charAt(0).toUpperCase() + w.slice(1); } },
];

/** Browse and search the whole catalogue. Every choice is in the address, so Back from a product keeps your results. */
export const Shop: React.FC = () => {
  const [params, setParams] = useSearchParams();
  // What you type lives here and is copied into the address; reading it back from the address would drop fast keystrokes.
  const [q, setQ] = useState(params.get('q') ?? '');
  const filters = Object.fromEntries(FILTERS.map(f => [f.key, params.get(f.key) ?? ''])) as ShopFilters;
  const sort: ShopSort = params.get('sort') === 'name' || !q.trim() ? 'name' : 'relevance';
  const [shown, setShown] = useState(PAGE);
  const key = `${q}|${params.toString()}`;
  const results = useMemo(() => searchCatalog(q, filters, sort), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  // Each list counts what it would show with the other choices; a choice that now finds nothing stays listed with 0.
  const options = useMemo(() => Object.fromEntries(FILTERS.map(f => {
    const o = filterOptions(f.key, filters, q);
    const label = (v: string) => (f.word ? f.word(v) : v);
    o.sort((a, b) => label(a.value).localeCompare(label(b.value)));
    return [f.key, filters[f.key] && !o.some(x => x.value === filters[f.key]) ? [{ value: filters[f.key]!, count: 0 }, ...o] : o];
  })), [key]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if ((params.get('q') ?? '') === q) return;
    const next = new URLSearchParams(params);
    if (q) next.set('q', q); else next.delete('q');
    setParams(next, { replace: true });
    setShown(PAGE);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) { if (v) next.set(k, v); else next.delete(k); }
    setParams(next, { replace: true });
    setShown(PAGE);
  };
  const any = !!q || FILTERS.some(f => filters[f.key]);
  const clear = () => { setQ(''); setParams({}, { replace: true }); setShown(PAGE); };
  const [drawer, setDrawer] = useState(false);
  const active = FILTERS.filter(f => filters[f.key]).length;
  const filterFields = (
    <>
      {FILTERS.map(f => (
        <label key={f.key} className="block min-w-0">
          <span className="block text-xs text-ink-2 mb-1">{f.label}</span>
          <select name={f.key} value={filters[f.key]} onChange={e => set({ [f.key]: e.target.value })} className={`${fieldClass} h-11 text-sm`}>
            <option value="">{f.any}</option>
            {options[f.key].map(o => <option key={o.value} value={o.value}>{f.word ? f.word(o.value) : o.value} ({o.count})</option>)}
          </select>
        </label>
      ))}
      {q.trim() && (
        <label className="block min-w-0">
          <span className="block text-xs text-ink-2 mb-1">Sort</span>
          <select name="sort" value={sort} onChange={e => set({ sort: e.target.value === 'name' ? 'name' : '' })} className={`${fieldClass} h-11 text-sm`}>
            <option value="relevance">Best match</option>
            <option value="name">Name, A to Z</option>
          </select>
        </label>
      )}
    </>
  );

  return (
    <div>
      <PageHeader title="Shop" intro={<>Search and browse all {CATALOG.length.toLocaleString()} pieces from a sample of Myntra listings, 2011 to 2017. Open a piece to style it, or search Myntra for similar ones.</>} />
      <PriceNote what="Prices, sizes and stock" className="mb-6 -mt-2 border-t-0 pt-0" />

      <form role="search" onSubmit={e => e.preventDefault()} className="border-b border-line pb-6">
        <label htmlFor="shop-q" className="sr-only">Search the catalogue</label>
        <div className="flex gap-3">
          <div className="relative flex-1">
            <SearchIcon className="w-5 h-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3 pointer-events-none" />
            <input id="shop-q" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Try navy shirt, Puma, or black heels"
              className={`${fieldClass} pl-11`} autoComplete="off" />
          </div>
          <Button variant="secondary" className="md:hidden shrink-0" onClick={() => setDrawer(true)} aria-haspopup="dialog">
            <FilterIcon className="w-4 h-4" />Filters{active ? ` (${active})` : ''}
          </Button>
        </div>
        <div className="hidden md:grid gap-3 grid-cols-3 lg:grid-cols-4 mt-4">{filterFields}</div>
      </form>
      {drawer && (
        <Drawer title="Filters" onClose={() => setDrawer(false)}
          footer={<div className="flex gap-3"><Button variant="ghost" onClick={clear} disabled={!any}>Clear all</Button><Button className="ml-auto" onClick={() => setDrawer(false)}>Show {results.length.toLocaleString()} pieces</Button></div>}>
          <div className="grid gap-4">{filterFields}</div>
        </Drawer>
      )}

      <div className="mt-8">
        {results.length ? (
          <section aria-labelledby="shop-h">
            <div className="flex items-center justify-between gap-3 mb-4">
              <h2 id="shop-h" className="text-sm text-ink-2" aria-live="polite">
                <span className="num font-semibold text-ink">{results.length.toLocaleString()}</span> {results.length === 1 ? 'piece' : 'pieces'}
              </h2>
              {any && <Button variant="ghost" size="sm" onClick={clear}>Clear all</Button>}
            </div>
            <ul className="grid gap-x-4 gap-y-10 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
              {results.slice(0, shown).map(i => <li key={i.id}><ProductCard item={i} /></li>)}
            </ul>
            {results.length > shown && (
              <div className="flex flex-col items-center gap-2 mt-8">
                <p className="text-xs text-ink-3">Showing {shown} of {results.length.toLocaleString()}</p>
                <Button variant="secondary" onClick={() => setShown(s => s + PAGE)}>Show {Math.min(PAGE, results.length - shown)} more</Button>
              </div>
            )}
          </section>
        ) : (
          <EmptyState icon={<SearchIcon className="w-6 h-6" />} title="Nothing matches" action={<Button onClick={clear}>Clear search and filters</Button>}>
            Try fewer words or filters. Search looks at the name, brand, type and colour.
          </EmptyState>
        )}
      </div>
    </div>
  );
};
