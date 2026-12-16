'use client';
// next-auth/react only knows the customer login (/api/auth), so the admin login calls its own address.
async function call(action: string, values: Record<string, string> = {}): Promise<{ ok: boolean; error: string }> {
  const csrf = await fetch('/api/auth-admin/csrf', { cache: 'no-store' });
  if (!csrf.ok) throw new Error(`Status ${csrf.status}`);
  const { csrfToken } = await csrf.json() as { csrfToken: string };
  const res = await fetch(`/api/auth-admin/${action}`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ ...values, csrfToken, json: 'true' }) });
  const { url } = await res.json() as { url?: string };
  const error = url ? new URL(url, location.href).searchParams.get('error') ?? '' : '';
  return { ok: res.ok && !error, error };
}

export const adminSignIn = (values: { email: string; password: string; code?: string }) => call('callback/admin', values);
export async function adminSignOut() { if (!(await call('signout')).ok) throw new Error('Not logged out'); }
