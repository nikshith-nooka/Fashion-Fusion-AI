// Measures the colour reader (services/colour.ts dominantColour) on the held-out test photos of Fashion
// Product Images, against each product's listed colour. Photos are scaled to 64x64 as the app does.
// Usage: node scripts/eval_colour.ts [val|test]   (val for tuning; test is written to ml/reports/colour.json)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { colourInfo, dominantColour } from '../services/colour.ts';

const root = resolve(import.meta.dirname, '..');
const split = process.argv[2] ?? 'test';
const rows = readFileSync(resolve(root, 'ml/data/labels.csv'), 'utf8').trim().split(/\r?\n/).slice(1).map(l => l.split(','))
  .filter(r => r[0] === 'fpi' && r[6] === split && r[5] && r[5] !== 'Multi');

let exact = 0, family = 0, n = 0;
const confusions = new Map<string, number>();
for (const r of rows) {
  const truth = colourInfo(r[5]);
  if (!truth) continue;
  const { data } = await sharp(resolve(root, r[2])).resize(64, 64, { fit: 'fill' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const got = dominantColour(new Uint8ClampedArray(data), 64, 64);
  n++;
  if (got.name === truth.name) exact++;
  if (got.family === truth.family) family++;
  else confusions.set(`${truth.name} -> ${got.name}`, (confusions.get(`${truth.name} -> ${got.name}`) ?? 0) + 1);
}
const report = {
  date: new Date().toISOString().slice(0, 10),
  split,
  photos: n,
  exact_name_accuracy: +(exact / n).toFixed(4),
  same_family_accuracy: +(family / n).toFixed(4),
  top_family_errors: [...confusions].sort((a, b) => b[1] - a[1]).slice(0, 12),
};
if (split === 'test') writeFileSync(resolve(root, 'ml/reports/colour.json'), JSON.stringify(report, null, 1) + '\n');
console.log(report);
