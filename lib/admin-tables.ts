import { adminEnquiries, enquiryStats } from './enquiries.ts';
import { adminListings, listingStats } from './listings.ts';
import { cached, dataVersions } from './query-cache.ts';
import { enquiryFilterSchema, listingFilterSchema } from './validation.ts';

// The two admin tables. The page (first view) and /api/admin/table (search, filters, paging) both use these.
async function listings(params: Record<string, unknown>) {
  const filter = listingFilterSchema.parse(params), { listings: version } = await dataVersions();
  const [table, stats] = await Promise.all([
    cached('listings', version, JSON.stringify([filter.q.toLowerCase(), filter.area, filter.page]), () => adminListings(filter)),
    cached('listings', version, 'stats', listingStats),
  ]);
  return { filter, table, stats, version };
}

async function enquiries(params: Record<string, unknown>) {
  const filter = enquiryFilterSchema.parse(params), { enquiries: version } = await dataVersions();
  const [table, stats] = await Promise.all([
    cached('enquiries', version, JSON.stringify([filter.q.toLowerCase(), filter.status, filter.kind, filter.page]), () => adminEnquiries(filter)),
    cached('enquiries', version, 'stats', enquiryStats),
  ]);
  return { filter, table, stats, version };
}

export const adminTables = { listings, enquiries };
export type ListingsData = Awaited<ReturnType<typeof listings>>;
export type EnquiriesData = Awaited<ReturnType<typeof enquiries>>;
