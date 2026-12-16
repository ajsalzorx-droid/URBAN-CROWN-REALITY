'use client';
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

let lenis: Lenis | null = null;

/** Lenis smooth scrolling for wheel and trackpad. Touch keeps the phone's own scrolling.
    Panels that scroll by themselves need the data-lenis-prevent attribute. */
export function SmoothScroll() {
  const pathname = usePathname();
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const instance = lenis = new Lenis({ autoRaf: true, lerp: 0.1, anchors: true });
    return () => { instance.destroy(); lenis = null; };
  }, []);
  // Drop leftover momentum so a new page starts still.
  useEffect(() => { lenis?.stop(); lenis?.start(); }, [pathname]);
  return null;
}

export function scrollToTarget(selector: string) {
  if (lenis) lenis.scrollTo(selector); else document.querySelector(selector)?.scrollIntoView();
}
