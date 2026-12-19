// The app's screens and account pages (services/pages.ts; tests/urls.test.ts keeps the two in step). Any other path
// still gets the app, which shows its "page not found" screen, but with status 404 for search engines and link checkers.
export const APP_ROUTES = /^\/(|stylist|discover|library|bot|trends|wardrobe|profile|quiz|corrections|onboarding|more|saved|shop|shop\/\d+|wishlist|about|login|signup|forgot|reset-password|verify-email)\/?$/;
