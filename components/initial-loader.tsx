'use client';
import { useEffect, useState } from 'react';

/** Covers the first paint until the page is interactive. CSS removes it after 8s even if JavaScript fails. */
export function InitialLoader() {
  const [state, setState] = useState<'on' | 'done' | 'gone'>('on');
  useEffect(() => {
    const fade = setTimeout(() => setState('done'), 350);
    const remove = setTimeout(() => setState('gone'), 800);
    return () => { clearTimeout(fade); clearTimeout(remove); };
  }, []);
  return state === 'gone' ? null : <div className={`app-loader ${state}`} role="status" aria-label="Loading ROOMLY"><span>r</span></div>;
}
