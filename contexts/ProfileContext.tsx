import React, { createContext, useState, useContext, ReactNode, useEffect, useCallback } from 'react';
import { saveUserProfile, uploadWardrobeImage } from '../services/dbService';
import type { StyleDNA, BodyProfile, UserProfile, WardrobeItemData } from '../types';

interface ProfileContextType extends UserProfile {
  setStyleDNA: (dna: StyleDNA | null) => void;
  setBodyProfile: (profile: BodyProfile) => void;
  setGender: (gender: UserProfile['gender']) => void;
  addWardrobeItem: (itemData: Omit<WardrobeItemData, 'id' | 'imageUrl'>, imageFile: File) => Promise<string>;
  updateWardrobeItem: (id: string, patch: Partial<Omit<WardrobeItemData, 'id' | 'imageUrl'>>) => void;
  removeWardrobeItem: (id: string) => void;
}

const ProfileContext = createContext<ProfileContextType | undefined>(undefined);

export const ProfileProvider: React.FC<{ children: ReactNode, userProfile: UserProfile }> = ({ children, userProfile }) => {
  const [profile, setProfile] = useState<UserProfile>(userProfile);

  useEffect(() => {
    setProfile(userProfile);
  }, [userProfile]);

  const updateProfileAndSave = useCallback(async (updatedProfile: UserProfile) => {
    setProfile(updatedProfile);
    try {
      await saveUserProfile(updatedProfile);
    } catch (err) {
      console.error("Failed to save profile:", err);
    }
  }, []);

  const setStyleDNA = (dna: StyleDNA | null) => {
    updateProfileAndSave({ ...profile, styleDNA: dna });
  };

  const setBodyProfile = (bodyProfile: BodyProfile) => {
    updateProfileAndSave({ ...profile, bodyProfile });
  };
  
  const setGender = (gender: UserProfile['gender']) => {
    updateProfileAndSave({ ...profile, gender });
  };

  const addWardrobeItem = async (itemData: Omit<WardrobeItemData, 'id' | 'imageUrl'>, imageFile: File) => {
    if (!profile) throw new Error("User profile not loaded.");
    // The photo is stored with the profile on this device.
    const imageUrl = await uploadWardrobeImage(imageFile);
    const newItem: WardrobeItemData = {
      id: Date.now().toString(),
      ...itemData,
      imageUrl: imageUrl,
    };
    const newWardrobe = [...profile.wardrobe, newItem];
    await updateProfileAndSave({ ...profile, wardrobe: newWardrobe });
    return newItem.id;
  };

  const updateWardrobeItem = (id: string, patch: Partial<Omit<WardrobeItemData, 'id' | 'imageUrl'>>) => {
    updateProfileAndSave({ ...profile, wardrobe: profile.wardrobe.map(item => (item.id === id ? { ...item, ...patch } : item)) });
  };

  const removeWardrobeItem = (id: string) => {
    const newWardrobe = profile.wardrobe.filter(item => item.id !== id);
    updateProfileAndSave({ ...profile, wardrobe: newWardrobe });
  };
  
  const value: ProfileContextType = {
    ...profile,
    setStyleDNA,
    setBodyProfile,
    setGender,
    addWardrobeItem,
    updateWardrobeItem,
    removeWardrobeItem
  };

  return (
    <ProfileContext.Provider value={value}>
      {children}
    </ProfileContext.Provider>
  );
};

export const useProfile = (): ProfileContextType => {
  const context = useContext(ProfileContext);
  if (context === undefined) {
    throw new Error('useProfile must be used within a ProfileProvider');
  }
  return context;
};