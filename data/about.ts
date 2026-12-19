/** The wardrobe classifier's test results quoted on /about, from ml/reports/garments.json (all test photos).
 * tests/about.test.ts fails if these drift from the report. */
export const ABOUT_METRICS = {
  testPhotos: 2613,
  heads: { categoryAccuracy: 0.9747, categoryMacroF1: 0.9356, typeAccuracy: 0.9006, typeMacroF1: 0.8785 },
  nearestCentroid: { categoryAccuracy: 0.8454, categoryMacroF1: 0.7672, typeAccuracy: 0.7645, typeMacroF1: 0.7311 },
  majorityClass: { categoryAccuracy: 0.3081, categoryMacroF1: 0.0785, typeAccuracy: 0.1436, typeMacroF1: 0.0072 },
};
