'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useFlash } from '@/components/flash';
import { useToast } from '@/components/toast';
import type { parseSmartSearch } from '@/lib/format';
import type { Listing } from '@/lib/types';
import { useSaved } from './saved';
import { useScrollIn } from './scroll-in';
import { useUser } from './user';
import { ModalContent, type ModalState } from './modals';

/** Saved spaces, comparison, pop-ups and messages shared by the public pages. */
/** A click outside or Escape closes a popup, but not the enquiry form: what was typed would be lost. */
const dismiss = (modal: ModalState | null) => (modal?.kind === 'enquiry' ? modal : null);

export function useSite() {
  const { saved, ready, broken, reload, toggle, forget } = useSaved();
  const [compared, setCompared] = useState<Listing[]>([]);
  const [modal, setModal] = useState<ModalState | null>(null);
  const { toast, element: toastElement } = useToast();
  useFlash(toast, useUser()?.name);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setModal(dismiss); };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); };
  }, []);
  useEffect(() => {
    document.body.style.overflow = modal ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [modal]);

  async function toggleSave(id: number) {
    const error = await toggle(id);
    if (error) toast(error, 'error'); else toast(saved.includes(id) ? 'Removed from your saved spaces' : 'Saved to your spaces');
  }
  function toggleCompare(p: Listing) {
    const has = compared.some(x => x.id === p.id);
    if (!has && compared.length >= 4) return toast('Compare up to 4 spaces at a time', 'error');
    const next = has ? compared.filter(x => x.id !== p.id) : [...compared, p];
    setCompared(next);
    toast(has ? 'Removed from comparison' : 'Added to comparison');
    if (next.length >= 2) setTimeout(() => { if (confirm('Compare your selected spaces now?')) setModal({ kind: 'compare', items: next }); }, 80);
  }
  function clearCompare() { setCompared([]); setModal(null); toast('Comparison cleared'); }
  const listProperty = () => setModal({ kind: 'share' });
  return { saved, ready, broken, reload, forget, compared, modal, setModal, toast, toastElement, toggleSave, toggleCompare, clearCompare, listProperty };
}
export type Site = ReturnType<typeof useSite>;

type FrameProps = { site: Site; page?: Page; onSmart: (found: ReturnType<typeof parseSmartSearch>) => void; children: ReactNode };

type Page = 'home' | 'spaces' | 'wishlist' | 'login';
const sections = [['categories', 'Accommodation'], ['explore', 'Explore'], ['locations', 'Locations'], ['how', 'How it works']] as const;

/** Desktop menu with one underline that slides to the section being viewed. */
function MainNav({ page }: { page: Page }) {
  const home = page === 'home';
  const [section, setActive] = useState('categories');
  const active = home ? section : page === 'spaces' ? 'explore' : '';
  const [line, setLine] = useState<{ x: number; width: number } | null>(null);
  const nav = useRef<HTMLElement>(null), clicked = useRef('');

  useEffect(() => {
    if (!home) return;
    // The section just below the top bar is the active one. After a click, sections passed on the way are skipped.
    const spy = new IntersectionObserver(entries => entries.forEach(e => {
      const id = e.target.id || 'categories';
      if (!e.isIntersecting || (clicked.current && clicked.current !== id)) return;
      clicked.current = ''; setActive(id);
    }), { rootMargin: '-20% 0px -79% 0px' });
    document.querySelectorAll('.hero,#categories,#explore,#locations,#how').forEach(node => spy.observe(node));
    const release = () => { clicked.current = ''; }; // the visitor took over the scrolling
    const inputs = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;
    inputs.forEach(type => window.addEventListener(type, release, { passive: true }));
    return () => { spy.disconnect(); inputs.forEach(type => window.removeEventListener(type, release)); };
  }, [home]);
  useEffect(() => {
    if (!active || !nav.current) return;
    const measure = () => { const link = nav.current?.querySelector<HTMLElement>('a.active'); if (link?.offsetWidth) setLine({ x: link.offsetLeft, width: link.offsetWidth }); };
    const resize = new ResizeObserver(measure); // also runs once now, and again when the font loads
    resize.observe(nav.current);
    return () => resize.disconnect();
  }, [active]);

  return <nav className="desktop-nav" aria-label="Main" ref={nav}>
    {sections.map(([id, label]) => (home
      ? <a key={id} href={`#${id}`} className={active === id ? 'active' : undefined} onClick={() => { clicked.current = id; setActive(id); }}>{label}</a>
      : <Link key={id} href={`/#${id}`} className={active === id ? 'active' : undefined}>{label}</Link>))}
    {active && line && <i className="nav-line" style={{ width: line.width, translate: `${line.x}px` }} />}
  </nav>;
}

/** Top bar, footer, mobile bar and pop-up around every public page. */
export function Frame({ site, page = 'home', onSmart, children }: FrameProps) {
  const { saved, modal, setModal, toast } = site, user = useUser();
  useScrollIn();
  const firstName = user?.name.trim().split(/\s+/)[0];
  const home = page === 'home';
  // On the home page these scroll; from any other page they open the home page at that section.
  const section = (id: string, content: ReactNode, className?: string) => (home ? <a className={className} href={`#${id}`}>{content}</a> : <Link className={className} href={id === 'home' ? '/' : `/#${id}`}>{content}</Link>);
  const brand = <><span className="brand-icon">r</span><span>roomly<span className="brand-dot">.</span><small>Your space. Your budget.</small></span></>;
  const preview = (label: string) => <a href="#" onClick={e => { e.preventDefault(); toast('This demo page is a preview; account and policy routes are not connected.'); }}>{label}</a>;

  return <>
    <div className="demo-ribbon">DEMO EXPERIENCE <span>·</span> Sample listings for illustration only; not real availability</div>
    <header className="topbar">{section('home', brand, 'brand')}
      <MainNav page={page} />
      <div className="nav-actions">
        <Link href="/wishlist" className="icon-btn saved-nav" aria-label={`Wishlist, ${saved.length} saved`} aria-current={page === 'wishlist' ? 'page' : undefined} title="Wishlist">{page === 'wishlist' ? '♥' : '♡'}<span className="saved-count">{saved.length}</span></Link>
        <button className="host-link" id="hostBtn" onClick={site.listProperty}>List your property <span>↗</span></button>
        {user ? <Link className="login-btn account-btn" id="loginBtn" href="/login" title={`Signed in as ${user.email}`} aria-label={`My account, signed in as ${user.name}`}><i aria-hidden="true">{user.name.charAt(0).toUpperCase()}</i><span>{firstName}</span></Link>
          : <Link className="login-btn" id="loginBtn" href="/login">Log in</Link>}
        <button className="menu-toggle" onClick={() => setModal({ kind: 'menu' })} aria-label="Open menu">☰</button>
      </div>
    </header>
    {children}
    <footer className="footer">{section('home', brand, 'brand footer-brand')}
      <p>Helping Dubai feel a little more like home.</p>
      <nav className="footer-links" aria-label="Footer">{section('explore', 'Explore')}{section('how', 'How it works')}{section('locations', 'Locations')}<Link href="/wishlist">Wishlist</Link>{preview('Privacy')}{preview('Contact')}</nav>
      <small>© 2026 ROOMLY · Sample experience for demonstration only.</small>
    </footer>
    <nav className="mobile-nav" aria-label="Quick links">{section('home', <><span>⌂</span>Home</>, home ? 'mobile-active' : undefined)}<Link href="/spaces" className={page === 'spaces' ? 'mobile-active' : undefined}><span>⌕</span>Explore</Link>
      <Link href="/wishlist" className={`saved-nav ${page === 'wishlist' ? 'mobile-active' : ''}`}><span>♡</span>Saved <i className="saved-count">{saved.length}</i></Link>
      <Link id="mobileProfile" href="/login" className={page === 'login' ? 'mobile-active' : undefined}><span>◉</span><b className="profile-name">{firstName ?? 'Profile'}</b></Link>
    </nav>
    <a className="whatsapp-float" href="https://wa.me/971543962660?text=Hi%20ROOMLY%2C%20I%E2%80%99m%20looking%20for%20accommodation%20in%20Dubai." target="_blank" rel="noopener noreferrer" aria-label="Chat with ROOMLY on WhatsApp at +971 54 396 2660" title="Chat with us on WhatsApp"><img src="/assets/whatsapp.webp" alt="" width="60" height="60" /></a>
    {site.toastElement}
    <div className={`modal-backdrop ${modal ? 'open' : ''}`} id="modalBackdrop" data-lenis-prevent onClick={e => { if (e.target === e.currentTarget) setModal(dismiss); }}>
      <section className="modal" id="modal" role="dialog" aria-modal="true" aria-labelledby="modalTitle">
        <button className="modal-close" id="modalClose" aria-label="Close" onClick={() => setModal(null)}>×</button>
        <div id="modalContent">{modal && <ModalContent modal={modal} home={home} saved={saved} toast={toast} open={setModal} onSave={site.toggleSave} onClearCompare={site.clearCompare} onSmart={onSmart} />}</div>
      </section>
    </div>
  </>;
}
