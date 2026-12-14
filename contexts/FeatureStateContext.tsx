import React, { createContext, useState, useContext, ReactNode, Dispatch, SetStateAction } from 'react';
import type { OutfitWithImage } from '../types';
import type { GeneratedOutfit } from '../services/styleEngine';

export type HomeLook = GeneratedOutfit & { label: string; occasion: string; mood: string };

/** Results kept while you move between screens. */
interface FeatureStateContextType {
  stylistResult: OutfitWithImage | null;
  setStylistResult: Dispatch<SetStateAction<OutfitWithImage | null>>;
  isStylistLoading: boolean;
  setIsStylistLoading: Dispatch<SetStateAction<boolean>>;
  stylistError: string | null;
  setStylistError: Dispatch<SetStateAction<string | null>>;
  homeLooks: HomeLook[] | null;
  setHomeLooks: Dispatch<SetStateAction<HomeLook[] | null>>;
}

const FeatureStateContext = createContext<FeatureStateContextType | undefined>(undefined);

export const FeatureStateProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [stylistResult, setStylistResult] = useState<OutfitWithImage | null>(null);
  const [isStylistLoading, setIsStylistLoading] = useState<boolean>(false);
  const [stylistError, setStylistError] = useState<string | null>(null);
  const [homeLooks, setHomeLooks] = useState<HomeLook[] | null>(null);
  const value = { stylistResult, setStylistResult, isStylistLoading, setIsStylistLoading, stylistError, setStylistError, homeLooks, setHomeLooks };
  return <FeatureStateContext.Provider value={value}>{children}</FeatureStateContext.Provider>;
};

export const useFeatureState = (): FeatureStateContextType => {
  const context = useContext(FeatureStateContext);
  if (context === undefined) throw new Error('useFeatureState must be used within a FeatureStateProvider');
  return context;
};
