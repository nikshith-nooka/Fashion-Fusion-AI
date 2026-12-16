// FusionBot retrieval check: reworded questions -> does the closest note answer them, and are off-topic questions
// turned away? The questions below are reworded by hand (not the notes' own wording) and were written after the
// notes and the 0.45 threshold were fixed. They were written by the same person as the notes, so this is a sanity
// check, not a benchmark. Writes ml/reports/chat.json.
// Usage: npx vite-node@3 scripts/eval_chat.ts
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import '../tests/setup.ts';
import { intentOf, NOTE_THRESHOLD, retrieve } from '../services/chat.ts';

const IN_SCOPE: [string, string][] = [
  ['is it ok to pair navy blue and black', 'Does navy go with black?'],
  ['brown shoes with a black outfit, yes or no?', 'Can I wear brown and black together?'],
  ['I bought olive chinos, what top colours work', 'What colours go with olive green?'],
  ['camel coat, which colours go with it', 'What colours go with beige or camel?'],
  ['burgundy sweater pairing ideas', 'What colour goes with maroon or burgundy?'],
  ['which shirt colour for charcoal grey pants', 'What colour shirt goes with grey trousers?'],
  ['mustard top, what bottoms', 'What colours go with mustard yellow?'],
  ['tips for wearing pastels', 'How do I wear pastel colours?'],
  ['is a full black look boring', 'Can I wear all black?'],
  ['how many colours is too many in one look', 'How many colours should an outfit have?'],
  ['best colours for dusky skin tone', 'What colours suit dark or brown skin?'],
  ['jean jacket with jeans, is that a crime', 'Is denim on denim okay?'],
  ['can I combine stripes and florals', 'How do I mix prints and patterns?'],
  ['attending my friend\'s shaadi, what do I wear', 'What should I wear to an Indian wedding as a guest?'],
  ['outfit for a sangeet night', 'What should I wear to a mehendi or sangeet?'],
  ['Diwali party clothes', 'What should I wear for Diwali?'],
  ['interview at a bank next week, how should I dress', 'What should I wear to a job interview?'],
  ['what does smart casual office dress mean', 'What is business casual?'],
  ['clothes for a first date at a cafe', 'What should I wear on a first date?'],
  ['going clubbing saturday', 'What to wear to a party or club?'],
  ['beach holiday in Goa packing', 'What should I wear to the beach or Goa?'],
  ['rainy season clothes that dry fast', 'What to wear in the monsoon or rain?'],
  ['how to dress warm in a cold north Indian winter', 'What should I wear in winter, like in Delhi?'],
  ['workout clothes advice', 'What should I wear to the gym?'],
  ['comfy outfit for a long flight', 'What to wear for travel or a flight?'],
  ['how long should my pants be', 'How should trousers fit?'],
  ['I am short, how to appear taller', 'How do I look taller?'],
  ['I have wide hips and narrow shoulders, what flatters', 'What suits a pear body shape?'],
  ['broad shoulders and slim hips, what should I wear', 'What suits an inverted triangle body shape?'],
  ['basic pieces everyone should own', 'What are wardrobe essentials or a capsule wardrobe?'],
  ['how often should I wash my jeans', 'How do I take care of jeans?'],
  ['my white shoes got dirty, how to clean', 'How do I keep white sneakers clean?'],
  ['does my belt need to match my shoes', 'Should my belt match my shoes?'],
  ['sneakers with a blazer and trousers, okay?', 'Can I wear sneakers with a suit or formal outfit?'],
  ['picking sunglasses for a round face', 'Which sunglasses suit my face shape?'],
  ['is wearing the same dress twice bad', 'Is it okay to repeat outfits?'],
];
const OFF_TOPIC = [
  'what is the capital of France', 'help me fix my python code', 'who won the cricket match yesterday',
  'recommend a good pasta recipe', 'what is the weather tomorrow', 'explain quantum computing',
  'how do I invest in mutual funds', 'write me a poem about cats', 'what time is it in Tokyo', 'book a cab to the airport',
];

let right = 0, top3 = 0, wronglyRefused = 0;
const misses: string[] = [];
for (const [q, want] of IN_SCOPE) {
  const hits = await retrieve(q);
  const routed = intentOf(q);
  if (hits[0].score < NOTE_THRESHOLD) wronglyRefused++;
  if (hits[0].note.q === want) right++; else misses.push(`${q} -> ${hits[0].note.q} (${hits[0].score.toFixed(2)})${routed !== 'note' ? ` [routed: ${routed}]` : ''}`);
  if (hits.some(h => h.note.q === want)) top3++;
}
let refused = 0;
for (const q of OFF_TOPIC) if ((await retrieve(q))[0].score < NOTE_THRESHOLD) refused++;
const report = {
  date: new Date().toISOString().slice(0, 10), in_scope: IN_SCOPE.length, off_topic: OFF_TOPIC.length,
  top1_note_accuracy: +(right / IN_SCOPE.length).toFixed(3), top3_note_accuracy: +(top3 / IN_SCOPE.length).toFixed(3),
  in_scope_refused: wronglyRefused, off_topic_refused: +(refused / OFF_TOPIC.length).toFixed(3), misses,
};
console.log(report);
writeFileSync(resolve(import.meta.dirname, '../ml/reports/chat.json'), JSON.stringify(report, null, 1) + '\n');
