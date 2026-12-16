import postgres from 'postgres';
import { connectionOptions } from './db.ts';
import { newEnquiryCount } from './enquiries.ts';
import { dataVersions, type Versions } from './query-cache.ts';

/** What open admin pages are told. Numbers only, no customer data. */
export type Live = { versions: Versions; newEnquiries: number };
type Listener = (live: Live) => void;

const shared = globalThis as unknown as { dataEvents?: { listeners: Set<Listener>; sql?: postgres.Sql; timer?: ReturnType<typeof setTimeout> } };
const hub = shared.dataEvents ??= { listeners: new Set() };

export async function liveState(): Promise<Live> {
  const [versions, newEnquiries] = await Promise.all([dataVersions(), newEnquiryCount()]);
  return { versions, newEnquiries };
}

/** Tells every open page. Changes within 150 ms go out as one event. */
function announce() {
  hub.timer ??= setTimeout(() => {
    hub.timer = undefined;
    if (hub.listeners.size) liveState().then(live => hub.listeners.forEach(tell => tell(live)), error => console.error('Change event failed', error));
  }, 150);
}

/** Listens to the database while at least one admin page is open. One connection serves them all. */
export function onDataChange(listener: Listener) {
  hub.listeners.add(listener);
  if (!hub.sql) {
    // LISTEN needs a direct connection. A pooled address, such as Neon's "-pooler" one, does not deliver events.
    const address = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL!;
    const sql = hub.sql = postgres(address, { max: 1, ...connectionOptions(address, false) });
    // The last argument also runs after a lost connection is restored, so changes made meanwhile are picked up.
    sql.listen('data_changed', announce, announce).catch(error => {
      console.error('Database events are not available', error);
      if (hub.sql === sql) hub.sql = undefined;
      sql.end({ timeout: 1 }).catch(() => {});
    });
  }
  return () => {
    hub.listeners.delete(listener);
    if (hub.listeners.size || !hub.sql) return;
    const { sql } = hub;
    hub.sql = undefined;
    sql.end({ timeout: 1 }).catch(() => {});
  };
}
