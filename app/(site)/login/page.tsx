import type { Metadata } from 'next';
import { googleReady } from '@/lib/auth';
import { Login } from './login';

export const metadata: Metadata = { title: 'Log in', robots: { index: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string | string[] }> }) {
  return <Login failed={Boolean((await searchParams).error)} ready={googleReady()} />;
}
