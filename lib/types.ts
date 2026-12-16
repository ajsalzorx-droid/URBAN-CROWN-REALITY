export type Listing = {
  id: number; title: string; area: string; type: string; category: string;
  price: number; period: 'Monthly' | 'Weekly'; deposit: number;
  bills: boolean; metro: boolean; ready: boolean; verified: boolean; featured: boolean;
  available: number; facilities: string[]; rating: number | null;
  imageUrl: string | null; description: string;
};
export type ListingPage = { items: Listing[]; total: number; failed?: boolean };
export type Enquiry = {
  id: string; listingId: number | null; propertyTitle: string; area: string;
  kind: 'enquiry' | 'viewing' | 'whatsapp'; status: string; name: string; email: string;
  phone: string; message: string; createdAt: string;
};
export type TablePage<T> = { items: T[]; total: number; page: number; pages: number };
export type ActionResult = { ok: true } | { ok: false; error: string };
