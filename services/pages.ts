// Every URL of the app in one place: the screens (App.tsx), their titles, and the list the Worker uses to answer
// 404 for anything else (cloudflare/worker.js, kept in step by tests/urls.test.ts).

export type View = 'dashboard' | 'stylist' | 'discover' | 'bot' | 'trends' | 'quiz' | 'wardrobe' | 'profile' | 'library' | 'corrections'
  | 'onboarding' | 'more' | 'saved' | 'shop' | 'product' | 'wishlist' | 'about';

// One URL per screen.
export const PATHS: Record<View, string> = {
  dashboard: '/', stylist: '/stylist', discover: '/discover', library: '/library', bot: '/bot', trends: '/trends',
  wardrobe: '/wardrobe', profile: '/profile', quiz: '/quiz', corrections: '/corrections', onboarding: '/onboarding', more: '/more', saved: '/saved',
  shop: '/shop', product: '/shop/', wishlist: '/wishlist', about: '/about', // a product is /shop/<catalogue id>
};

export const viewOf = (path: string): View | undefined => (/^\/shop\/\d+\/?$/.test(path) ? 'product'
  : (Object.keys(PATHS) as View[]).find(v => v !== 'product' && PATHS[v] === (path.replace(/\/+$/, '') || '/')));

/** The account pages shown while logged out (and the email-link pages, shown either way). */
export const AUTH_PATH = /^\/(login|signup|forgot|reset-password|verify-email)\/?$/;

const TITLES: Record<View, [string, string]> = {
  dashboard: ['Home', 'Outfit ideas for your day, ranked for your mood and occasion.'],
  stylist: ['AI Stylist', 'Looks for a mood and an occasion, from the catalogue or your own wardrobe.'],
  discover: ['Discover', 'Browse looks by style: casual, formal, streetwear, traditional and more.'],
  library: ['Style library', '37 fashion styles explained, each with a starter look.'],
  bot: ['FusionBot', 'Ask what to wear, what goes with a piece, or how to style it.'],
  trends: ['Trend Pulse', 'Which styles people read about most, from Wikipedia page views.'],
  wardrobe: ['Wardrobe', 'Your own clothes, read from photos, ready to style.'],
  profile: ['Profile', 'Your answers, sizes and preferences.'],
  quiz: ['Style DNA quiz', 'Five questions about your taste.'],
  corrections: ['Photo corrections', 'Export your fixes to wardrobe photos.'],
  onboarding: ['Set up', 'A few optional questions that shape your looks.'],
  more: ['More', 'Every screen of Fashion Fusion.'],
  saved: ['Saved looks', 'Looks you kept to wear later.'],
  shop: ['Shop', 'Search every piece in the catalogue.'],
  product: ['Piece', 'A catalogue piece and the looks built around it.'],
  wishlist: ['Wishlist', 'Pieces you want to remember.'],
  about: ['About', 'How Fashion Fusion works: the trained wardrobe classifier, the data, the rules and their limits.'],
};
const AUTH_TITLES: Record<string, string> = {
  login: 'Log in', signup: 'Create account', forgot: 'Reset your password', 'reset-password': 'Choose a new password', 'verify-email': 'Confirm your email',
};
const SITE = 'Fashion Fusion';
const DEFAULT_DESCRIPTION = 'Outfit ideas for your day, a style quiz, a wardrobe of your own clothes and a style chat, all on your device.';

/** The tab title and meta description for a path. */
export function pageMeta(path: string, loggedIn: boolean): { title: string; description: string } {
  const auth = AUTH_PATH.exec(path)?.[1];
  if (auth) return { title: `${AUTH_TITLES[auth]} · ${SITE}`, description: DEFAULT_DESCRIPTION };
  const view = viewOf(path);
  if (!view) return { title: `Page not found · ${SITE}`, description: DEFAULT_DESCRIPTION };
  if (view === 'dashboard' && !loggedIn) return { title: `${SITE}: your personal stylist`, description: DEFAULT_DESCRIPTION };
  const [title, description] = TITLES[view];
  return { title: `${title} · ${SITE}`, description };
}
