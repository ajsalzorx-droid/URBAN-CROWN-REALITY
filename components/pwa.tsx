'use client';
import { useEffect } from 'react';

/** Registers the service worker. Off in development, where cached build files would hide changes. */
export function Pwa() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(error => console.error('Service worker failed', error));
  }, []);
  return null;
}
