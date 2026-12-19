import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useProfile } from '../contexts/ProfileContext';
import { analyzeClothingImage } from '../services/garments';
import { accountKind, savePrediction, recordCorrection } from '../services/dbService';
import { COLOURS, hexOf } from '../services/colour';
import { CATALOG, pieceFromWardrobe } from '../services/outfits';
import { BOTTOM_SIZES, SHOE_SIZES, TOP_SIZES } from '../services/personalise';
import { useToast } from '../components/Toast';
import { Button, Chip, ConfirmDialog, EditorialImage, EmptyState, ErrorNote, Field, PageHeader, SHOTS, Switch, fieldClass } from '../components/ui';
import { CameraIcon, CheckIcon, EyeIcon, EyeOffIcon, HeartIcon, PencilIcon, PlusIcon, SearchIcon, SparkIcon, TrashIcon } from '../components/Icons';
import { WardrobeGaps, WardrobeOutfits } from './WardrobeLooks';
import type { WardrobeItem } from '../types';

type Category = WardrobeItem['category'];
const CATEGORIES: Category[] = ['Tops', 'Bottoms', 'Dresses', 'Outerwear', 'Footwear', 'Accessory', 'Unknown'];
export const categoryLabel = (c: Category) => (c === 'Unknown' ? 'Not sure' : c === 'Accessory' ? 'Accessories' : c);
// Garment types per category: every type in the catalogue, A to Z.
const TYPES: Record<Category, string[]> = Object.fromEntries(CATEGORIES.map(c => [c,
  c === 'Unknown' ? ['Item'] : [...new Set(CATALOG.filter(i => i.category === c).map(i => i.type))].sort()])) as Record<Category, string[]>;
const SEASONS = [['Spring', 'Spring'], ['Summer', 'Summer'], ['Fall', 'Autumn'], ['Winter', 'Winter']] as const;
const BRANDS = [...new Set(CATALOG.map(i => i.brand))].sort();
const SIZES = [...TOP_SIZES, ...BOTTOM_SIZES, ...SHOE_SIZES];
const typeOf = (i: WardrobeItem) => pieceFromWardrobe(i).type;
const autoName = (colour: string, type: string) => `${colour} ${type === 'Item' ? 'item' : type}`;

type Draft = Omit<WardrobeItem, 'id' | 'imageUrl'>;
type DialogState = { mode: 'add' } | { mode: 'edit' | 'check'; item: WardrobeItem };

/**
 * Add a piece without a photo, edit one, or check what we read from a photo. A native <dialog>: focus stays inside,
 * Escape closes it. A fix to a photo's category, type or colour is kept so the wardrobe reader can learn from it.
 */
const ItemDialog: React.FC<{ state: DialogState; onSave: (d: Draft) => Promise<void>; onClose: () => void }> = ({ state, onSave, onClose }) => {
    const ref = useRef<HTMLDialogElement>(null);
    const item = state.mode === 'add' ? undefined : state.item;
    const [category, setCategory] = useState<Category>(item?.category ?? 'Tops');
    const [type, setType] = useState(item ? typeOf(item) : 'Shirt');
    const [color, setColor] = useState(item?.color ?? 'Black');
    // A name that is just colour and type follows them when they change; a name you typed stays.
    const [name, setName] = useState(item && item.name !== autoName(item.color, typeOf(item)) ? item.name : '');
    const [size, setSize] = useState(item?.size ?? '');
    const [brand, setBrand] = useState(item?.brand ?? '');
    const [seasons, setSeasons] = useState<string[]>(item?.seasons ?? []);
    const [notes, setNotes] = useState(item?.notes ?? '');
    const [favourite, setFavourite] = useState(!!item?.favourite);
    const [available, setAvailable] = useState(item?.available !== false);
    const [busy, setBusy] = useState(false);
    const types = TYPES[category].includes(type) ? TYPES[category] : [type, ...TYPES[category]];
    const colours = COLOURS.some(c => c.name === color) ? COLOURS.map(c => c.name) : [color, ...COLOURS.map(c => c.name)];
    useEffect(() => { ref.current?.showModal(); }, []);

    const pickCategory = (c: Category) => { setCategory(c); if (!TYPES[c].includes(type)) setType(TYPES[c][0]); };
    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusy(true);
        try {
            await onSave({ name: name.trim() || autoName(color, type), category, color, type, size: size.trim() || undefined, brand: brand.trim() || undefined,
                seasons: seasons.length ? seasons : undefined, notes: notes.trim() || undefined, favourite: favourite || undefined, available: available ? undefined : false });
        } finally { setBusy(false); }
    };
    const title = state.mode === 'add' ? 'Add a piece' : state.mode === 'check' ? 'Check what we read' : 'Edit piece';
    const intro = state.mode === 'add' ? 'No photo needed. We draw a tile in its colour.' : state.mode === 'check' ? 'Category and type were read by the classifier trained here; the colour by a written rule. Fix anything we got wrong: your fixes help us read photos better.' : 'Change any detail.';

    return (
        <dialog ref={ref} onClose={onClose} onClick={e => { if (e.target === ref.current && !busy) onClose(); }} aria-labelledby="item-title"
            className="m-auto w-[min(32rem,calc(100vw-2rem))] max-h-[calc(100dvh-2rem)] rounded-card bg-surface text-ink p-0 shadow-pop backdrop:bg-ink/40">
            <form className="p-6 space-y-5" onSubmit={submit}>
                <div className="flex gap-4 items-center">
                    {item && <div className="w-16 h-20 rounded-ctl overflow-hidden bg-tile shrink-0"><img src={item.imageUrl} alt="" className="w-full h-full object-cover product" /></div>}
                    <div>
                        <h2 id="item-title" className="display text-2xl">{title}</h2>
                        <p className="text-sm text-ink-3">{intro}</p>
                    </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                    <Field label="Category">{p => (
                        <select {...p} value={category} onChange={e => pickCategory(e.target.value as Category)} className={fieldClass}>
                            {CATEGORIES.map(c => <option key={c} value={c}>{categoryLabel(c)}</option>)}
                        </select>
                    )}</Field>
                    <Field label="Type">{p => (
                        <select {...p} value={type} onChange={e => setType(e.target.value)} className={fieldClass}>
                            {types.map(t => <option key={t} value={t}>{t}</option>)}
                        </select>
                    )}</Field>
                    <Field label="Colour">{p => (
                        <select {...p} value={color} onChange={e => setColor(e.target.value)} className={fieldClass}>
                            {colours.map(c => <option key={c} value={c}>{c}</option>)}
                        </select>
                    )}</Field>
                    <Field label="Size" optional>{p => <input {...p} value={size} onChange={e => setSize(e.target.value)} list="ff-sizes" className={fieldClass} placeholder="M, 32, UK 8" maxLength={20} />}</Field>
                </div>
                <Field label="Name" optional hint={name.trim() ? undefined : `We'll call it "${autoName(color, type)}".`}>
                    {p => <input {...p} value={name} onChange={e => setName(e.target.value)} className={fieldClass} placeholder={autoName(color, type)} maxLength={60} />}
                </Field>
                <Field label="Brand" optional>{p => <input {...p} value={brand} onChange={e => setBrand(e.target.value)} list="ff-brands" className={fieldClass} maxLength={40} />}</Field>
                <div role="group" aria-labelledby="seasons-label">
                    <p id="seasons-label" className="text-sm font-semibold mb-1.5">Seasons <span className="font-normal text-ink-3 text-xs ml-1">Optional</span></p>
                    <div className="flex flex-wrap gap-2">
                        {SEASONS.map(([v, l]) => <Chip key={v} selected={seasons.includes(v)} onClick={() => setSeasons(s => (s.includes(v) ? s.filter(x => x !== v) : [...s, v]))}>{l}</Chip>)}
                    </div>
                </div>
                <Field label="Notes" optional>{p => <textarea {...p} value={notes} onChange={e => setNotes(e.target.value)} rows={2} maxLength={300} className={`${fieldClass} h-auto py-2.5 resize-none`} />}</Field>
                <div className="space-y-2">
                    <Switch checked={available} onChange={setAvailable} label="Ready to wear" description="Turn off while it's in the wash or lent out. We leave it out of your looks until it's back." />
                    <Switch checked={favourite} onChange={setFavourite} label="Favourite" />
                </div>
                <datalist id="ff-sizes">{SIZES.map(s => <option key={s} value={s} />)}</datalist>
                <datalist id="ff-brands">{BRANDS.map(b => <option key={b} value={b} />)}</datalist>
                <div className="flex gap-3 pt-1">
                    <Button variant="secondary" className="flex-1" onClick={onClose} disabled={busy}>{state.mode === 'check' ? 'Looks right' : 'Cancel'}</Button>
                    <Button type="submit" className="flex-1" disabled={busy}>{busy ? 'Saving…' : state.mode === 'add' ? 'Add piece' : 'Save'}</Button>
                </div>
            </form>
        </dialog>
    );
};

const iconBtn = 'w-10 h-10 coarse:w-11 coarse:h-11 rounded-ctl flex items-center justify-center text-ink-2 hover:text-ink hover:bg-sunk transition-colors';

const WardrobeItemCard: React.FC<{ item: WardrobeItem; selecting: boolean; selected: boolean; onToggleSelect: () => void; onEdit: () => void; onRemove: () => void;
    onPatch: (patch: Partial<Draft>) => void }> = ({ item, selecting, selected, onToggleSelect, onEdit, onRemove, onPatch }) => {
    const away = item.available === false;
    const details = [item.color, typeOf(item).toLowerCase(), item.size].filter(Boolean).join(', ');
    return (
        <li className="relative flex flex-col">
            {selecting && (
                <button onClick={onToggleSelect} aria-pressed={selected} className="absolute inset-0 z-10 text-left" aria-label={`${selected ? 'Unselect' : 'Select'} ${item.name}`}>
                    <span className={`absolute top-2 left-2 w-7 h-7 rounded-ctl border-2 flex items-center justify-center ${selected ? 'bg-ink border-ink text-bg' : 'bg-surface/90 border-ink-3'}`}>
                        {selected && <CheckIcon className="w-4 h-4" />}
                    </span>
                </button>
            )}
            <div className={`relative bg-tile rounded-card overflow-hidden ${selected ? 'ring-2 ring-ink' : ''}`}>
                <img src={item.imageUrl} alt={item.name} loading="lazy" decoding="async" className={`w-full aspect-[4/5] object-cover product ${away ? 'opacity-50' : ''}`} />
                {away && <span className="absolute bottom-2 left-2 rounded-full bg-surface text-ink text-xs font-semibold px-2 py-0.5 shadow-lift">Not available</span>}
                {item.favourite && <HeartIcon className="absolute top-2 right-2 w-5 h-5 fill-current text-selvedge drop-shadow" />}
            </div>
            <div className="pt-3 flex-1 flex flex-col">
                <p className="display text-lg leading-snug line-clamp-2">{item.name}</p>
                <p className="text-xs text-ink-3 mt-1 flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-full border border-ink/15 shrink-0" style={{ backgroundColor: hexOf(item.color) }} />
                    <span className="truncate">{details}</span>
                </p>
                {item.brand && <p className="text-xs text-ink-3 mt-0.5 truncate">{item.brand}</p>}
                {!away && !selecting && (
                    <Link to={`/stylist?piece=${item.id}`} className="mt-2 self-start inline-flex items-center gap-1.5 text-sm link-quiet">
                        <SparkIcon className="w-3.5 h-3.5" />Style this piece<span className="sr-only">: {item.name}</span>
                    </Link>
                )}
                <div className="flex mt-auto pt-2 -ml-1.5">
                    <button onClick={() => onPatch({ favourite: item.favourite ? undefined : true })} aria-pressed={!!item.favourite} aria-label={`Favourite ${item.name}`} title="Favourite" className={iconBtn}>
                        <HeartIcon className={`w-4 h-4 ${item.favourite ? 'fill-current text-selvedge' : ''}`} />
                    </button>
                    <button onClick={() => onPatch({ available: away ? undefined : false })} aria-label={away ? `Mark ${item.name} as ready to wear` : `Mark ${item.name} as not available`}
                        title={away ? 'Mark as ready to wear' : 'Mark as not available (in the wash, lent out)'} className={iconBtn}>
                        {away ? <EyeOffIcon className="w-4 h-4" /> : <EyeIcon className="w-4 h-4" />}
                    </button>
                    <button onClick={onEdit} aria-label={`Edit ${item.name}`} title="Edit" className={iconBtn}><PencilIcon className="w-4 h-4" /></button>
                    <button onClick={onRemove} aria-label={`Remove ${item.name}`} title="Remove" className={`${iconBtn} hover:!text-danger hover:!bg-danger-soft`}><TrashIcon className="w-4 h-4" /></button>
                </div>
            </div>
        </li>
    );
};

type Show = '' | 'available' | 'away' | 'favourite';
type Arrange = 'newest' | 'colour' | 'category';
const COLOUR_ORDER = new Map(COLOURS.map((c, i) => [c.name, i]));

const Pieces: React.FC = () => {
    const { uid, wardrobe, addWardrobeItem, updateWardrobeItem, removeWardrobeItems } = useProfile();
    const toast = useToast();
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [dialog, setDialog] = useState<DialogState | null>(null);
    const [category, setCategory] = useState<Category | ''>('');
    const [show, setShow] = useState<Show>('');
    const [arrange, setArrange] = useState<Arrange>('newest');
    const [q, setQ] = useState('');
    const [selecting, setSelecting] = useState(false);
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [confirm, setConfirm] = useState<WardrobeItem[] | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const present = CATEGORIES.filter(c => wardrobe.some(i => i.category === c));
    const shown = useMemo(() => {
        const words = q.toLowerCase().split(/\s+/).filter(Boolean);
        return [...wardrobe].reverse().filter(i => (!category || i.category === category)
            && (show !== 'available' || i.available !== false) && (show !== 'away' || i.available === false) && (show !== 'favourite' || i.favourite)
            && words.every(w => [i.name, i.brand, typeOf(i), i.color, i.notes, i.size].join(' ').toLowerCase().includes(w)));
    }, [wardrobe, category, show, q]);
    // Arranged by colour or category, the grid splits into labelled groups.
    const groups = useMemo<[string, WardrobeItem[]][]>(() => {
        if (arrange === 'newest') return [['', shown]];
        const keyOf = (i: WardrobeItem) => (arrange === 'colour' ? i.color : categoryLabel(i.category));
        const order = (k: string) => (arrange === 'colour' ? COLOUR_ORDER.get(k) ?? 99 : (CATEGORIES.map(categoryLabel) as string[]).indexOf(k));
        const m = new Map<string, WardrobeItem[]>();
        shown.forEach(i => m.set(keyOf(i), [...(m.get(keyOf(i)) ?? []), i]));
        return [...m].sort((a, b) => order(a[0]) - order(b[0]) || a[0].localeCompare(b[0]));
    }, [shown, arrange]);
    const away = wardrobe.filter(i => i.available === false).length;
    const filtered = !!(category || show || q);
    const clearFilters = () => { setCategory(''); setShow(''); setQ(''); };

    const save = async (d: Draft) => {
        if (!dialog) return;
        if (dialog.mode === 'add') {
            await addWardrobeItem(d);
            toast(`Added ${d.name}`);
        } else {
            await updateWardrobeItem(dialog.item.id, d);
            await recordCorrection(dialog.item.id, { name: d.name, category: d.category, color: d.color, type: d.type });
            toast(dialog.mode === 'check' ? 'Thanks, saved' : 'Piece updated');
        }
        setDialog(null);
    };
    const patch = async (item: WardrobeItem, p: Partial<Draft>) => {
        await updateWardrobeItem(item.id, p);
        if ('available' in p) toast(p.available === false ? `${item.name} is left out of looks until it's back` : `${item.name} is back in your looks`);
    };
    const remove = async (items: WardrobeItem[]) => {
        await removeWardrobeItems(items.map(i => i.id));
        toast(items.length === 1 ? `Removed ${items[0].name}` : `Removed ${items.length} pieces`);
        setConfirm(null);
        setSelected(new Set());
        setSelecting(false);
    };

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setIsLoading(true);
        setError(null);
        try {
            // Read the garment and its colour on the device, then store the photo on this device.
            const { features, ...itemData } = await analyzeClothingImage(file);
            const item = await addWardrobeItem(itemData, file);
            await savePrediction({ itemId: item.id, uid, features, predicted: { name: itemData.name, category: itemData.category, color: itemData.color, type: itemData.type } });
            clearFilters();
            setDialog({ mode: 'check', item });
        } catch (err) {
            console.error(err);
            setError("We couldn't read that photo. Try a clear, well-lit picture of one item.");
        } finally {
            setIsLoading(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const addButtons = (
        <>
            <Button onClick={() => fileInputRef.current?.click()} disabled={isLoading}>
                <CameraIcon className="w-5 h-5" />{isLoading ? 'Reading photo…' : 'Add from a photo'}
            </Button>
            <Button variant="secondary" onClick={() => setDialog({ mode: 'add' })} disabled={isLoading}><PlusIcon className="w-5 h-5" />Add without a photo</Button>
        </>
    );

    return (
        <div>
            <input type="file" name="photo" accept="image/*" ref={fileInputRef} onChange={handleFileChange} className="sr-only" tabIndex={-1} aria-hidden="true" />
            {error && <div className="mb-6"><ErrorNote>{error}</ErrorNote></div>}

            {wardrobe.length === 0 && !isLoading ? (
                // The tab bar above already draws the rule, so the empty state drops its own top border.
                <div className="[&>div]:border-t-0 [&>div]:pt-4">
                <EmptyState title="Start with the piece you wear most" action={<div className="flex flex-col sm:flex-row gap-2">{addButtons}</div>}
                    aside={<EditorialImage shot={SHOTS.rail} imgClassName="object-[62%_20%]" alt="A clothes rail with jackets and shirts" sizes="(min-width: 768px) 40vw, 90vw" className="aspect-[4/3]" />}>
                    Three pieces are enough for a first outfit. Photograph one at a time on a plain background and we name it, sort it and pick out its colour, or add one by type and colour. {accountKind(uid) === 'server' ? 'Your pieces and photos sync to your account.' : 'Everything stays on this device.'}
                </EmptyState>
                </div>
            ) : (
                <>
                    <div className="flex flex-col sm:flex-row gap-2 mb-5">{addButtons}</div>
                    <div className="border-y border-line py-4 mb-5 space-y-3">
                        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem_12rem]">
                            <div className="relative">
                                <label htmlFor="w-q" className="sr-only">Search your wardrobe</label>
                                <SearchIcon className="w-5 h-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3 pointer-events-none" />
                                <input id="w-q" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search name, brand, colour, notes" className={`${fieldClass} pl-11`} />
                            </div>
                            <label className="block">
                                <span className="sr-only">Show</span>
                                <select name="show" value={show} onChange={e => setShow(e.target.value as Show)} className={fieldClass}>
                                    <option value="">All pieces</option>
                                    <option value="available">Ready to wear</option>
                                    <option value="away">Not available ({away})</option>
                                    <option value="favourite">Favourites</option>
                                </select>
                            </label>
                            <label className="block">
                                <span className="sr-only">Arrange by</span>
                                <select name="arrange" value={arrange} onChange={e => setArrange(e.target.value as Arrange)} className={fieldClass}>
                                    <option value="newest">Newest first</option>
                                    <option value="colour">By colour</option>
                                    <option value="category">By category</option>
                                </select>
                            </label>
                        </div>
                        {present.length > 1 && (
                            <div className="flex flex-wrap gap-2" role="group" aria-label="Category">
                                <Chip selected={!category} onClick={() => setCategory('')}>All <span className="num text-xs opacity-70">{wardrobe.length}</span></Chip>
                                {present.map(c => (
                                    <Chip key={c} selected={category === c} onClick={() => setCategory(category === c ? '' : c)}>
                                        {categoryLabel(c)} <span className="num text-xs opacity-70">{wardrobe.filter(i => i.category === c).length}</span>
                                    </Chip>
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 mb-4 min-h-9">
                        <p className="text-sm text-ink-2" aria-live="polite">
                            {selecting ? `${selected.size} selected` : `${shown.length} of ${wardrobe.length} pieces${away ? `, ${away} not available` : ''}`}
                        </p>
                        <div className="flex flex-wrap gap-1">
                            {selecting ? (
                                <>
                                    <Button variant="ghost" size="sm" onClick={() => setSelected(new Set(shown.map(i => i.id)))}>Select all {shown.length}</Button>
                                    <Button variant="danger" size="sm" disabled={!selected.size} onClick={() => setConfirm(wardrobe.filter(i => selected.has(i.id)))}>
                                        <TrashIcon className="w-4 h-4" />Delete{selected.size ? ` ${selected.size}` : ''}
                                    </Button>
                                    <Button variant="ghost" size="sm" onClick={() => { setSelecting(false); setSelected(new Set()); }}>Done</Button>
                                </>
                            ) : (
                                <>
                                    {filtered && <Button variant="ghost" size="sm" onClick={clearFilters}>Clear filters</Button>}
                                    <Button variant="ghost" size="sm" onClick={() => setSelecting(true)}>Select</Button>
                                </>
                            )}
                        </div>
                    </div>

                    {shown.length || isLoading ? (
                        <div className="space-y-12">
                            {groups.map(([label, items], gi) => (
                                <section key={label || 'all'} aria-label={label || undefined}>
                                    {label && (
                                        <h3 className="flex items-center gap-3 mb-4 display text-2xl">
                                            {arrange === 'colour' && <span className="w-5 h-5 rounded-full ring-1 ring-ink/15" style={{ backgroundColor: hexOf(label) }} aria-hidden="true" />}
                                            {label}<span className="text-sm text-ink-3 num font-sans">{items.length}</span>
                                        </h3>
                                    )}
                                    <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-4 gap-y-8">
                                        {isLoading && gi === 0 && (
                                            <li aria-hidden="true">
                                                <div className="skeleton aspect-[4/5]" />
                                                <div className="pt-3 space-y-2"><div className="skeleton h-4 w-3/4 rounded" /><div className="skeleton h-3 w-1/2 rounded" /></div>
                                            </li>
                                        )}
                                        {items.map(item => (
                                            <WardrobeItemCard key={item.id} item={item} selecting={selecting} selected={selected.has(item.id)}
                                                onToggleSelect={() => setSelected(s => { const n = new Set(s); if (n.has(item.id)) n.delete(item.id); else n.add(item.id); return n; })}
                                                onEdit={() => setDialog({ mode: 'edit', item })} onRemove={() => setConfirm([item])} onPatch={p => patch(item, p)} />
                                        ))}
                                    </ul>
                                </section>
                            ))}
                        </div>
                    ) : (
                        <EmptyState icon={<SearchIcon className="w-6 h-6" />} title="No pieces match" action={<Button variant="secondary" onClick={clearFilters}>Clear filters</Button>}>
                            Try another word or filter.
                        </EmptyState>
                    )}
                    {isLoading && <p role="status" className="sr-only">Reading your photo</p>}
                </>
            )}
            {dialog && <ItemDialog key={dialog.mode === 'add' ? 'add' : dialog.item.id} state={dialog} onSave={save} onClose={() => setDialog(null)} />}
            {confirm && (
                <ConfirmDialog title={confirm.length === 1 ? `Remove ${confirm[0].name}?` : `Remove ${confirm.length} pieces?`} confirmLabel="Remove" danger
                    onConfirm={() => remove(confirm)} onClose={() => setConfirm(null)}>
                    <p>{confirm.length === 1 ? 'It' : 'They'} will be removed from your wardrobe on this device. Saved looks keep their pictures.</p>
                </ConfirmDialog>
            )}
        </div>
    );
};

const TABS = [{ id: 'pieces', label: 'My pieces' }, { id: 'looks', label: 'My outfits' }, { id: 'missing', label: "What's missing" }] as const;
type Tab = (typeof TABS)[number]['id'];

export const DigitalWardrobe: React.FC = () => {
    const { wardrobe } = useProfile();
    const [params, setParams] = useSearchParams();
    const tab: Tab = TABS.find(t => t.id === params.get('tab'))?.id ?? 'pieces';
    const go = (id: Tab) => setParams(id === 'pieces' ? {} : { tab: id }, { replace: true });
    return (
        <div>
            <PageHeader title="Wardrobe" intro="Your own clothes. We build looks from what you own and show which piece would add the most new outfits." />
            <div role="tablist" aria-label="Wardrobe" className="-mx-4 px-4 sm:mx-0 sm:px-0 overflow-x-auto mb-6 border-b border-line">
                <div className="flex gap-1 w-max">
                    {TABS.map(t => (
                        <button key={t.id} role="tab" id={`tab-${t.id}`} aria-selected={tab === t.id} aria-controls={`panel-${t.id}`} onClick={() => go(t.id)}
                            className={`h-12 px-3.5 -mb-px border-b-2 text-sm whitespace-nowrap transition-colors ${tab === t.id ? 'border-ink text-ink' : 'border-transparent text-ink-3 hover:text-ink'}`}>
                            {t.label}{t.id === 'pieces' && <span className="num text-xs ml-1.5 opacity-70">{wardrobe.length}</span>}
                        </button>
                    ))}
                </div>
            </div>
            <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
                {tab === 'pieces' ? <Pieces /> : tab === 'looks' ? <WardrobeOutfits onAdd={() => go('pieces')} onMissing={() => go('missing')} /> : <WardrobeGaps onAdd={() => go('pieces')} />}
            </div>
        </div>
    );
};
