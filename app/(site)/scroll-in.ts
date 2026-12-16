import 'aos/dist/aos.css';

export type Effect = 'fade-up' | 'fade-left' | 'fade-right' | 'zoom-in';
const DURATION = 700;
const seen = new WeakSet<Element>();
let waiting: (() => void)[] | null = []; // null once AOS is running
let started = false;
let refresh = () => {};
let refreshQueued = false;

/** Safety net: an element on screen that AOS has not started within half a second is shown anyway. */
let onScreen: IntersectionObserver | undefined;
function watch(node: Element) {
  onScreen ??= new IntersectionObserver(entries => entries.forEach(entry => {
    if (!entry.isIntersecting) return;
    onScreen?.unobserve(entry.target);
    setTimeout(() => { if ((entry.target as HTMLElement).dataset.aos) entry.target.classList.add('aos-animate'); }, 500);
  }), { rootMargin: '0px 0px -60px 0px' });
  onScreen.observe(node);
}

/** Loaded in the browser only. Nothing is hidden until AOS is ready, so a failed download never hides content. */
async function start() {
  const { default: AOS } = await import('aos');
  waiting?.forEach(mark => mark());
  waiting = null;
  AOS.init({ once: true, duration: DURATION, offset: 60, easing: 'ease-out-cubic' });
  // AOS only notices inserted elements, not ones the server already sent that are marked later, so ask it to look again.
  refresh = () => {
    if (refreshQueued) return;
    refreshQueued = true;
    queueMicrotask(() => { refreshQueued = false; AOS.refreshHard(); });
  };
  // AOS remembers where elements are, so measure again whenever listings change the page height.
  new ResizeObserver(() => AOS.refresh()).observe(document.body);
}

/** Animates an element with AOS the first time it is scrolled into view. The delay is in steps of 50 ms. */
export function scrollIn(node: HTMLElement | null, effect: Effect, delay = 0) {
  if (!node || seen.has(node) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  seen.add(node);
  const mark = () => {
    node.dataset.aos = effect;
    if (delay) node.dataset.aosDelay = String(delay);
    // Afterwards remove AOS from the element, because its transitions would slow down the hover effects.
    const shown = new MutationObserver(() => {
      if (!node.classList.contains('aos-animate')) return;
      shown.disconnect();
      setTimeout(() => {
        delete node.dataset.aos; delete node.dataset.aosDelay;
        node.classList.remove('aos-init', 'aos-animate');
      }, DURATION + delay + 100);
    });
    shown.observe(node, { attributeFilter: ['class'] });
    watch(node);
  };
  if (waiting) waiting.push(mark); else { mark(); refresh(); }
  if (!started) { started = true; start().catch(error => console.error('Scroll animations could not load', error)); }
}
