import React, { createContext, useState, useContext, ReactNode, useEffect, useCallback, useRef } from 'react';
import * as store from '../services/dbService';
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
  /** Adds a piece; with a photo it is shrunk and stored as a Blob on this device. Returns the new item. */
  addWardrobeItem: (itemData: Omit<WardrobeItemData, 'id' | 'imageUrl'>, imageFile?: Blob) => Promise<WardrobeItemData>;
  updateWardrobeItem: (id: string, patch: Partial<Omit<WardrobeItemData, 'id' | 'imageUrl'>>) => Promise<void>;
  removeWardrobeItems: (ids: string[]) => Promise<void>;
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
  // The wardrobe has its own table; this only updates what the screens show.
  const setWardrobe = useCallback((wardrobe: WardrobeItemData[]) => {
    latest.current = { ...latest.current, wardrobe };
    setProfile(latest.current);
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
      const item = await store.addWardrobeItem(latest.current.uid, itemData, imageFile && await uploadWardrobeImage(imageFile));
      setWardrobe([...latest.current.wardrobe, item]);
      return item;
    },
    updateWardrobeItem: async (id, patch) => {
      const item = await store.updateWardrobeItem(id, patch);
      if (item) setWardrobe(latest.current.wardrobe.map(i => (i.id === id ? item : i)));
    },
    removeWardrobeItems: async ids => {
      await store.deleteWardrobeItems(ids);
      setWardrobe(latest.current.wardrobe.filter(i => !ids.includes(i.id)));
    },
  };

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
};

export const useProfile = (): ProfileContextType => {
  const context = useContext(ProfileContext);
  if (context === undefined) throw new Error('useProfile must be used within a ProfileProvider');
  return context;
};
