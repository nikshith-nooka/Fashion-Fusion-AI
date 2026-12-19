import { describe, expect, it } from 'vitest';
import { APP_ROUTES } from '../cloudflare/routes.js';
import { AUTH_PATH, PATHS, pageMeta, viewOf } from '../services/pages';

describe("the Worker's list of app URLs", () => {
  it('matches every screen and account page, so none of them gets a 404', () => {
    const screens = Object.values(PATHS).map(p => (p === '/shop/' ? '/shop/123' : p));
    const auth = AUTH_PATH.source.match(/\(([^)]+)\)/)![1].split('|').map(p => `/${p}`);
    for (const p of [...screens, ...auth]) expect(APP_ROUTES.test(p), p).toBe(true);
  });
  it('leaves out everything else, which the app also treats as not found', () => {
    for (const p of ['/no-such-page', '/admin', '/shop/abc', '/shop/1/2', '/about/x', '//about']) {
      expect(APP_ROUTES.test(p), p).toBe(false);
      expect(viewOf(p), p).toBeUndefined();
    }
  });
});

describe('page titles', () => {
  it('names each page, and says when there is nothing at a URL', () => {
    expect(pageMeta('/wardrobe', true).title).toBe('Wardrobe · Fashion Fusion');
    expect(pageMeta('/shop/123', true).title).toBe('Piece · Fashion Fusion');
    expect(pageMeta('/login', false).title).toBe('Log in · Fashion Fusion');
    expect(pageMeta('/', false).title).toBe('Fashion Fusion: your personal stylist');
    expect(pageMeta('/no-such-page', true).title).toBe('Page not found · Fashion Fusion');
    expect(pageMeta('/about', false).description).toMatch(/trained wardrobe classifier/);
  });
});
