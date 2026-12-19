import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ABOUT_METRICS } from '../data/about';

// The About page quotes the test report; this fails if a retrain changes the report and the page isn't updated.
const report = JSON.parse(readFileSync(new URL('../ml/reports/garments.json', import.meta.url), 'utf8'));
const pick = (r: Record<string, number>) => ({ categoryAccuracy: r.category_accuracy, categoryMacroF1: r.category_macro_f1, typeAccuracy: r.type_accuracy, typeMacroF1: r.type_macro_f1 });

describe('About page numbers', () => {
  it('match ml/reports/garments.json', () => {
    expect(ABOUT_METRICS.testPhotos).toBe(report.test.all.photos);
    expect(ABOUT_METRICS.heads).toEqual(pick(report.test.all));
    expect(ABOUT_METRICS.nearestCentroid).toEqual(pick(report.test_baselines.nearest_centroid.all));
    expect(ABOUT_METRICS.majorityClass).toEqual(pick(report.test_baselines.majority_class.all));
  });
  it('show the trained heads beating both baselines', () => {
    for (const base of [ABOUT_METRICS.nearestCentroid, ABOUT_METRICS.majorityClass])
      for (const k of Object.keys(base) as (keyof typeof base)[]) expect(ABOUT_METRICS.heads[k]).toBeGreaterThan(base[k]);
  });
});
