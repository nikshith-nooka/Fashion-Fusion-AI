import { describe, expect, it } from 'vitest';
import { safeNext } from '../services/next';

describe('safeNext', () => {
  it('keeps paths on this site, with their query', () => {
    expect(safeNext('/wardrobe')).toBe('/wardrobe');
    expect(safeNext('/discover?c=smart-casual')).toBe('/discover?c=smart-casual');
  });
  it('refuses anything that would leave the site', () => {
    for (const bad of ['//evil.example', '/\\evil.example', 'https://evil.example', 'evil.example', 'javascript:alert(1)', '', null, undefined])
      expect(safeNext(bad)).toBeNull();
  });
});
