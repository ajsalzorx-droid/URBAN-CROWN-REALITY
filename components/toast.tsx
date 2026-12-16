'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

export type Toast = (text: string, kind?: 'done' | 'error') => void;

export function useToast() {
  const [message, setMessage] = useState<{ text: string; kind: 'done' | 'error' }>({ text: '', kind: 'done' });
  const [shown, setShown] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const toast = useCallback<Toast>((text, kind = 'done') => {
    setMessage({ text, kind }); setShown(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setShown(false), kind === 'error' ? 5000 : 3200); // a problem takes longer to read
  }, []);
  return { toast, element: <div className={`toast ${message.kind} ${shown ? 'show' : ''}`} role="status" aria-live="polite">{message.text && <><i aria-hidden="true">{message.kind === 'error' ? '!' : '✓'}</i><span>{message.text}</span></>}</div> };
}
