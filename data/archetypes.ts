// The seven style archetypes behind the Style DNA quiz and the stylist. Written for this app.
// `describe` is the text the mood model compares a mood or vibe against (services/textModel.ts).

export type Archetype = 'minimalist' | 'bohemian' | 'streetwear' | 'classic' | 'eclectic' | 'glam' | 'vintage';

export interface ArchetypeInfo {
  noun: string;      // Style DNA title when this is the main archetype ("Urban Minimalist")
  modifier: string;  // ... and when it is the second one
  describe: string;
  summary: string;
  influence: string; // one clause used when this is the second archetype
  traits: string[];
  palette: { name: string; hexCodes: string[] };
  colours: string[]; // catalogue colours this archetype favours
  types: string[];   // garment types it favours
  adjectives: string[]; // for outfit names
}

export const ARCHETYPES: Record<Archetype, ArchetypeInfo> = {
  minimalist: {
    noun: 'Minimalist', modifier: 'Clean',
    describe: 'clean simple minimal understated calm neutral monochrome sleek modern quiet effortless basics',
    summary: 'You like clothes that work hard and stay quiet: clean lines, good fabric and a short list of colours that all go together. Your outfits look effortless because every piece earns its place.',
    influence: 'keeps things pared back and neutral',
    traits: ['Effortless', 'Refined', 'Intentional', 'Calm'],
    palette: { name: 'Soft Monochrome', hexCodes: ['#1C1C1E', '#F5F5F5', '#8E8E93', '#D4C0A0', '#20284E'] },
    colours: ['Black', 'White', 'Grey', 'Beige', 'Navy Blue', 'Cream', 'Off White', 'Charcoal'],
    types: ['T-Shirt', 'Shirt', 'Trousers', 'Flats', 'Watch', 'Sweater'],
    adjectives: ['Monochrome', 'Clean-Line', 'Quiet', 'Pared-Back'],
  },
  bohemian: {
    noun: 'Bohemian', modifier: 'Free-Spirited',
    describe: 'boho bohemian free spirited relaxed earthy flowy floral festival nature artistic dreamy layered',
    summary: 'Your style is relaxed and full of texture: flowing shapes, earthy colours, prints and handmade details. You dress for how you want to feel, and it shows.',
    influence: 'adds flowing shapes and earthy texture',
    traits: ['Free-Spirited', 'Earthy', 'Relaxed', 'Artistic'],
    palette: { name: 'Earthy Warmth', hexCodes: ['#6E482D', '#C89B28', '#AA4B28', '#EEE2C4', '#646932'] },
    colours: ['Brown', 'Mustard', 'Rust', 'Cream', 'Olive', 'Peach', 'Maroon', 'Beige'],
    types: ['Kurta', 'Top', 'Skirt', 'Dress', 'Sandals', 'Earrings', 'Scarf'],
    adjectives: ['Sun-Washed', 'Earthy', 'Wanderer', 'Festival'],
  },
  streetwear: {
    noun: 'Trendsetter', modifier: 'Urban',
    describe: 'streetwear urban edgy cool sporty sneakers oversized hoodie bold city skate hype energetic',
    summary: 'You dress for the city: comfortable, a little oversized and always current. Sneakers, hoodies and one bold piece are your signature, and you know which drops matter.',
    influence: 'brings a cool, sporty city edge',
    traits: ['Bold', 'Urban', 'Comfort-First', 'Current'],
    palette: { name: 'City Contrast', hexCodes: ['#1C1C1E', '#F5F5F5', '#C8232D', '#808084', '#646932'] },
    colours: ['Black', 'White', 'Red', 'Grey', 'Olive', 'Yellow', 'Navy Blue'],
    types: ['Sweatshirt', 'T-Shirt', 'Track Pants', 'Jeans', 'Casual Shoes', 'Sports Shoes', 'Cap', 'Backpack'],
    adjectives: ['Downtown', 'Off-Duty', 'Street-Ready', 'Bold'],
  },
  classic: {
    noun: 'Classicist', modifier: 'Polished',
    describe: 'classic timeless polished elegant tailored smart professional preppy put together sharp formal confident',
    summary: 'You prefer pieces that never date: tailoring, crisp shirts, good shoes and colours like navy, white and camel. People trust your taste because it always looks put together.',
    influence: 'adds tailoring and a polished finish',
    traits: ['Timeless', 'Polished', 'Structured', 'Confident'],
    palette: { name: 'Timeless Neutrals', hexCodes: ['#20284E', '#F5F5F5', '#D4C0A0', '#6E482D', '#3264B9'] },
    colours: ['Navy Blue', 'White', 'Beige', 'Black', 'Brown', 'Grey', 'Blue'],
    types: ['Shirt', 'Blazer', 'Trousers', 'Formal Shoes', 'Watch', 'Belt'],
    adjectives: ['Sharp', 'Polished', 'Tailored', 'Timeless'],
  },
  eclectic: {
    noun: 'Maximalist', modifier: 'Eclectic',
    describe: 'eclectic playful colourful quirky fun bold prints mix and match creative unique maximal vibrant experimental',
    summary: 'Rules are optional for you. You mix colours, prints and eras with confidence, and your outfits are conversation starters. The fun is in the unexpected combination.',
    influence: 'throws in a playful pop of colour',
    traits: ['Playful', 'Creative', 'Fearless', 'Vibrant'],
    palette: { name: 'Colour Pop', hexCodes: ['#F0CD32', '#EB87AA', '#3264B9', '#EB7828', '#1E7878'] },
    colours: ['Yellow', 'Pink', 'Purple', 'Green', 'Orange', 'Teal', 'Red', 'Turquoise Blue'],
    types: ['Top', 'Skirt', 'Casual Shoes', 'Earrings', 'Sunglasses', 'Shirt'],
    adjectives: ['Technicolour', 'Playful', 'Mix-and-Match', 'Bright'],
  },
  glam: {
    noun: 'Showstopper', modifier: 'Glam',
    describe: 'glamorous glam party sparkle luxe dramatic elegant evening night out sexy confident statement shine',
    summary: 'You love a moment. Statement pieces, rich colours, a bit of shine and heels that click: you dress to be noticed, and you enjoy getting ready as much as the night itself.',
    influence: 'adds a little drama and shine',
    traits: ['Dramatic', 'Luxe', 'Confident', 'Statement'],
    palette: { name: 'Evening Jewel', hexCodes: ['#1C1C1E', '#C8A550', '#6E1928', '#C82882', '#C0C0C4'] },
    colours: ['Black', 'Gold', 'Maroon', 'Red', 'Magenta', 'Silver', 'Pink'],
    types: ['Dress', 'Heels', 'Handbag', 'Earrings', 'Saree', 'Necklace'],
    adjectives: ['Midnight', 'After-Dark', 'Spotlight', 'Luxe'],
  },
  vintage: {
    noun: 'Romantic', modifier: 'Vintage',
    describe: 'vintage retro nostalgic old school romantic thrifted classic 70s 90s cozy warm heritage',
    summary: 'You are drawn to clothes with a story: retro cuts, warm faded colours, thrifted finds and details from another decade. Your look feels personal and a little nostalgic.',
    influence: 'adds a nostalgic, retro touch',
    traits: ['Nostalgic', 'Romantic', 'Characterful', 'Warm'],
    palette: { name: 'Retro Warmth', hexCodes: ['#6E1928', '#C89B28', '#4B3426', '#EEE2C4', '#20284E'] },
    colours: ['Brown', 'Maroon', 'Mustard', 'Cream', 'Olive', 'Navy Blue', 'Coffee Brown'],
    types: ['Shirt', 'Skirt', 'Jeans', 'Formal Shoes', 'Watch', 'Sunglasses'],
    adjectives: ['Retro', 'Nostalgic', 'Throwback', 'Heritage'],
  },
};

export const ARCHETYPE_KEYS = Object.keys(ARCHETYPES) as Archetype[];
