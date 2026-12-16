# ROOMLY · Dubai accommodation marketplace

Next.js 16 (App Router, server actions), PostgreSQL, Google login for customers, password login for admins, Cloudinary for photos, Docker.

> The 60 starting listings are illustrative samples. There are no bookings or payments, and owners cannot add listings themselves.

## Run

1. Copy `.env.example` to `.env` and fill it in (see Setup).
2. Start everything: `docker compose up -d --build`
3. Open http://localhost:3040. The admin panel is at `/admin`; the public pages do not link to it.

Run the same command again after changing code. Stop with `docker compose down`; add `-v` only if you also want to delete the database.

To develop without rebuilding: `npm install`, `npm run db:up`, `npm run db:migrate`, `npm run dev`. This needs Windows to allow the Next.js compiler (`next-swc.win32-x64-msvc.node`); if an Application Control policy blocks it, use Docker.

## Setup

**Admin login.** Run `npm run admin:password`, then `docker compose up -d`. It saves the admin email and a hash of the password in `.env`. All addresses in `ADMIN_EMAILS` share this password. After 5 wrong tries an address must wait 15 minutes. To sign out every admin and customer at once, change `NEXTAUTH_SECRET`.

**Admin login code.** After the password, the admin must type a 6-digit code that is emailed to their address in `ADMIN_EMAILS`. It works once, for 10 minutes and 5 tries. Fill in the `SMTP_` values in `.env`; `.env.example` explains how for Gmail. Until then the code is written to the server log: `docker compose logs web`. `ADMIN_2FA=off` in `.env` turns the code off, leaving only the password.

**Google login.** In Google Cloud Console > APIs & Services > Credentials, create an OAuth client ID of type *Web application*. Add the redirect URI `http://localhost:3040/api/auth/callback/google` (and the same path on your live domain). Put the ID and secret in `.env`. This is the customer login at `/login`; it never opens the admin panel. For customers to log in, publish the app on the OAuth consent screen; in testing mode only listed test users can.

**Cloudinary.** Copy the *API environment variable* from its dashboard (Settings > API Keys), with the real key and secret filled in, to `CLOUDINARY_URL`. Without it the app runs, but photos cannot be uploaded. Photos go to the `roomly/listings` folder; the database keeps only their address.

## Where things are

| Path | What |
|---|---|
| `proxy.ts` | Middleware: verifies the login token for `/admin` and `/api/admin`, sets the Content-Security-Policy |
| `app/actions.ts` | Public server actions: search, saved spaces, enquiries |
| `app/(admin)/admin/actions.ts` | Admin server actions: add, edit, delete properties; enquiry status |
| `pages/api/admin/images.ts` | Photo upload: Multer, then sharp (re-encodes to WebP), then Cloudinary (`lib/storage.ts`) |
| `lib/validation.ts` | Backend validation (zod) |
| `lib/listings.ts`, `lib/enquiries.ts` | All SQL, with bound parameters only |
| `app/manifest.ts`, `public/sw.js`, `public/offline.html` | Installable app (PWA) and offline page. Admin and customer data are never cached |
| `app/(site)/login/` | Customer login and account page |
| `app/(site)/spaces/`, `listings-section.tsx` | Full list of spaces; the home page shows the first 4 of the same list |
| `app/(site)/spaces/[slug]/` | Page of one property, e.g. `/spaces/12-bright-bed-space-in-deira`. The number finds it; an old title redirects |
| `app/(site)/wishlist/` | Wishlist page. Signed-in people's spaces are in the `wishlist_items` table (`lib/wishlist.ts`); visitors' spaces stay in their browser until they log in (`saved.tsx`) |
| `lib/admin-login.ts`, `lib/admin-code.ts`, `lib/mail.ts` | Admin password check, emailed login code, sending email |
| `components/table.tsx`, `app/api/admin/table/` | Admin search: waits 300 ms after typing, cancels the previous request, gives up after 10 s |
| `lib/query-cache.ts`, `lib/admin-tables.ts` | Search answers kept in memory until the table's version changes |
| `prisma/migrations/006_data_events/`, `lib/data-events.ts`, `app/api/admin/events/` | Change events: database trigger → `NOTIFY` → open admin pages reload. On Neon set `DATABASE_URL_UNPOOLED` too |
| `lib/site-photos.ts` | Home page photos, from the `site_photos` table (name and Cloudinary address). To change one, upload it to Cloudinary under `roomly/` and update its `url` |
| `lib/seo.ts`, `app/sitemap.ts`, `app/robots.ts` | Page titles, canonical links, share previews, sitemap. All use `NEXTAUTH_URL` as the site address |
| `components/smooth-scroll.tsx` | Lenis smooth scrolling |
| `app/(site)/scroll-in.ts` | AOS scroll animations; the list of animated elements is in `home.tsx` |
| `app/(site)/motion.css` | Animations and hover effects |
| `prisma/schema.prisma`, `prisma/migrations/`, `prisma.config.ts` | Database tables and their migrations (Prisma Migrate). Only for migrations: the app reads and writes through `lib/db.ts` |

## Changing the database

1. Edit `prisma/schema.prisma`.
2. `npm run db:new -- add_floor_number` (any short name) writes `prisma/migrations/<date>_add_floor_number/migration.sql` and applies it to the local Docker database. Read the SQL, and commit it.
3. `npm run db:migrate` applies new migrations to the database in `.env`. `docker compose up` does this for the local one.

Never edit a migration that was already applied. For CHECK rules, triggers or data, which the schema file cannot describe, write `prisma/migrations/<date>_<name>/migration.sql` by hand and run step 3.

## Tests

- `npm test`: validation and helpers, no services needed.
- `npm run test:e2e`: builds a throwaway copy with its own database and a fake Cloudinary, then checks access control, SQL injection, headers, validation and uploads. Remove it with `npm run test:e2e:stop`.

## Deploy to Vercel

`vercel.json` sets the framework, the Frankfurt region (keep it the same as the Neon region) and the build command. A production build first applies `prisma/migrations/`; if that fails, the old version stays online. Preview builds never change the database.

1. Connect Neon in Vercel > Storage. It adds `DATABASE_URL` and `DATABASE_URL_UNPOOLED`.
2. Add these in Settings > Environment Variables for Production, as explained in `.env.example`: `NEXTAUTH_URL` (the public https address, no slash at the end), `NEXTAUTH_SECRET` (a new one), `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ADMIN_EMAILS`, `ADMIN_PASSWORD_HASH`, `ADMIN_2FA`, the `SMTP_` values and `CLOUDINARY_URL`.
3. In Google Cloud Console add `<NEXTAUTH_URL>/api/auth/callback/google` as an authorised redirect URI.

Photos may be up to 4 MB, because Vercel refuses requests above 4.5 MB.

## Before going live

- Use HTTPS and set `NEXTAUTH_URL` to the live address. Phones also need HTTPS to install the app.
- Submit `https://your-domain/sitemap.xml` in Google Search Console.
- Enquiries are limited to 5 per email address per hour. Add a Cloudflare rate-limiting rule per IP as well.
- Back up the database, and publish a privacy policy: enquiries contain personal data.
- Replace the sample listings and the demo wording on the public page.
