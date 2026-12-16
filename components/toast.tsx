'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

export function useToast() {
  const [message, setMessage] = useState('');
  const [shown, setShown] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const toast = useCallback((text: string) => {
    setMessage(text); setShown(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setShown(false), 2600);
  }, []);
  return { toast, element: <div className={`toast ${shown ? 'show' : ''}`} id="toast" role="status" aria-live="polite">{message}</div> };
}
