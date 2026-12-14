import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useProfile } from '../contexts/ProfileContext';
import { analyzeClothingImage } from '../services/garments';
import { savePrediction, recordCorrection } from '../services/dbService';
import { COLOURS } from '../services/colour';
import type { WardrobeItem } from '../types';

const CATEGORIES: WardrobeItem['category'][] = ['Tops', 'Bottoms', 'Dresses', 'Outerwear', 'Footwear', 'Accessory', 'Unknown'];
const fieldClass = "w-full p-3 text-gray-900 dark:text-gray-100 bg-gray-200/50 dark:bg-black/20 border-2 border-gray-300 dark:border-white/10 rounded-lg focus:ring-2 focus:ring-fuchsia-500 focus:border-fuchsia-500 transition-all duration-300";

// Fix a name, category or colour. Fixes are kept so the wardrobe scanner can learn from them.
const EditItemDialog: React.FC<{ item: WardrobeItem; onSave: (patch: Pick<WardrobeItem, 'name' | 'category' | 'color'>) => void; onClose: () => void }> = ({ item, onSave, onClose }) => {
    const [name, setName] = useState(item.name);
    const [category, setCategory] = useState(item.category);
    const [color, setColor] = useState(item.color);
    const colours = COLOURS.some(c => c.name === item.color) ? COLOURS.map(c => c.name) : [item.color, ...COLOURS.map(c => c.name)];
    return (
        <motion.div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
            <motion.form
                className="w-full max-w-md bg-white dark:bg-gray-900 border border-gray-300 dark:border-white/10 p-6 rounded-2xl shadow-2xl space-y-4"
                initial={{ scale: 0.95 }} animate={{ scale: 1 }}
                onClick={e => e.stopPropagation()}
                onSubmit={e => { e.preventDefault(); if (name.trim()) onSave({ name: name.trim(), category, color }); }}
            >
                <h3 className="font-syne text-2xl font-bold tracking-tight">Edit item</h3>
                <div>
                    <label className="text-sm font-bold text-gray-500 dark:text-gray-400 block mb-2">Name</label>
                    <input value={name} onChange={e => setName(e.target.value)} className={fieldClass} required />
                </div>
                <div className="grid grid-cols-2 gap-3">
                    <div>
                        <label className="text-sm font-bold text-gray-500 dark:text-gray-400 block mb-2">Category</label>
                        <select value={category} onChange={e => setCategory(e.target.value as WardrobeItem['category'])} className={fieldClass}>
                            {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                        </select>
                    </div>
                    <div>
                        <label className="text-sm font-bold text-gray-500 dark:text-gray-400 block mb-2">Colour</label>
                        <select value={color} onChange={e => setColor(e.target.value)} className={fieldClass}>
                            {colours.map(c => <option key={c} value={c}>{c}</option>)}
                        </select>
                    </div>
                </div>
                <div className="flex gap-3 pt-2">
                    <button type="button" onClick={onClose} className="flex-1 py-3 bg-gray-200 text-gray-800 dark:bg-white/10 dark:text-white font-semibold rounded-lg hover:bg-gray-300 dark:hover:bg-white/20 transition-colors">Cancel</button>
                    <button type="submit" className="flex-1 py-3 bg-gradient-to-r from-fuchsia-600 to-pink-600 text-white font-semibold rounded-lg shadow-lg hover:scale-105 transition-transform">Save</button>
                </div>
            </motion.form>
        </motion.div>
    );
};

const WardrobeItemCard: React.FC<{ item: WardrobeItem, onRemove: (id: string) => void, onEdit: (item: WardrobeItem) => void }> = ({ item, onRemove, onEdit }) => {
    return (
        <motion.div
            layout
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            className="bg-white/60 dark:bg-black/20 backdrop-blur-xl border border-gray-300 dark:border-white/10 rounded-2xl overflow-hidden group relative"
        >
            <img src={item.imageUrl} alt={item.name} className="w-full h-56 object-cover" />
            <div className="p-4">
                <h4 className="font-bold truncate text-gray-900 dark:text-white">{item.name}</h4>
                <p className="text-sm text-gray-500 dark:text-gray-400">{item.category}</p>
            </div>
            <button onClick={() => onEdit(item)} aria-label={`Edit ${item.name}`} className="absolute top-2 left-2 w-8 h-8 bg-black/50 rounded-full text-white opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity flex items-center justify-center">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" className="w-4 h-4"><path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z" /></svg>
            </button>
            <button onClick={() => onRemove(item.id)} aria-label={`Remove ${item.name}`} className="absolute top-2 right-2 w-8 h-8 bg-black/50 rounded-full text-white opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity flex items-center justify-center">&times;</button>
        </motion.div>
    );
};

export const DigitalWardrobe: React.FC = () => {
    const { uid, wardrobe, addWardrobeItem, updateWardrobeItem, removeWardrobeItem } = useProfile();
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [editing, setEditing] = useState<WardrobeItem | null>(null);

    const handleSaveEdit = async (patch: Pick<WardrobeItem, 'name' | 'category' | 'color'>) => {
        if (!editing) return;
        updateWardrobeItem(editing.id, patch);
        await recordCorrection(editing.id, patch);
        setEditing(null);
    };
    const fileInputRef = useRef<HTMLInputElement>(null);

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
        } catch (e: any) {
            console.error(e);
            setError("We couldn't read that photo. Try a clear picture of one item.");
        } finally {
            setIsLoading(false);
            // Reset file input
            if(fileInputRef.current) fileInputRef.current.value = "";
        }
    };
    
    return (
        <div className="w-full max-w-7xl mx-auto">
            <div className="text-center">
                <h2 className="text-4xl font-bold font-syne tracking-tighter mb-2">Digital Wardrobe</h2>
                <p className="text-lg text-gray-500 dark:text-gray-400 mb-8">Scan your closet. Build your digital collection.</p>
            </div>
            
            <div className="bg-white/60 dark:bg-black/20 backdrop-blur-xl border border-gray-300 dark:border-white/10 p-6 rounded-2xl shadow-lg flex items-center justify-between">
                <p className="text-gray-600 dark:text-gray-300">You have {wardrobe.length} item(s) in your wardrobe.</p>
                <input type="file" accept="image/*" ref={fileInputRef} onChange={handleFileChange} className="hidden" />
                <button 
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isLoading}
                    className="px-6 py-2 bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-semibold rounded-lg shadow-lg hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed transition-transform"
                >
                    {isLoading ? "Analyzing..." : "Add Item"}
                </button>
            </div>

            {error && <p className="text-red-600 dark:text-red-400 text-center mt-4">{error}</p>}
            
            <AnimatePresence>
                {wardrobe.length > 0 ? (
                    <motion.div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-6 mt-8">
                        {wardrobe.map(item => (
                            <WardrobeItemCard key={item.id} item={item} onRemove={removeWardrobeItem} onEdit={setEditing} />
                        ))}
                    </motion.div>
                ) : (
                    <div className="text-center py-20">
                         <div className="w-24 h-24 mx-auto text-gray-400 dark:text-gray-600">
                             <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z" /></svg>
                        </div>
                        <p className="text-gray-500 mt-4">Your wardrobe is empty. Add your first item!</p>
                    </div>
                )}
            </AnimatePresence>
            <AnimatePresence>
                {editing && <EditItemDialog item={editing} onSave={handleSaveEdit} onClose={() => setEditing(null)} />}
            </AnimatePresence>
        </div>
    );
};