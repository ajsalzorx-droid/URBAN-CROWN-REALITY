import type { Metadata } from 'next';
import { currentUser, googleReady } from '@/lib/auth';
import { myEnquiries } from '@/lib/enquiries';
import { afterLogin } from '@/lib/validation';
import { Login } from './login';

export const metadata: Metadata = { title: 'Log in', robots: { index: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string | string[]; next?: string | string[] }> }) {
  const { error, next } = await searchParams, user = await currentUser();
  const enquiries = user && await myEnquiries(user.email).catch(e => { console.error('Enquiries failed', e); return null; });
  return <Login failed={Boolean(error)} ready={googleReady()} next={afterLogin.parse(next)} enquiries={enquiries} />;
}
