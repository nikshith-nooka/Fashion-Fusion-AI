export interface ClothingItem {
  name: string;
  description: string;
  purchaseUrl: string;
  image?: string; // the piece's photo (catalogue photo, or your own wardrobe photo)
}

export interface Outfit {
  name: string;
  description: string;
  items: ClothingItem[];
  imagePrompt: string;
}

export interface OutfitWithImage {
  name: string;
  description: string;
  items: ClothingItem[];
  imagePrompt: string;
  imageUrl: string;
}


export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  content: string;
}

export interface TrendSource {
  uri: string;
  title: string;
}

export interface TrendResult {
  text: string;
  sources: TrendSource[];
}

export interface StyleDNA {
    title: string;
    summary: string;
    traits: string[];
    colorPalette: {
        name:string;
        hexCodes: string[];
    };
}

export interface BodyProfile {
    bodyType: 'Hourglass' | 'Pear' | 'Apple' | 'Rectangle' | 'Inverted Triangle' | '';
}

export interface QuizQuestion {
    id: number;
    question: string;
    answers: { text: string; value: string }[];
}

// Represents an item in the wardrobe's data structure
export interface WardrobeItemData {
    id: string;
    name: string;
    category: 'Tops' | 'Bottoms' | 'Dresses' | 'Outerwear' | 'Footwear' | 'Accessory' | 'Unknown';
    color: string;
    imageUrl: string; // JPEG data URL, stored with the profile on this device
}

// Represents an item in the wardrobe for UI display, which might have a temporary object URL
export interface WardrobeItem extends WardrobeItemData {}

/** Which collection to show: a shopping preference, not a question about gender. */
export type FashionCategory = 'menswear' | 'womenswear' | 'both' | '';

/** Answers from onboarding. Every field is optional and editable later from Profile. */
export interface Preferences {
  category: FashionCategory;
  ageRange: string;
  region: string;
  styles: string[];    // archetype keys (data/archetypes.ts)
  colours: string[];   // colour names (services/colour.ts)
  sizes: { top: string; bottom: string; shoe: string };
  height: string;      // centimetres, as typed
  fit: '' | 'Slim' | 'Regular' | 'Relaxed';
  budget: string;
  brands: string[];    // brands found in the catalogue
  occasions: string[]; // occasion ids (services/personalise.ts)
  climate: string[];   // climate ids (services/personalise.ts)
}

// Represents the data structure for a user's entire profile stored in the DB
export interface UserProfile {
  uid: string; // local account id
  username: string; // display name
  email?: string;   // sign-in email (accounts made before V2.0 have none)
  styleDNA: StyleDNA | null;
  bodyProfile: BodyProfile;
  /** Kept for the style engine; derived from preferences.category ('Male' = menswear, 'Female' = womenswear). */
  gender: 'Male' | 'Female' | 'Other' | '';
  wardrobe: WardrobeItemData[];
  preferences: Preferences;
  onboarding: { done: boolean; skipped?: boolean };
}

// Represents a shoppable item within the Fashion Library
export interface FashionStyleItem {
    name: string;
    description: string;
    purchaseUrl: string;
    image?: string; // catalogue photo
}

// Represents the full response for a Fashion Library query
export interface FashionStyleInfo {
    styleName: string;
    description: string;
    keyElements: string[];
    shoppableLook: {
        lookName: string;
        items: FashionStyleItem[];
    };
    sources: TrendSource[];
}
