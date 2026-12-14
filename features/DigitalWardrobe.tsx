import React, { useState, useRef, useEffect } from 'react';
import { useProfile } from '../contexts/ProfileContext';
import { analyzeClothingImage } from '../services/garments';
import { savePrediction, recordCorrection } from '../services/dbService';
import { COLOURS, hexOf } from '../services/colour';
import { useToast } from '../components/Toast';
import { Button, Chip, EmptyState, ErrorNote, Field, PageHeader, fieldClass } from '../components/ui';
import { CameraIcon, HangerIcon, PencilIcon, TrashIcon } from '../components/Icons';
import type { WardrobeItem } from '../types';

const CATEGORIES: WardrobeItem['category'][] = ['Tops', 'Bottoms', 'Dresses', 'Outerwear', 'Footwear', 'Accessory', 'Unknown'];
const label = (c: WardrobeItem['category']) => (c === 'Unknown' ? 'Not sure' : c === 'Accessory' ? 'Accessories' : c);

// Fix a name, category or colour. Fixes are kept so the wardrobe reader can learn from them.
// A native <dialog>: focus stays inside, Escape closes it.
const EditItemDialog: React.FC<{ item: WardrobeItem; onSave: (patch: Pick<WardrobeItem, 'name' | 'category' | 'color'>) => void; onClose: () => void }> = ({ item, onSave, onClose }) => {
    const ref = useRef<HTMLDialogElement>(null);
    const [name, setName] = useState(item.name);
    const [category, setCategory] = useState(item.category);
    const [color, setColor] = useState(item.color);
    const colours = COLOURS.some(c => c.name === item.color) ? COLOURS.map(c => c.name) : [item.color, ...COLOURS.map(c => c.name)];
    useEffect(() => { ref.current?.showModal(); }, []);
    return (
        <dialog ref={ref} onClose={onClose} onClick={e => { if (e.target === ref.current) onClose(); }}
            className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-card bg-surface text-ink p-0 shadow-pop backdrop:bg-ink/40">
            <form className="p-6 space-y-5" onSubmit={e => { e.preventDefault(); if (name.trim()) onSave({ name: name.trim(), category, color }); }}>
                <div className="flex gap-4 items-center">
                    <div className="w-16 h-16 rounded-ctl overflow-hidden bg-tile shrink-0"><img src={item.imageUrl} alt="" className="w-full h-full object-cover product" /></div>
                    <div>
                        <h2 className="text-lg font-semibold">Edit item</h2>
                        <p className="text-sm text-ink-3">Fix anything we read wrong.</p>
                    </div>
                </div>
                <Field label="Name">{p => <input {...p} value={name} onChange={e => setName(e.target.value)} className={fieldClass} required />}</Field>
                <div className="grid grid-cols-2 gap-3">
                    <Field label="Category">{p => (
                        <select {...p} value={category} onChange={e => setCategory(e.target.value as WardrobeItem['category'])} className={fieldClass}>
                            {CATEGORIES.map(c => <option key={c} value={c}>{label(c)}</option>)}
                        </select>
                    )}</Field>
                    <Field label="Colour">{p => (
                        <select {...p} value={color} onChange={e => setColor(e.target.value)} className={fieldClass}>
                            {colours.map(c => <option key={c} value={c}>{c}</option>)}
                        </select>
                    )}</Field>
                </div>
                <div className="flex gap-3 pt-1">
                    <Button variant="secondary" className="flex-1" onClick={onClose}>Cancel</Button>
                    <Button type="submit" className="flex-1" disabled={!name.trim()}>Save</Button>
                </div>
            </form>
        </dialog>
    );
};

const WardrobeItemCard: React.FC<{ item: WardrobeItem; onRemove: (item: WardrobeItem) => void; onEdit: (item: WardrobeItem) => void }> = ({ item, onRemove, onEdit }) => (
    <li className="rounded-card bg-surface border border-line overflow-hidden flex flex-col">
        <div className="bg-tile"><img src={item.imageUrl} alt={item.name} loading="lazy" decoding="async" className="w-full aspect-[4/5] object-cover product" /></div>
        <div className="p-3 flex-1 flex flex-col">
            <p className="font-semibold text-sm leading-snug line-clamp-2">{item.name}</p>
            <p className="text-xs text-ink-3 mt-1 flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full border border-ink/15" style={{ backgroundColor: hexOf(item.color) }} />{item.color}, {label(item.category).toLowerCase()}
            </p>
            <div className="flex gap-1 mt-auto pt-3 -ml-1.5">
                <button onClick={() => onEdit(item)} aria-label={`Edit ${item.name}`} className="w-9 h-9 rounded-ctl flex items-center justify-center text-ink-2 hover:text-ink hover:bg-sunk"><PencilIcon className="w-4 h-4" /></button>
                <button onClick={() => onRemove(item)} aria-label={`Remove ${item.name}`} className="w-9 h-9 rounded-ctl flex items-center justify-center text-ink-2 hover:text-danger hover:bg-danger-soft"><TrashIcon className="w-4 h-4" /></button>
            </div>
        </div>
    </li>
);

export const DigitalWardrobe: React.FC = () => {
    const { uid, wardrobe, addWardrobeItem, updateWardrobeItem, removeWardrobeItem } = useProfile();
    const toast = useToast();
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [editing, setEditing] = useState<WardrobeItem | null>(null);
    const [filter, setFilter] = useState<WardrobeItem['category'] | ''>('');
    const fileInputRef = useRef<HTMLInputElement>(null);
    const present = CATEGORIES.filter(c => wardrobe.some(i => i.category === c));
    const shown = filter ? wardrobe.filter(i => i.category === filter) : wardrobe;

    const handleSaveEdit = async (patch: Pick<WardrobeItem, 'name' | 'category' | 'color'>) => {
        if (!editing) return;
        updateWardrobeItem(editing.id, patch);
        await recordCorrection(editing.id, patch);
        setEditing(null);
        toast('Item updated');
    };

    const handleRemove = (item: WardrobeItem) => {
        removeWardrobeItem(item.id);
        toast(`Removed ${item.name}`);
        if (filter && wardrobe.filter(i => i.category === filter).length <= 1) setFilter('');
    };

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setIsLoading(true);
        setError(null);
        try {
            // Read the garment and its colour on the device, then save the photo with the profile.
            const { type, features, ...itemData } = await analyzeClothingImage(file);
            const id = await addWardrobeItem(itemData, file);
            await savePrediction({ itemId: id, uid, features, predicted: { ...itemData, type } });
            setFilter('');
            toast(`Added ${itemData.name}`);
        } catch (err) {
            console.error(err);
            setError("We couldn't read that photo. Try a clear, well-lit picture of one item.");
        } finally {
            setIsLoading(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const addButton = (
        <Button onClick={() => fileInputRef.current?.click()} disabled={isLoading}>
            <CameraIcon className="w-5 h-5" />{isLoading ? 'Reading photo…' : 'Add a piece'}
        </Button>
    );

    return (
        <div>
            <PageHeader title="Wardrobe" intro="Add a photo of a piece and we sort it by type and colour. The Stylist can then build looks from what you own." actions={wardrobe.length > 0 ? addButton : undefined} />
            <input type="file" accept="image/*" ref={fileInputRef} onChange={handleFileChange} className="sr-only" tabIndex={-1} aria-hidden="true" />

            {error && <div className="mb-6"><ErrorNote>{error}</ErrorNote></div>}

            {wardrobe.length === 0 && !isLoading ? (
                <EmptyState icon={<HangerIcon />} title="Your wardrobe is empty" action={addButton}>
                    Photograph one piece at a time on a plain background. We name it, sort it and pick out its colour. Photos stay on this device.
                </EmptyState>
            ) : (
                <>
                    {present.length > 1 && (
                        <div className="flex flex-wrap gap-2 mb-6" role="group" aria-label="Show category">
                            <Chip selected={!filter} onClick={() => setFilter('')}>All <span className="num text-xs opacity-70">{wardrobe.length}</span></Chip>
                            {present.map(c => (
                                <Chip key={c} selected={filter === c} onClick={() => setFilter(filter === c ? '' : c)}>
                                    {label(c)} <span className="num text-xs opacity-70">{wardrobe.filter(i => i.category === c).length}</span>
                                </Chip>
                            ))}
                        </div>
                    )}
                    <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                        {isLoading && (
                            <li className="rounded-card border border-line overflow-hidden" aria-hidden="true">
                                <div className="skeleton aspect-[4/5]" />
                                <div className="p-3 space-y-2"><div className="skeleton h-4 w-3/4 rounded" /><div className="skeleton h-3 w-1/2 rounded" /></div>
                            </li>
                        )}
                        {shown.map(item => <WardrobeItemCard key={item.id} item={item} onRemove={handleRemove} onEdit={setEditing} />)}
                    </ul>
                    {isLoading && <p role="status" className="sr-only">Reading your photo</p>}
                </>
            )}
            {editing && <EditItemDialog item={editing} onSave={handleSaveEdit} onClose={() => setEditing(null)} />}
        </div>
    );
};
