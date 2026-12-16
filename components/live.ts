'use client';
import { useSyncExternalStore } from 'react';
import type { Live } from '@/lib/data-events';

// One event stream per browser tab, shared by everything on the page. Closed while the tab is hidden.
let live: Live | null = null, source: EventSource | null = null, retry: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function connect() {
  clearTimeout(retry);
  if (source || document.hidden || !listeners.size) return;
  source = new EventSource('/api/admin/events');
  source.onmessage = e => { live = JSON.parse(e.data) as Live; listeners.forEach(tell => tell()); };
  source.onerror = () => {
    if (source?.readyState !== EventSource.CLOSED) return; // the browser reconnects by itself
    disconnect();
    retry = setTimeout(connect, 30_000);
  };
}
function disconnect() { clearTimeout(retry); source?.close(); source = null; }
const onVisibility = () => (document.hidden ? disconnect() : connect());

function subscribe(tell: () => void) {
  listeners.add(tell);
  if (listeners.size === 1) { document.addEventListener('visibilitychange', onVisibility); connect(); }
  return () => {
    listeners.delete(tell);
    if (!listeners.size) { document.removeEventListener('visibilitychange', onVisibility); disconnect(); }
  };
}

/** The latest change event from the database, or null before the first one. */
export const useLive = () => useSyncExternalStore(subscribe, () => live, () => null);
