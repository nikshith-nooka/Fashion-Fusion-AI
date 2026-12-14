import { useEffect, useState } from 'react';
import { liveQuery } from 'dexie';

/** Runs a Dexie query and re-runs it whenever the tables it read change, on any screen. Undefined until the first answer. */
export function useLive<T>(query: () => Promise<T>, deps: unknown[]): T | undefined {
  const [value, setValue] = useState<T>();
  useEffect(() => {
    const sub = liveQuery(query).subscribe({ next: setValue, error: e => console.error(e) });
    return () => sub.unsubscribe();
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return value;
}
