import { describe, expect, it } from 'vitest';
import { loginFor, safeNext } from '../services/next';

describe('safeNext', () => {
  it('keeps paths on this site, with their query', () => {
    expect(safeNext('/wardrobe')).toBe('/wardrobe');
    expect(safeNext('/discover?c=smart-casual')).toBe('/discover?c=smart-casual');
  });
  it('refuses anything that would leave the site', () => {
    for (const bad of ['//evil.example', '/\\evil.example', 'https://evil.example', 'evil.example', 'javascript:alert(1)', '', null, undefined])
      expect(safeNext(bad)).toBeNull();
  });
  it('round-trips through the login link', () => {
    const next = new URL(`https://x${loginFor('/shop/123?q=a b')}`).searchParams.get('next');
    expect(safeNext(next)).toBe('/shop/123?q=a b');
  });
});
