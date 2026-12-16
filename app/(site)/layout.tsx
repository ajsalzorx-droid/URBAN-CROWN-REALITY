import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { connection } from 'next/server';
import { InitialLoader } from '@/components/initial-loader';
import { Pwa } from '@/components/pwa';
import { SmoothScroll } from '@/components/smooth-scroll';
import { currentUser } from '@/lib/auth';
import { siteUrl } from '@/lib/seo';
import { wishlistIds } from '@/lib/wishlist';
import { SavedProvider } from './saved';
import { UserProvider } from './user';
import './styles.css';
import './ui-refresh.css';
import './motion.css';
import '../shared.css';
import '../effects.css';

export const generateMetadata = (): Metadata => ({
  metadataBase: new URL(siteUrl()), applicationName: 'ROOMLY',
  title: { default: 'ROOMLY — Your Space. Your Budget.', template: '%s | ROOMLY' },
  description: 'Find affordable sample rooms, bed spaces and studios across Dubai with ROOMLY.',
  icons: { icon: '/icons/icon-192.png', apple: '/icons/apple-touch-icon.png' }, appleWebApp: { capable: true, title: 'ROOMLY', statusBarStyle: 'default' },
});
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#142d27' };

export default async function SiteLayout({ children }: { children: ReactNode }) {
  await connection(); // rendered per request: the session and the security nonce differ each time
  const user = await currentUser().catch(error => { console.error('Session could not be read', error); return null; });
  const saved = user && await wishlistIds(user.email).catch(error => { console.error('Wishlist could not be read', error); return null; });
  // suppressHydrationWarning: browser extensions add attributes to these two tags. It does not hide mismatches inside them.
  return <html lang="en" suppressHydrationWarning><head><link rel="preconnect" href="https://res.cloudinary.com" /></head><body suppressHydrationWarning><InitialLoader /><Pwa /><SmoothScroll /><UserProvider user={user}><SavedProvider initial={saved}>{children}</SavedProvider></UserProvider></body></html>;
}
