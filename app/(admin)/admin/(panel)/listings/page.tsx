import type { Metadata } from 'next';
import { requireAdminPage } from '@/lib/auth';
import { adminTables } from '@/lib/admin-tables';
import { Listings } from './listings';

export const metadata: Metadata = { title: 'Properties · ROOMLY Admin' };

export default async function ListingsPage({ searchParams }: { searchParams: Promise<Record<string, unknown>> }) {
  await requireAdminPage();
  return <Listings initial={await adminTables.listings(await searchParams)} />;
}
