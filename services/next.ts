/** Where to go after logging in: a path on this site, or null. `//evil.example` and `/\evil.example` are refused
 * because browsers treat them as another site. */
export const safeNext = (raw: string | null | undefined): string | null =>
  raw && /^\/(?![/\\])/.test(raw) ? raw : null;

/** `/login?next=…` for the page a logged-out visitor asked for. */
export const loginFor = (pathAndSearch: string) => `/login?next=${encodeURIComponent(pathAndSearch)}`;
