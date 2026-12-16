'use client';
// The wishlist: in the database for signed-in people, in this browser for everyone else.
import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { mergeWishlist, saveSpace } from '@/app/actions';
import { WISHLIST_MAX } from '@/lib/constants';
import { useUser } from './user';

const STORE = 'roomly-saved';
function readBrowser(): number[] {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(STORE) ?? '[]');
    return Array.isArray(ids) ? ids.filter(id => Number.isSafeInteger(id) && id > 0).slice(-WISHLIST_MAX) : [];
  } catch { return []; } // damaged or blocked storage: start with nothing saved
}
function writeBrowser(ids: number[]) {
  try { if (ids.length) localStorage.setItem(STORE, JSON.stringify(ids)); else localStorage.removeItem(STORE); } catch { /* storage blocked */ }
}

type Saved = {
  saved: number[];
  ready: boolean; // the list has been read
  broken: boolean; // the account's list could not be read
  reload: () => void;
  toggle: (id: number) => Promise<string | null>; // an error message, or null
  forget: (ids: number[]) => void; // spaces that are no longer listed
};
const SavedContext = createContext<Saved | null>(null);
export const useSaved = () => use(SavedContext)!;

/** initial is the account's list read by the server; null when signed out or when the database did not answer. */
export function SavedProvider({ initial, children }: { initial: number[] | null; children: ReactNode }) {
  const email = useUser()?.email;
  const [saved, setSaved] = useState(initial ?? []);
  const [state, setState] = useState<'loading' | 'ready' | 'broken'>(initial ? 'ready' : 'loading');

  async function load() {
    const before = readBrowser();
    const result = await mergeWishlist(before).catch(() => null);
    if (!result?.ok) return setState(s => (s === 'ready' ? s : 'broken')); // kept in the browser and tried again next time
    writeBrowser([]); // now in the account, so the next person on this computer does not see it
    setSaved(result.ids); setState('ready');
  }
  useEffect(() => {
    if (email) { if (!initial || readBrowser().length) load(); return; }
    setSaved(readBrowser()); setState('ready');
    const onStorage = (e: StorageEvent) => { if (e.key === STORE) setSaved(readBrowser()); }; // changed in another tab
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [email]);

  const put = (id: number, on: boolean) => setSaved(list => (on ? [...list.filter(x => x !== id), id] : list.filter(x => x !== id)));
  async function toggle(id: number) {
    const on = !saved.includes(id);
    if (!email) {
      const next = on ? [...saved, id].slice(-WISHLIST_MAX) : saved.filter(x => x !== id);
      setSaved(next); writeBrowser(next);
      return null;
    }
    put(id, on); // shown straight away, and undone if the database refuses
    const result = await saveSpace(id, on).catch(() => ({ ok: false as const, error: 'We could not update your wishlist. Check your connection.' }));
    if (result.ok) return null;
    put(id, !on);
    return result.error;
  }
  function forget(ids: number[]) {
    const next = saved.filter(id => !ids.includes(id));
    setSaved(next);
    if (!email) writeBrowser(next); // the database removes them itself
  }
  const reload = () => { setState('loading'); load(); };
  return <SavedContext value={{ saved, ready: state === 'ready', broken: state === 'broken', reload, toggle, forget }}>{children}</SavedContext>;
}
