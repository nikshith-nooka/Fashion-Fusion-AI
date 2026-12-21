/** Where to go after setup: a path on this site, or null. `//evil.example` and `/\evil.example` are refused
 * because browsers treat them as another site. */
export const safeNext = (raw: string | null | undefined): string | null =>
  raw && /^\/(?![/\\])/.test(raw) ? raw : null;
