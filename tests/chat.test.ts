import { describe, expect, it } from 'vitest';
import './setup';
import { intentOf, retrieve, sendMessageStream, startChat, NOTE_THRESHOLD } from '../services/chat';
import type { UserProfile } from '../types';

const profile: UserProfile = { uid: 'u', username: 'Asha', styleDNA: null, bodyProfile: { bodyType: '' }, gender: 'Female', wardrobe: [],
  preferences: { category: 'womenswear', ageRange: '', region: '', styles: [], colours: [], sizes: { top: '', bottom: '', shoe: '' }, height: '', fit: '',
    budget: '', brands: [], occasions: [], climate: [] },
  onboarding: { done: true } };

async function reply(message: string, p = profile) {
  let text = '';
  for await (const c of sendMessageStream(startChat(p), message)) text += c.text;
  return text;
}

describe('FusionBot intents', () => {
  it.each([
    ['hi', 'greeting'],
    ['What should I wear to a wedding?', 'outfit'],
    ["what's in my wardrobe", 'wardrobe'],
    ['what is my style dna', 'dna'],
    ['What is cottagecore?', 'style'],
    ['Does navy go with black?', 'note'],
  ])('%s -> %s', (m, intent) => expect(intentOf(m)).toBe(intent));
});

describe('FusionBot retrieval', () => {
  it('finds the right note for paraphrased questions', async () => {
    const cases: [string, RegExp][] = [
      ['can i pair navy blue with black', /navy with a true black/],
      ['what do I wear for a job interview', /interview|dress code/],
      ['tips for looking taller', /taller|lengthen/],
      ['how should I store my silk sari', /silk sarees/],
    ];
    for (const [q, re] of cases) {
      const [top] = await retrieve(q);
      expect(top.score).toBeGreaterThan(NOTE_THRESHOLD);
      expect(top.note.a).toMatch(re);
    }
  });
  it('admits when a question is off-topic', async () => {
    expect(await reply('what is the capital of peru')).toMatch(/not sure/);
  });
  it('builds an outfit from the stylist for outfit requests', async () => {
    const text = await reply('what should I wear to the office tomorrow?');
    expect(text).toMatch(/•/);
  });
  it('answers from the profile', async () => {
    expect(await reply('what is my style dna')).toMatch(/haven't taken/);
    const withItems = { ...profile, wardrobe: [{ id: '1', name: 'Red Top', category: 'Tops' as const, color: 'Red', imageUrl: '' }] };
    expect(await reply("what's in my wardrobe", withItems)).toMatch(/1 item: 1 tops/);
  });
});

describe('FusionBot suggested prompts', () => {
  const tee = { id: 'w1', name: 'White T-shirt', category: 'Tops' as const, color: 'White', imageUrl: 'data:image/png;base64,AA', type: 'T-Shirt' };
  const jeans = { id: 'w2', name: 'Blue Jeans', category: 'Bottoms' as const, color: 'Blue', imageUrl: 'data:image/png;base64,AB', type: 'Jeans' };
  const trousers = { id: 'w3', name: 'Black Trousers', category: 'Bottoms' as const, color: 'Black', imageUrl: 'data:image/png;base64,AC', type: 'Trousers' };
  const shoes = { id: 'w4', name: 'White Casual Shoes', category: 'Footwear' as const, color: 'White', imageUrl: 'data:image/png;base64,AD', type: 'Casual Shoes' };
  const shirt = { id: 'w5', name: 'Navy Blue Shirt', category: 'Tops' as const, color: 'Navy Blue', imageUrl: 'data:image/png;base64,AE', type: 'Shirt' };
  const male = { ...profile, gender: 'Male' as const, preferences: { ...profile.preferences, category: 'menswear' as const } };
  const withWardrobe = { ...male, wardrobe: [tee, jeans, trousers, shoes, shirt] };

  async function rich(message: string, p = profile) {
    let text = '';
    let looks: unknown[] | undefined;
    for await (const c of sendMessageStream(startChat(p), message)) { text += c.text; looks ??= c.looks; }
    return { text, looks: looks as { pieces: { image: string; owned: boolean }[] }[] | undefined };
  }

  it.each([
    ['What should I wear today?', 'outfit'],
    ['What should I wear to a college event?', 'outfit'],
    ['What goes with these black trousers?', 'match'],
    ['Match these trousers', 'match'],
    ['Match these black trousers', 'match'],
    ['Give me five combinations from my wardrobe', 'combos'],
    ['How do I build a minimal wardrobe?', 'capsule'],
  ])('%s -> %s', (m, intent) => expect(intentOf(m)).toBe(intent));

  it('answers "what to wear today" and a college event with ranked looks', async () => {
    for (const q of ['What should I wear today?', 'What should I wear to a college event?']) {
      const r = await rich(q, male);
      expect(r.looks?.length).toBeGreaterThan(0);
      expect(r.text).toMatch(/•/);
    }
  });
  it('builds looks around your own trousers when you own a pair', async () => {
    const r = await rich('What goes with my black trousers?', withWardrobe);
    expect(r.text).toMatch(/Your black trousers/i);
    for (const l of r.looks!) expect(l.pieces.some(p => p.image === trousers.imageUrl)).toBe(true);
  });
  it('uses a catalogue piece when you do not own one', async () => {
    const r = await rich('Match these olive trousers', male);
    expect(r.looks?.length).toBeGreaterThan(0);
    expect(r.text).toMatch(/like this one/);
  });
  it('makes combinations only from your wardrobe, and says so when it is empty', async () => {
    const r = await rich('Five combinations from my wardrobe', withWardrobe);
    expect(r.looks!.length).toBeGreaterThan(0);
    expect(r.looks!.length).toBeLessThanOrEqual(5);
    for (const l of r.looks!) for (const p of l.pieces) expect(p.owned).toBe(true);
    expect((await rich('Five combinations from my wardrobe', male)).text).toMatch(/wardrobe is empty/);
  });
  it('describes a minimal wardrobe from the engine\'s Minimalist looks', async () => {
    const r = await rich('Help me build a minimal wardrobe', male);
    expect(r.text).toMatch(/in \d+ of \d+ looks/);
    expect(r.looks).toHaveLength(3);
  });
});

describe('FusionBot says where each answer came from', () => {
  async function sourceOf(message: string) {
    for await (const c of sendMessageStream(startChat(profile), message)) if (c.source) return c.source;
    return undefined;
  }
  it('labels rules, the style library and the written notes', async () => {
    expect(await sourceOf('what should I wear to the office tomorrow?')).toBe('rules');
    expect(await sourceOf('what is my style dna')).toBe('rules');
    expect(await sourceOf('what is cottagecore')).toBe('library');
    expect(await sourceOf('how should I store my silk sari')).toBe('notes'); // no local model or cloud AI in tests
    expect(await sourceOf('what is the capital of peru')).toBe('rules'); // the "not my area" reply is written
  });
});
