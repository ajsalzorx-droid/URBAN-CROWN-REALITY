import { db } from './db.ts';

export type DataSource = 'listings' | 'enquiries';
export type Versions = Record<DataSource, number>;

const MAX_ENTRIES = 200;
// On globalThis, because Next.js can load this file more than once in one server.
const shared = globalThis as unknown as { queryCache?: Map<string, { source: DataSource; version: number; value: Promise<unknown> }> };
const cache = shared.queryCache ??= new Map();

export async function dataVersions(): Promise<Versions> {
  const rows = await db()<{ name: DataSource; version: number }[]>`SELECT name, version FROM data_versions`;
  return Object.fromEntries(rows.map(r => [r.name, r.version])) as Versions;
}

/** The answer from memory when nothing in the table changed since, otherwise from the database.
    The version is read each time (one tiny lookup), so an answer is never out of date, even with several servers. */
export async function cached<T>(source: DataSource, version: number, key: string, load: () => Promise<T>): Promise<T> {
  const id = `${source}:${key}`, hit = cache.get(id);
  if (hit?.version === version) {
    cache.delete(id); cache.set(id, hit); // most recently used goes last
    return hit.value as Promise<T>;
  }
  const entry = { source, version, value: load() }; // the promise is stored, so the same search at the same time runs once
  cache.set(id, entry);
  entry.value.catch(() => { if (cache.get(id) === entry) cache.delete(id); }); // never keep a failure
  for (const [old, e] of cache) if ((e.source === source && e.version < version) || cache.size > MAX_ENTRIES) cache.delete(old);
  return entry.value;
}
