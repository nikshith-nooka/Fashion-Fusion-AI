import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { APP_ROUTES } from '../cloudflare/routes.js';
import { PATHS, pageMeta, viewOf } from '../services/pages';

describe("the Worker's list of app URLs", () => {
  it('matches every screen, so none of them gets a 404', () => {
    for (const p of Object.values(PATHS).map(p => (p === '/shop/' ? '/shop/123' : p))) expect(APP_ROUTES.test(p), p).toBe(true);
  });
  it('leaves out everything else, the old account pages included, which the app also treats as not found', () => {
    for (const p of ['/no-such-page', '/admin', '/login', '/signup', '/forgot', '/reset-password', '/verify-email', '/shop/abc', '/shop/1/2', '/about/x', '//about']) {
      expect(APP_ROUTES.test(p), p).toBe(false);
      expect(viewOf(p), p).toBeUndefined();
    }
  });
  it('lists only real pages in the sitemap', () => {
    const locs = [...readFileSync('public/sitemap.xml', 'utf8').matchAll(/<loc>https:\/\/fashion\.nikshith\.cv(\/[^<]*)<\/loc>/g)].map(m => m[1]);
    expect(locs).toEqual(['/', '/about', '/your-data']);
    for (const p of locs) expect(APP_ROUTES.test(p), p).toBe(true);
  });
});

describe('page titles', () => {
  it('names each page, and says when there is nothing at a URL', () => {
    expect(pageMeta('/wardrobe').title).toBe('Wardrobe · Fashion Fusion');
    expect(pageMeta('/shop/123').title).toBe('Piece · Fashion Fusion');
    expect(pageMeta('/your-data').title).toBe('Your data · Fashion Fusion');
    expect(pageMeta('/', true).title).toBe('Fashion Fusion: your personal stylist');
    expect(pageMeta('/login').title).toBe('Page not found · Fashion Fusion');
    expect(pageMeta('/no-such-page').title).toBe('Page not found · Fashion Fusion');
    expect(pageMeta('/about').description).toMatch(/trained wardrobe classifier/);
  });
});
