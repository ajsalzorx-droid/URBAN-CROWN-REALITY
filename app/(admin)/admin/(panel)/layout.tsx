import type { ReactNode } from 'react';
import { requireAdminPage } from '@/lib/auth';
import { newEnquiryCount } from '@/lib/enquiries';
import { Shell } from './shell';

export default async function PanelLayout({ children }: { children: ReactNode }) {
  const admin = await requireAdminPage();
  return <Shell admin={admin} newCount={newEnquiryCount().catch(() => 0)}>{children}</Shell>;
}
