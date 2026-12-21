import React from 'react';
import { Link } from 'react-router-dom';
import { Card, PageHeader } from '../components/ui';
import { ABOUT_METRICS } from '../data/about';


const pct = (x: number) => `${(x * 100).toFixed(1)} %`;
const REPO = 'https://github.com/nikshith-nooka/Fashion-Fusion-AI/blob/main';

const SOURCES: [string, string][] = [
  ['Classifier trained here', 'Wardrobe photos: the category and garment type of a piece.'],
  ['Written rules', 'Every look, Discover, Shop, the gap finder, the Style DNA quiz and most FusionBot answers. The rules rank 1,904 real catalogue pieces against your profile.'],
  ['Sentence model (pretrained)', 'Matches a mood to a style, and a question to one of 53 written style notes. all-MiniLM-L6-v2, runs on your device.'],
  ['Wikipedia', 'The style library text and Trend Pulse (page views).'],
];

export const About: React.FC = () => {
  const m = ABOUT_METRICS;
  const rows: [string, typeof m.heads][] = [['Trained heads (used in the app)', m.heads], ['Nearest class average, same features', m.nearestCentroid], ['Always the most common class', m.majorityClass]];
  return (
    <div className="max-w-3xl space-y-8">
      <PageHeader title="How Fashion Fusion works" intro="What answers each part of the app, what was trained here, and how well it does. Everything runs in your browser: your photos and answers stay on your device." />

      <Card className="p-5 space-y-3">
        <h2 className="font-semibold">The one model trained here: the wardrobe photo reader</h2>
        <p className="text-ink-2">A photo of one piece goes through DINOv2-small (a pretrained image model, frozen) and then two small classifiers trained here on its 768 features: one for the category (6 classes), one for the garment type (35 types). The colour is read by a written rule, not a model.</p>
        <p className="text-ink-2">Tested once on {m.testPhotos.toLocaleString('en')} held-out photos (shop photos and phone photos of real clothes), next to two simple baselines on the same photos:</p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-ink-3"><tr className="border-b border-line">{['Model', 'Category accuracy', 'Category macro-F1', 'Type accuracy', 'Type macro-F1'].map(h => <th key={h} scope="col" className="py-2 pr-4 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {rows.map(([name, r]) => (
                <tr key={name}><th scope="row" className="py-2 pr-4 font-medium">{name}</th>
                  {[r.categoryAccuracy, r.categoryMacroF1, r.typeAccuracy, r.typeMacroF1].map((v, i) => <td key={i} className="py-2 pr-4 num">{pct(v)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-ink-3">Weak spots: outerwear on phone photos, heels against flats, and blazers. Colour names match the shop's own label 38.9 % of the time. Details in the <a className="underline" href={`${REPO}/MODEL_CARD_WARDROBE.md`}>model card</a> and the <a className="underline" href={`${REPO}/ml/reports/garments.md`}>test report</a>.</p>
      </Card>

      <Card className="p-5 space-y-3">
        <h2 className="font-semibold">Where an answer comes from</h2>
        <p className="text-ink-2">FusionBot shows its source under each answer, and the wardrobe says when the classifier read a photo.</p>
        <dl className="space-y-3">
          {SOURCES.map(([k, v]) => <div key={k}><dt className="font-medium">{k}</dt><dd className="text-ink-2">{v}</dd></div>)}
        </dl>
        <p className="text-sm text-ink-3">One more source exists only in your own copy of the code, not on this site: a small on-device language model that rephrases style notes (installed with <code>npm run fetch-chat-model</code>).</p>
      </Card>

      <Card className="p-5 space-y-3">
        <h2 className="font-semibold">Data and licences</h2>
        <ul className="list-disc pl-5 text-ink-2 space-y-1">
          <li>Fashion Product Images (Param Aggarwal), MIT: the catalogue and most training photos.</li>
          <li>Clothing dataset (Alexey Grigorev), CC0: phone photos of real clothes, for training and testing.</li>
          <li>DINOv2-small (Meta) and all-MiniLM-L6-v2, Apache-2.0: pretrained, not changed.</li>
          <li>Wikipedia text (CC BY-SA) and page views (CC0); editorial photos from Wikimedia Commons, credited in <a className="underline" href={`${REPO}/DATASET.md`}>DATASET.md</a>.</li>
        </ul>
      </Card>

      <Card className="p-5 space-y-2">
        <h2 className="font-semibold">Limits</h2>
        <ul className="list-disc pl-5 text-ink-2 space-y-1">
          <li>There are no accounts: your data stays in this browser, so nothing syncs between devices. <Link to="/your-data" className="underline">Your data</Link> shows what is stored and lets you download or delete it.</li>
          <li>The reader knows 6 categories, 35 types and 32 colour names; anything else is filed under the nearest one, or as Unknown.</li>
          <li>Looks are ranked by written rules, not learned from what people liked.</li>
        </ul>
      </Card>

      <p className="text-sm text-ink-3"><Link to="/" className="underline">Back to Fashion Fusion</Link></p>
    </div>
  );
};
