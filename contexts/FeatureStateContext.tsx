import React, { createContext, useState, useContext, ReactNode, Dispatch, SetStateAction } from 'react';
import { useNavigate } from 'react-router-dom';
import type { OutfitWithImage } from '../types';
import type { GeneratedOutfit } from '../services/styleEngine';

export type HomeLook = GeneratedOutfit & { label: string; occasion: string; mood: string };
/** `key` says which answers the looks were built from, so changing an answer builds new ones. */
export type HomeLooks = { key: string; looks: HomeLook[] };

/** Results kept while you move between screens. */
interface FeatureStateContextType {
  stylistResult: OutfitWithImage | null;
  setStylistResult: Dispatch<SetStateAction<OutfitWithImage | null>>;
  isStylistLoading: boolean;
  setIsStylistLoading: Dispatch<SetStateAction<boolean>>;
  stylistError: string | null;
  setStylistError: Dispatch<SetStateAction<string | null>>;
  homeLooks: HomeLooks | null;
  setHomeLooks: Dispatch<SetStateAction<HomeLooks | null>>;
}

const FeatureStateContext = createContext<FeatureStateContextType | undefined>(undefined);

export const FeatureStateProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [stylistResult, setStylistResult] = useState<OutfitWithImage | null>(null);
  const [isStylistLoading, setIsStylistLoading] = useState<boolean>(false);
  const [stylistError, setStylistError] = useState<string | null>(null);
  const [homeLooks, setHomeLooks] = useState<HomeLooks | null>(null);
  const value = { stylistResult, setStylistResult, isStylistLoading, setIsStylistLoading, stylistError, setStylistError, homeLooks, setHomeLooks };
  return <FeatureStateContext.Provider value={value}>{children}</FeatureStateContext.Provider>;
};

export const useFeatureState = (): FeatureStateContextType => {
  const context = useContext(FeatureStateContext);
  if (context === undefined) throw new Error('useFeatureState must be used within a FeatureStateProvider');
  return context;
};

/** Shows a look in the Stylist, from anywhere (home, saved, recently viewed). */
export const useOpenLook = () => {
  const { setStylistResult, setStylistError } = useFeatureState();
  const navigate = useNavigate();
  return (look: OutfitWithImage) => {
    setStylistResult(look);
    setStylistError(null);
    navigate('/stylist');
  };
};
