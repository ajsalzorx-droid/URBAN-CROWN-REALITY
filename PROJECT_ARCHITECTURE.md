# ROOMLY project architecture

## Current local demo

This starter is a dependency-free static frontend served by `server.mjs` using Node's built-in HTTP module. `index.html` holds the public site, and `/admin` serves `admin.html`. `app.js` generates illustrative property records and implements client-side discovery. Customer enquiry and viewing forms save to browser local storage; `admin.js` reads that same local data for a searchable/status-managed inbox. There is no API, account, shared storage service, or payment service connected. The admin screen is not authenticated or suitable for sensitive real customer data. Sample properties are not market data.

## Target production architecture

- Next.js App Router + strict TypeScript; server components for public pages, route handlers for mutations, and narrowly scoped client components for filters and forms.
- PostgreSQL with Prisma; indexes for public listing status, area, price, availability, and join paths. Transactional inventory reservation and webhook idempotency records are server-side invariants.
- Auth.js sessions with server-side role and ownership checks on every protected operation. Admin review is separate from listing-owner permissions.
- Zod validation at API boundaries. Payment gateway adapter with server-calculated amounts; do not store payment card data.
- Private object storage for sensitive compliance files; separate public media transformations from authorization documents.
- A managed realtime provider (or documented polling fallback) for conversation updates. Redis, web push, maps, email, and hosted payments remain optional adapters until credentials and operational controls are supplied.
- A public search query must restrict itself to published, approved records. Unverified or expired listings must not receive a verification claim. Demo seed data needs persistent “sample” marking and must not be mistaken for genuine housing inventory.

## Trust boundaries

Browser input is untrusted. The browser never decides role, ownership, approved occupancy, payment amount, listing approval, or reservation availability. Validate permission and current state in the server transaction. Keep identity/compliance documents private and audit reviewer access. Store timestamps in UTC; render in `Asia/Dubai`. Store currency as integer fils or fixed-precision decimal, never JS floating-point totals.

## Local run

Run `node .\server.mjs` and open port 3000. This static preview is not the production architecture above and cannot be deployed as the requested full-stack Vercel product.
