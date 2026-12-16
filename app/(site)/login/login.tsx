'use client';
import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLogout } from '@/components/flash';
import { GoogleButton } from '@/components/google-button';
import { MY_ENQUIRIES_MAX } from '@/lib/constants';
import { formatDate, listingHref } from '@/lib/format';
import { searchHref } from '@/lib/search';
import type { MyEnquiry } from '@/lib/types';
import { Frame, useSite } from '../frame';
import { useUser } from '../user';

const kinds: Record<MyEnquiry['kind'], string> = { enquiry: 'Enquiry', viewing: 'Viewing request', whatsapp: 'WhatsApp enquiry' };
const meaning: Record<string, string> = {
  New: 'We received it and will reply soon.', Contacted: 'The ROOMLY team has contacted you.', 'Viewing arranged': 'Your viewing is arranged.',
  Closed: 'This enquiry is finished.', Cancelled: 'This enquiry was cancelled.',
};

/** The customer's own enquiries. The status is the one that the admin set. */
function MyEnquiries({ items }: { items: MyEnquiry[] | null }) {
  const router = useRouter();
  useEffect(() => { // coming back to the page shows the latest status
    const onShow = () => { if (document.visibilityState === 'visible') router.refresh(); };
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, [router]);
  return <section className="my-enquiries" aria-labelledby="myEnquiries">
    <h2 id="myEnquiries">Your enquiries</h2>
    {!items ? <p role="alert">We could not load your enquiries. Please open this page again.</p>
      : !items.length ? <p>You have not sent an enquiry yet. <Link href="/spaces">Explore spaces</Link></p>
      : <ul>{items.map(x => <li key={x.id}>
        <div><b>{x.listingId ? <Link href={listingHref({ id: x.listingId, title: x.propertyTitle })}>{x.propertyTitle}</Link> : x.propertyTitle}</b>
          <small>{kinds[x.kind]} · {formatDate(x.createdAt)}</small><small>{meaning[x.status]}</small></div>
        <span className={`my-status ${x.status.toLowerCase().replace(' ', '-')}`}>{x.status}</span>
      </li>)}</ul>}
    {items?.length === MY_ENQUIRIES_MAX && <p>Your latest {MY_ENQUIRIES_MAX} enquiries are shown.</p>}
  </section>;
}

export function Login({ failed, ready, next, enquiries }: { failed: boolean; ready: boolean; next: string; enquiries: MyEnquiry[] | null }) {
  const site = useSite(), router = useRouter(), user = useUser();
  const { busy, logout } = useLogout(site.toast, '/');
  return <Frame site={site} page="login" onSmart={found => router.push(searchHref('/spaces', found))}>
    <main className="user-login"><div className="user-login-card">
      <div className="eyebrow"><i></i> YOUR ROOMLY ACCOUNT</div>
      {user ? <>
        <span className="user-avatar">{user.name.charAt(0).toUpperCase()}</span>
        <h1>{user.name}</h1><p>Signed in as {user.email}</p>
        <Link className="primary-btn" href="/wishlist">View your wishlist</Link>
        <button className="secondary-btn" disabled={busy} onClick={logout}>{busy ? 'Signing out…' : 'Sign out'}</button>
      </> : <>
        <h1>Welcome to ROOMLY</h1><p>{next !== '/' && 'Log in to send your enquiry. '}Sign in or create your account with Google. No new password to remember.</p>
        {failed && <div className="login-error" role="alert">Google sign-in did not finish. Please try again.</div>}
        {!ready && <div className="login-error" role="alert">Google sign-in is not available yet. Please try again later.</div>}
        <GoogleButton disabled={!ready} next={next} />
        <small>We only receive your name, email address and profile picture link from Google.</small>
      </>}
    </div>{user && <MyEnquiries items={enquiries} />}</main>
  </Frame>;
}
