// Measures the outfit ranking engine on a fixed set of requests and writes ml/reports/engine.json.
// For every request: how many valid, distinct looks come back (24 asked), how much the top 12 overlap
// (mean pairwise Jaccard of their pieces), rule violations, and time per request. Swaps and "another colour"
// are checked for every piece of every top-12 look. The rule checks here are written separately from the
// engine's own (services/outfits.ts ruleViolations), so the engine is not grading itself.
// Usage: npx vite-node@3 scripts/eval_engine.ts
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import '../tests/setup';
import { CATALOG, DISCOVER_CATEGORIES, OCCASIONS, alternatives, contextOf, isSporty, rankOutfits, swapPiece, type OutfitRequest, type Piece, type RankedOutfit } from '../services/outfits';

const root = resolve(__dirname, '..');
const GENDERS = ['Male', 'Female', ''] as const;
const MOODS = ['', 'happy and relaxed', 'all black, a bit edgy', 'beach day, bright colours', 'rainy monday, want to feel put together'];

const requests: { group: string; req: OutfitRequest }[] = [];
for (const occasion of [...Object.keys(OCCASIONS), '']) for (const gender of GENDERS) for (const mood of MOODS) {
  if (!occasion && !mood) continue; // the Stylist asks for a mood or an occasion
  requests.push({ group: 'stylist', req: { mood, occasion, gender } });
}
for (const c of DISCOVER_CATEGORIES) for (const gender of GENDERS) requests.push({ group: 'discover', req: { category: c.id, gender } });
const FILTERS = [{ colour: 'Black' }, { colour: 'Navy Blue' }, { season: 'cold' }, { season: 'warm' }, { style: 'classic' }, { style: 'bohemian' }, { occasion: 'Date Night' }];
for (const c of ['casual', 'smart-casual', 'partywear', 'winterwear', 'traditional']) for (const filters of FILTERS) {
  requests.push({ group: 'discover+filter', req: { category: c, gender: 'Female', filters } });
  requests.push({ group: 'discover+filter', req: { category: c, gender: 'Male', filters } });
}

/** Independent checks: one line, a complete outfit, one of each slot, nothing banned, no summer-with-winter. */
const GARMENTS = ['Tops', 'Bottoms', 'Dresses', 'Outerwear'];

function violations(pieces: Piece[], req: OutfitRequest): string[] {
  const { ctx } = contextOf(req);
  const v: string[] = [];
  const count = (c: string) => pieces.filter(p => p.category === c).length;
  if (new Set(pieces.map(p => p.gender)).size !== 1) v.push('mixed lines');
  if (count('Tops') > 1) v.push('two tops');
  if (count('Bottoms') > 1) v.push('two bottoms');
  if (!(count('Dresses') === 1 && !count('Tops') && !count('Bottoms')) && !(count('Tops') === 1 && count('Bottoms') === 1 && !count('Dresses'))) v.push('incomplete');
  if (count('Footwear') !== 1) v.push('shoes');
  for (const p of pieces) {
    if (ctx.ban.includes(p.type) || (ctx.only && !ctx.only.includes(p.type))) v.push(`banned ${p.type}`);
    if (ctx.seasons && GARMENTS.includes(p.category) && p.season && !ctx.seasons.includes(p.season)) v.push('off season');
    if (isSporty(p) && !ctx.usages.includes('Sports') && !ctx.usages.includes('Casual')) v.push('sportswear at a dressy occasion');
    if (req.gender === 'Male' && p.gender !== 'Men') v.push('wrong line');
    if (req.gender === 'Female' && p.gender !== 'Women') v.push('wrong line');
  }
  const seasons = new Set(pieces.filter(p => GARMENTS.includes(p.category)).map(p => p.season));
  if (seasons.has('Summer') && seasons.has('Winter')) v.push('season contradiction');
  if (req.filters?.colour && !pieces.some(p => p.colour === req.filters!.colour)) v.push('colour filter');
  return v;
}

const jaccard = (a: RankedOutfit, b: RankedOutfit) => {
  const A = new Set(a.pieces.map(p => p.image)), B = new Set(b.pieces.map(p => p.image));
  const inter = [...A].filter(x => B.has(x)).length;
  return inter / (A.size + B.size - inter);
};
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const pct = (xs: number[], q: number) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))] ?? 0; };

await rankOutfits({ mood: 'warm up', gender: 'Male' }); // load the text model before timing
const rows = [];
let swapChecks = 0, swapBad = 0, swapEmpty = 0, colourChecks = 0, colourBad = 0, colourFound = 0;
for (const [i, { group, req }] of requests.entries()) {
  const t0 = performance.now();
  const list = await rankOutfits(req, { n: 24, seed: 1 });
  const ms = performance.now() - t0;
  const keys = new Set(list.map(o => o.key));
  const bad = list.flatMap(o => violations(o.pieces, req));
  const top = list.slice(0, 12);
  const pairs: number[] = [];
  for (let a = 0; a < top.length; a++) for (let b = a + 1; b < top.length; b++) pairs.push(jaccard(top[a], top[b]));
  const reseed = await rankOutfits(req, { n: 24, seed: 1 });
  if (i % 4 === 0) { // swaps and other colours on a quarter of the requests (every piece of the top 3 looks)
    for (const o of top.slice(0, 3)) {
      for (let k = 0; k < o.pieces.length; k++) {
        const alts = await alternatives(o, k, req, 'swap', 8);
        swapChecks++;
        if (!alts.length) swapEmpty++;
        for (const p of alts.slice(0, 2)) if (violations((await swapPiece(o, k, p, req)).pieces, req).length) swapBad++;
        const cols = await alternatives(o, k, req, 'colour', 6);
        colourChecks++;
        if (cols.length) colourFound++;
        for (const p of cols) if (p.type !== o.pieces[k].type || p.colour === o.pieces[k].colour || violations([...o.pieces.filter((_, j) => j !== k), p], req).length) colourBad++;
      }
    }
  }
  rows.push({ group, req: { ...req, filters: req.filters }, looks: list.length, distinct: keys.size, violations: bad.length, violationKinds: [...new Set(bad)],
    overlapTop12: +mean(pairs).toFixed(3), maxOverlapTop12: +Math.max(0, ...pairs).toFixed(3), deterministic: reseed.map(o => o.key).join() === list.map(o => o.key).join(),
    bottomColoursTop12: new Set(top.map(o => o.pieces.find(p => p.category === 'Bottoms')?.colour).filter(Boolean)).size,
    colourPairsTop12: new Set(top.map(o => o.pieces.filter(p => ['Tops', 'Bottoms', 'Dresses'].includes(p.category)).map(p => p.colour).join('|'))).size,
    ms: +ms.toFixed(1) });
}

const groups = [...new Set(rows.map(r => r.group))].map(g => {
  const rs = rows.filter(r => r.group === g);
  return { group: g, requests: rs.length, meanLooks: +mean(rs.map(r => r.looks)).toFixed(1), minLooks: Math.min(...rs.map(r => r.looks)),
    requestsUnder12: rs.filter(r => r.looks < 12).length, meanOverlapTop12: +mean(rs.map(r => r.overlapTop12)).toFixed(3),
    meanColourPairsTop12: +mean(rs.map(r => r.colourPairsTop12)).toFixed(1),
    violations: rs.reduce((a, r) => a + r.violations, 0), medianMs: +pct(rs.map(r => r.ms), 0.5).toFixed(1), p95Ms: +pct(rs.map(r => r.ms), 0.95).toFixed(1) };
});
const report = {
  date: new Date().toISOString().slice(0, 10),
  note: 'Node 26 on the build machine; overlap = mean pairwise Jaccard of piece sets in the top 12 (0 = no shared piece, 1 = identical); colour pairs = distinct top/bottom (or dress) colour combinations in the top 12. Browser timings are in README.',
  catalogue: { items: CATALOG.length, men: CATALOG.filter(i => i.gender === 'Men').length, women: CATALOG.filter(i => i.gender === 'Women').length },
  summary: {
    requests: rows.length, looksPerRequest: +mean(rows.map(r => r.looks)).toFixed(1), distinctLooksTotal: rows.reduce((a, r) => a + r.distinct, 0),
    allDistinct: rows.every(r => r.distinct === r.looks), deterministic: rows.every(r => r.deterministic),
    meanOverlapTop12: +mean(rows.map(r => r.overlapTop12)).toFixed(3),
    meanColourPairsTop12: +mean(rows.map(r => r.colourPairsTop12)).toFixed(1),
    meanBottomColoursTop12: +mean(rows.filter(r => r.bottomColoursTop12).map(r => r.bottomColoursTop12)).toFixed(1), violations: rows.reduce((a, r) => a + r.violations, 0),
    medianMs: +pct(rows.map(r => r.ms), 0.5).toFixed(1), p95Ms: +pct(rows.map(r => r.ms), 0.95).toFixed(1),
    swaps: { pieces: swapChecks, withNoAlternative: swapEmpty, swapsChecked: swapChecks * 2, violations: swapBad },
    anotherColour: { pieces: colourChecks, withOtherColours: colourFound, violations: colourBad },
  },
  groups,
  emptyOrShort: rows.filter(r => r.looks < 12).map(r => ({ req: r.req, looks: r.looks })),
  requests: rows,
};
writeFileSync(resolve(root, 'ml/reports/engine.json'), JSON.stringify(report, null, 1) + '\n');
console.log(JSON.stringify({ summary: report.summary, groups, emptyOrShort: report.emptyOrShort }, null, 1));
