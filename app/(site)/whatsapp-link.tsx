'use client';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { noteWhatsapp } from '@/app/actions';
import { loginHref, whatsappUrl } from '@/lib/format';
import type { Listing } from '@/lib/types';
import { useUser } from './user';

const noted = new Set<number>(); // once per listing until the page is reloaded

/** Opens WhatsApp about a listing and tells the admin dashboard. WhatsApp opens even if that fails. Without a login it opens the login page. */
export function WhatsappLink({ p, children, ...props }: { p: Listing; className: string; 'aria-label'?: string; children: ReactNode }) {
  const user = useUser();
  if (!user) return <Link {...props} href={loginHref(p)} prefetch={false} rel="nofollow" onClick={e => e.stopPropagation()}>{children}</Link>;
  return <a {...props} href={whatsappUrl(p)} target="_blank" rel="noopener noreferrer" onClick={e => {
    e.stopPropagation();
    if (noted.has(p.id)) return;
    noted.add(p.id);
    noteWhatsapp(p.id).catch(() => noted.delete(p.id));
  }}>{children}</a>;
}
