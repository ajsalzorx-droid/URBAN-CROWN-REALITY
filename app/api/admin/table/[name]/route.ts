import type { NextRequest } from 'next/server';
import { adminTables } from '@/lib/admin-tables';
import { currentAdmin } from '@/lib/auth';

const headers = { 'Cache-Control': 'no-store' }; // customer data is never kept by the browser

/** Search, filters and paging of an admin table, e.g. /api/admin/table/listings?q=studio&area=Deira&page=2 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ name: string }> }) {
  if (!(await currentAdmin())) return Response.json({ error: 'Sign in as an admin first' }, { status: 401, headers });
  const { name } = await params;
  if (!Object.hasOwn(adminTables, name)) return Response.json({ error: 'Not found' }, { status: 404, headers });
  if (req.signal.aborted) return new Response(null, { status: 499 }); // a newer search replaced this one: skip the database
  try {
    return Response.json(await adminTables[name as keyof typeof adminTables](Object.fromEntries(req.nextUrl.searchParams)), { headers });
  } catch (error) {
    console.error('Admin table failed', error);
    return Response.json({ error: 'Something went wrong' }, { status: 500, headers });
  }
}
