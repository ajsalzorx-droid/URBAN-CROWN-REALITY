import { useEffect } from 'react';
import 'aos/dist/aos.css';

type Effect = 'fade-up' | 'fade-left' | 'fade-right' | 'zoom-in';
const DURATION = 700;
const items = new WeakMap<Element, { effect: Effect; delay: number; done?: ReturnType<typeof setTimeout> }>();

/** AOS styles on an element make it hidden; the class aos-animate then moves it in. */
function hide(node: HTMLElement) {
  const item = items.get(node)!;
  clearTimeout(item.done);
  node.classList.remove('aos-animate');
  node.style.transition = 'none'; // hide at once
  Object.assign(node.dataset, { aos: item.effect, aosDuration: DURATION, aosEasing: 'ease-out-cubic', aosDelay: item.delay });
  // Observing again reports the position anew, so an element that is already back on screen is not left hidden.
  const enter = observers![item.effect === 'fade-up' ? 'enterUp' : 'enter'];
  enter.unobserve(node); enter.observe(node);
}
function show(node: HTMLElement) {
  const item = items.get(node)!;
  if (!node.dataset.aos || node.classList.contains('aos-animate')) return;
  node.style.transition = '';
  node.classList.add('aos-animate');
  // Afterwards remove AOS from the element, because its transitions would slow down the hover effects.
  item.done = setTimeout(() => {
    for (const key of ['aos', 'aosDuration', 'aosEasing', 'aosDelay']) delete node.dataset[key];
    node.classList.remove('aos-animate');
  }, DURATION + item.delay + 100);
}

// AOS's own script plays an effect once, or leaves its slow transitions on the elements. These observers only use its styles.
// An element moves in when 60px of it are on screen, and hides again when it is completely off screen.
// fade-up keeps a hidden element 100px lower, so its limits are 100px lower too. Otherwise it could come back by itself.
const observe = (rootMargin: string, inside: boolean, act: (node: HTMLElement) => void) =>
  new IntersectionObserver(entries => entries.forEach(e => { if (e.isIntersecting === inside) act(e.target as HTMLElement); }), { rootMargin });
let observers: { leave: IntersectionObserver; enter: IntersectionObserver; enterUp: IntersectionObserver } | undefined;

/** Animates an element each time it is scrolled into view, going down or up. The delay is in steps of 50 ms.
    With wait, it is left alone until it has been off screen once, so the top of a page shows without delay. */
function scrollIn(node: HTMLElement, effect: Effect, delay = 0, wait = false) {
  if (items.has(node) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  observers ??= { leave: observe('0px', false, hide), enter: observe('-60px 0px', true, show), enterUp: observe('-160px 0px 40px', true, show) };
  items.set(node, { effect, delay });
  if (!wait) hide(node);
  observers.leave.observe(node);
}

/** For the ref of a listing card. */
export const scrollInCard = (node: HTMLElement | null, index: number) => { if (node) scrollIn(node, 'fade-up', (index % 4) * 100); };

// What moves in while scrolling: selector, effect, delay between neighbours in ms, wait.
const motion: [string, Effect, number, boolean?][] = [
  ['.section-head', 'fade-up', 0], ['.category-card', 'zoom-in', 100],
  ['.location-intro', 'fade-right', 0], ['.location-card', 'fade-left', 150],
  ['.promise-heading', 'fade-right', 0], ['.promise-items article', 'fade-up', 100],
  ['.cta-content', 'fade-left', 0], ['.newsletter-section>*', 'fade-up', 100],
  ['.property-page figure', 'fade-right', 0, true], ['.property-page aside', 'fade-left', 0, true], ['.property-page section', 'fade-up', 0],
  ['.my-enquiries', 'fade-up', 0],
];
export function useScrollIn() {
  useEffect(() => {
    for (const [selector, effect, step, wait] of motion) document.querySelectorAll<HTMLElement>(selector).forEach((node, i) => scrollIn(node, effect, i * step, wait));
  }, []);
}
