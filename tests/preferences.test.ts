// Each profile answer the engine reads must change what it picks. Counted over many seeded looks, with and without the answer.
import { describe, expect, it } from 'vitest';
import './setup';
import { generateOutfitsForMood, tasteScore, type Piece, type Taste } from '../services/styleEngine';
import { ARCHETYPES } from '../data/archetypes';
import { buildHomeLooks, tasteFromPreferences } from '../services/personalise';
import { emptyPreferences, genderFor } from '../services/dbService';
import type { UserProfile } from '../types';

function rng(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}

const SEEDS = 40;
async function count(taste: Taste, hit: (p: Piece) => boolean, gender: UserProfile['gender'], occasion = 'Casual Hangout') {
  let n = 0;
  for (let seed = 1; seed <= SEEDS; seed++) {
    const o = await generateOutfitsForMood('', occasion, gender, false, [], undefined, undefined, rng(seed), new Set(), taste);
    n += o.pieces.filter(hit).length;
  }
  return n;
}
// Printed so the README numbers can be checked: [answer, pieces with it, pieces without it] over 40 looks.
const effect = async (name: string, taste: Taste, hit: (p: Piece) => boolean, gender: UserProfile['gender'], occasion?: string) => {
  const [withIt, without] = [await count(taste, hit, gender, occasion), await count({}, hit, gender, occasion)];
  console.log(`preference effect: ${name} ${withIt} vs ${without} matching pieces over ${SEEDS} looks`);
  return { withIt, without };
};

describe('every preference the engine reads shifts the looks', () => {
  it('favourite colour: more pieces in that colour', async () => {
    const { withIt, without } = await effect('colour Red', { colours: ['Red'] }, p => p.colour === 'Red', 'Female');
    expect(withIt).toBeGreaterThanOrEqual(without * 2 + 5);
  });

  it('preferred style: more of that style\'s garment types', async () => {
    const types = ARCHETYPES.streetwear.types;
    const { withIt, without } = await effect('style streetwear', { styles: ['streetwear'] }, p => types.includes(p.type), 'Male');
    expect(withIt).toBeGreaterThan(without);
  });

  it('brands: more pieces from the brands you picked', async () => {
    const { withIt, without } = await effect('brand Nike', { brands: ['Nike'] }, p => p.name.startsWith('Nike '), 'Male');
    expect(withIt).toBeGreaterThan(without * 1.5); // Nike is already common in the men's line
  });

  it('climate: cold winters favours winter and autumn catalogue pieces', async () => {
    const taste = tasteFromPreferences({ ...emptyPreferences(), climate: ['cold'] });
    expect(taste.seasons).toEqual(['Winter', 'Fall']);
    const { withIt, without } = await effect('climate cold', taste, p => p.season === 'Winter' || p.season === 'Fall', 'Female');
    expect(withIt).toBeGreaterThan(without);
  });

  it('fit: relaxed favours loose garment types, slim favours tailored ones', async () => {
    const loose = ['Sweatshirt', 'Sweater', 'Kurta', 'Track Pants', 'Shorts', 'Jumpsuit'];
    const relaxed = await effect('fit Relaxed', { fit: 'Relaxed' }, p => loose.includes(p.type), 'Male');
    expect(relaxed.withIt).toBeGreaterThan(relaxed.without);
    const slim = await effect('fit Slim', { fit: 'Slim' }, p => ['Shirt', 'Blazer', 'Trousers', 'Leggings'].includes(p.type), 'Male', 'Creative / Artsy');
    expect(slim.withIt).toBeGreaterThan(slim.without);
    expect(tasteScore({ type: 'Sweatshirt' } as Piece, { fit: 'Regular' })).toBe(0); // regular changes nothing
  });

  it('occasions: the first home look is for your first occasion', async () => {
    const p = { ...emptyPreferences('menswear'), occasions: ['gym'] };
    const [look] = await buildHomeLooks(p, genderFor(p.category), [], undefined, undefined, rng(3));
    expect(look.occasion).toBe('Workout / Fitness');
    expect(look.pieces.every(x => ['Sports', 'Casual'].includes(x.usage) || ['Watch', 'Cap', 'Backpack'].includes(x.type))).toBe(true);
  });

  it('a whole profile: home looks for a red-loving profile hold more red than a neutral one', async () => {
    const red = { ...emptyPreferences('womenswear'), colours: ['Red'] };
    const plain = emptyPreferences('womenswear');
    let withRed = 0, without = 0;
    for (let seed = 1; seed <= 20; seed++) {
      for (const l of await buildHomeLooks(red, 'Female', [], undefined, undefined, rng(seed))) withRed += l.pieces.filter(x => x.colour === 'Red').length;
      for (const l of await buildHomeLooks(plain, 'Female', [], undefined, undefined, rng(seed))) without += l.pieces.filter(x => x.colour === 'Red').length;
    }
    console.log(`preference effect: home looks red profile ${withRed} vs neutral ${without} red pieces over 20 x 2 looks`);
    expect(withRed).toBeGreaterThanOrEqual(without * 2 + 5);
  });

  it('budget, sizes, height, age and region change nothing (no prices or sizes in the catalogue)', () => {
    const t = tasteFromPreferences({ ...emptyPreferences(), budget: 'Luxury', region: 'India', ageRange: '25–34', height: '180',
      sizes: { top: 'M', bottom: '32', shoe: 'UK 9' } });
    expect(t).toEqual({ colours: [], styles: [], brands: [], fit: '', seasons: [] });
  });
});
