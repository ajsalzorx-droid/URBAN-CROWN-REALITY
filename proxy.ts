// Next.js 16 calls middleware "proxy". This runs before every page and admin API request.
import { getToken } from 'next-auth/jwt';
import { NextResponse, type NextRequest } from 'next/server';
import { isAdminToken } from './lib/admins';
import { ADMIN_COOKIE, sessionOpen } from './lib/sessions';
import { photoAddress } from './lib/storage';

const isDev = process.env.NODE_ENV === 'development';

/** Checks the signature and expiry of the login token, that its session was not logged out, and that the person is still an admin. */
async function verifyToken(req: NextRequest) {
  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET, cookieName: ADMIN_COOKIE });
  return await sessionOpen(token) && await isAdminToken(token);
}

function contentSecurityPolicy(nonce: string) {
  return [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`,
    `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com`,
    `font-src 'self' https://fonts.gstatic.com`,
    `img-src 'self' data: blob: ${photoAddress()}`,
    `worker-src 'self'`, `object-src 'none'`, `base-uri 'none'`, `form-action 'self'`, `frame-ancestors 'none'`,
  ].join('; ');
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isApi = pathname.startsWith('/api/admin');
  const isAdminPage = /^\/admin(\/|$)/.test(pathname) && pathname !== '/admin/login';
  if ((isApi || isAdminPage) && !(await verifyToken(req))) {
    if (isApi) return NextResponse.json({ error: 'Sign in as an admin first' }, { status: 401 });
    return NextResponse.redirect(new URL('/admin/login', process.env.NEXTAUTH_URL ?? req.url), 303);
  }
  const csp = contentSecurityPolicy(Buffer.from(crypto.randomUUID()).toString('base64'));
  const headers = new Headers(req.headers);
  headers.set('Content-Security-Policy', csp); // Next.js reads the nonce from here
  const res = NextResponse.next({ request: { headers } });
  res.headers.set('Content-Security-Policy', csp);
  return res;
}

export const config = { matcher: ['/((?!_next/static|_next/image|assets/|api/auth/).*)'] };
