import type { Metadata } from 'next';
import { requireAdminPage } from '@/lib/auth';
import { adminTables } from '@/lib/admin-tables';
import { Enquiries } from './enquiries';

export const metadata: Metadata = { title: 'Enquiries · ROOMLY Admin' };

export default async function EnquiriesPage({ searchParams }: { searchParams: Promise<Record<string, unknown>> }) {
  await requireAdminPage();
  return <Enquiries initial={await adminTables.enquiries(await searchParams)} />;
}
