export type Listing = {
  id: number; title: string; area: string; type: string; category: string;
  price: number; period: 'Monthly' | 'Weekly'; deposit: number;
  bills: boolean; metro: boolean; ready: boolean; verified: boolean; featured: boolean;
  available: number; status: 'Available' | 'Booked' | 'Not available'; facilities: string[]; rating: number | null;
  imageUrl: string | null; description: string;
};
export type ListingPage = { items: Listing[]; total: number; failed?: boolean };
export type Enquiry = {
  id: string; listingId: number | null; propertyTitle: string; area: string;
  kind: 'enquiry' | 'viewing' | 'whatsapp'; status: string; name: string; email: string; accountEmail: string | null;
  phone: string; message: string; createdAt: string;
};
/** What a customer sees of their own enquiry. */
export type MyEnquiry = Pick<Enquiry, 'id' | 'listingId' | 'propertyTitle' | 'kind' | 'status' | 'createdAt'>;
export type TablePage<T> = { items: T[]; total: number; page: number; pages: number };
export type ActionResult = { ok: true } | { ok: false; error: string };
