'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { GoogleButton } from '@/components/google-button';
import { searchHref } from '@/lib/search';
import { Frame, useSite } from '../frame';
import { useUser } from '../user';

export function Login({ failed, ready }: { failed: boolean; ready: boolean }) {
  const site = useSite(), router = useRouter(), user = useUser();
  return <Frame site={site} page="login" onSmart={found => router.push(searchHref('/spaces', found))}>
    <main className="user-login"><div className="user-login-card">
      <div className="eyebrow"><i></i> YOUR ROOMLY ACCOUNT</div>
      {user ? <>
        <span className="user-avatar">{user.name.charAt(0).toUpperCase()}</span>
        <h1>{user.name}</h1><p>Signed in as {user.email}</p>
        <Link className="primary-btn" href="/wishlist">View your wishlist</Link>
        <button className="secondary-btn" onClick={() => signOut({ callbackUrl: '/' })}>Sign out</button>
      </> : <>
        <h1>Welcome to ROOMLY</h1><p>Sign in or create your account with Google. No new password to remember.</p>
        {failed && <div className="login-error" role="alert">Google sign-in did not finish. Please try again.</div>}
        {!ready && <div className="login-error" role="alert">Google sign-in is not available yet. Please try again later.</div>}
        <GoogleButton disabled={!ready} />
        <small>We only receive your name, email address and profile picture link from Google.</small>
      </>}
    </div></main>
  </Frame>;
}
