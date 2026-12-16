'use client';
// Logging in and out opens a new page, so the message is left in this tab and shown there.
import { useEffect, useState } from 'react';
import { signOut } from 'next-auth/react';
import type { Toast } from './toast';

const KEY = 'roomly-note';
export function leaveNote(note: 'login' | 'logout') { try { sessionStorage.setItem(KEY, note); } catch { /* storage blocked: no message */ } }

/** Shows the message once, after the loading screen. name: the person who is logged in now, if any. */
export function useFlash(toast: Toast, name?: string) {
  useEffect(() => {
    const wait = setTimeout(() => {
      let note: string | null = null;
      try { note = sessionStorage.getItem(KEY); sessionStorage.removeItem(KEY); } catch { /* storage blocked */ }
      if (note === 'login' && name) toast(`Logged in. Welcome, ${name}!`);
      if (note === 'logout' && !name) toast('You are logged out');
    }, 700);
    return () => clearTimeout(wait);
  }, [toast, name]);
}

export function useLogout(toast: Toast, next: string, leave: () => Promise<unknown> = () => signOut({ redirect: false })) {
  const [busy, setBusy] = useState(false);
  async function logout() {
    setBusy(true);
    try {
      await leave();
      leaveNote('logout');
      window.location.assign(next);
    } catch { toast('You are still logged in. Check your connection and try again.', 'error'); setBusy(false); }
  }
  return { busy, logout };
}
