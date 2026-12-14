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
