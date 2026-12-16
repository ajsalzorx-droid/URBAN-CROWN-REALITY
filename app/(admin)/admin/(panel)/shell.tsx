'use client';
import { Suspense, use, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { useLive } from '@/components/live';

const Count = ({ value }: { value: Promise<number> }) => use(value);

export function Shell({ admin, newCount, children }: { admin: { name: string; email: string }; newCount: Promise<number>; children: ReactNode }) {
  const listings = usePathname()?.startsWith('/admin/listings') ?? false;
  const [open, setOpen] = useState(false);
  const live = useLive();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const close = () => setOpen(false);
  return <>
    <aside className={`sidebar ${open ? 'open' : ''}`}>
      <Link className="brand" href="/"><span className="brand-mark">r</span><span>roomly<span>.</span><small>ADMIN WORKSPACE</small></span></Link>
      <div className="side-label">WORKSPACE</div>
      <Link className="side-link" href="/"><span>⌂</span> Public website <b>↗</b></Link>
      <Link className={`side-link ${listings ? '' : 'selected'}`} href="/admin" onClick={close}><span>▤</span> Customer enquiries <i id="sideNewCount">{live ? live.newEnquiries : <Suspense fallback="…"><Count value={newCount} /></Suspense>}</i></Link>
      <Link className={`side-link ${listings ? 'selected' : ''}`} href="/admin/listings" onClick={close}><span>▦</span> Properties</Link>
      <div className="side-note"><span className="note-dot"></span> Signed in<br /><small>Enquiries are stored in the database</small></div>
      <div className="side-bottom"><div className="avatar">{admin.name.charAt(0).toUpperCase()}</div><div><b>{admin.name}</b><small title={admin.email}>{admin.email}</small></div><button className="sign-out" onClick={() => signOut({ callbackUrl: '/admin/login' })}>Sign out</button></div>
    </aside>
    <main className="main">
      <header className="admin-top">
        <button className="mobile-menu" id="mobileMenu" aria-label="Open navigation" onClick={() => setOpen(o => !o)}>☰</button>
        <div className="breadcrumb"><Link href="/">ROOMLY</Link><span>/</span><b>{listings ? 'Properties' : 'Enquiries'}</b></div>
        <Link className="back-site" href="/">← Back to website</Link>
      </header>
      <div className="page-wrap">{children}</div>
    </main>
  </>;
}
