import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { InitialLoader } from '@/components/initial-loader';
import { Pwa } from '@/components/pwa';
import { SmoothScroll } from '@/components/smooth-scroll';
import './admin.css';
import './admin-extra.css';
import '../shared.css';
import '../effects.css';

export const metadata: Metadata = { title: 'ROOMLY Admin', robots: { index: false, follow: false }, icons: { icon: '/icons/icon-192.png', apple: '/icons/apple-touch-icon.png' }, appleWebApp: { capable: true, title: 'ROOMLY', statusBarStyle: 'default' } };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#142d27' };

export default function AdminLayout({ children }: { children: ReactNode }) {
  // suppressHydrationWarning: browser extensions add attributes to these two tags. It does not hide mismatches inside them.
  return <html lang="en" suppressHydrationWarning><body suppressHydrationWarning><InitialLoader /><Pwa /><SmoothScroll />{children}</body></html>;
}
