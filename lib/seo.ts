import type { Metadata } from 'next';
import { areas } from './constants.ts';

/** Public address of the site. Canonical links, the sitemap and share previews all use it. */
export const siteUrl = () => new URL(process.env.NEXTAUTH_URL || 'http://localhost:3040').origin;
export const absolute = (path: string) => new URL(path, siteUrl()).href;

export const findArea = (text: string) => areas.find(a => a.toLowerCase() === text.trim().toLowerCase());
export const areaHref = (area: string) => `/spaces?${new URLSearchParams({ location: area })}`;

/** Canonical address and share preview for a page that search engines may list. */
export function pageMeta(title: string, description: string, path: string, photo?: { url: string; alt: string }): Metadata {
  const images = [photo ?? { url: '/assets/share.png', width: 1200, height: 630, alt: 'ROOMLY: rooms, bed spaces and studios in Dubai' }];
  return {
    title: { absolute: `${title} | ROOMLY` }, description, alternates: { canonical: path },
    openGraph: { type: 'website', siteName: 'ROOMLY', locale: 'en_AE', title, description, url: path, images },
    twitter: { card: 'summary_large_image', title, description, images },
  };
}
