import React, { createContext, useState, useContext, ReactNode, useEffect, useCallback, useRef } from 'react';
import { categoryFor, emptyPreferences, genderFor, saveUserProfile, uploadWardrobeImage } from '../services/dbService';
import type { StyleDNA, BodyProfile, Preferences, UserProfile, WardrobeItemData } from '../types';

interface ProfileContextType extends UserProfile {
  setStyleDNA: (dna: StyleDNA | null) => void;
  setBodyProfile: (profile: BodyProfile) => void;
  setGender: (gender: UserProfile['gender']) => void;
  /** Saves onboarding answers; the fashion category also sets the gender field the style engine reads. */
  savePreferences: (prefs: Preferences) => Promise<void>;
  finishOnboarding: (skipped: boolean) => Promise<void>;
  /** Clears every onboarding answer and opens setup again. Wardrobe, Style DNA and saved looks stay. */
  resetPreferences: () => Promise<void>;
  addWardrobeItem: (itemData: Omit<WardrobeItemData, 'id' | 'imageUrl'>, imageFile: File) => Promise<string>;
  updateWardrobeItem: (id: string, patch: Partial<Omit<WardrobeItemData, 'id' | 'imageUrl'>>) => void;
  removeWardrobeItem: (id: string) => void;
}

const ProfileContext = createContext<ProfileContextType | undefined>(undefined);

export const ProfileProvider: React.FC<{ children: ReactNode, userProfile: UserProfile }> = ({ children, userProfile }) => {
  const [profile, setProfile] = useState<UserProfile>(userProfile);
  const latest = useRef(profile); // every change builds on the newest profile, even several in a row

  useEffect(() => {
    latest.current = userProfile;
    setProfile(userProfile);
  }, [userProfile]);

  const update = useCallback(async (patch: Partial<UserProfile>) => {
    const next = { ...latest.current, ...patch };
    latest.current = next;
    setProfile(next);
    await saveUserProfile(next);
  }, []);

  const value: ProfileContextType = {
    ...profile,
    setStyleDNA: dna => void update({ styleDNA: dna }),
    setBodyProfile: bodyProfile => void update({ bodyProfile }),
    setGender: gender => void update({ gender, preferences: { ...latest.current.preferences, category: categoryFor(gender) } }),
    savePreferences: prefs => update({ preferences: prefs, gender: prefs.category === '' && latest.current.gender === 'Other' ? 'Other' : genderFor(prefs.category) }),
    finishOnboarding: skipped => update({ onboarding: { done: true, ...(skipped ? { skipped: true } : {}) } }),
    resetPreferences: () => update({ preferences: emptyPreferences(), gender: '', onboarding: { done: false } }),
    addWardrobeItem: async (itemData, imageFile) => {
      // The photo is stored with the profile on this device.
      const imageUrl = await uploadWardrobeImage(imageFile);
      const newItem: WardrobeItemData = { id: Date.now().toString(), ...itemData, imageUrl };
      await update({ wardrobe: [...latest.current.wardrobe, newItem] });
      return newItem.id;
    },
    updateWardrobeItem: (id, patch) => void update({ wardrobe: latest.current.wardrobe.map(item => (item.id === id ? { ...item, ...patch } : item)) }),
    removeWardrobeItem: id => void update({ wardrobe: latest.current.wardrobe.filter(item => item.id !== id) }),
  };

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
};

export const useProfile = (): ProfileContextType => {
  const context = useContext(ProfileContext);
  if (context === undefined) throw new Error('useProfile must be used within a ProfileProvider');
  return context;
};
