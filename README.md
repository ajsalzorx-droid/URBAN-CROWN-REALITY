# ROOMLY · Dubai accommodation marketplace demo

A responsive, interactive local demonstration of the ROOMLY accommodation search experience. The repository was empty and this environment has Node.js 24 but no npm executable, so the site uses only Node's built-in HTTP server and browser JavaScript. There is no dependency installation step.

> All 60 listings and all property photos/details are illustrative sample content. There are no real owners, verified homes, live bookings, user accounts, messages, payments, subscriptions, or external-service connections. The “checked” badge is a visual sample only.

## Run locally

In PowerShell, from this folder:

```powershell
node .\server.mjs
```

Open [http://localhost:3000](http://localhost:3000). Press `Ctrl+C` to stop. To use another port: `$env:PORT=3001; node .\server.mjs`.

## Try it

- Search by Dubai area, accommodation preference, type, or maximum asking price.
- Choose an area from the hero suggestions or the advanced filter; matching sample spaces update immediately and the selected area is reflected in the results heading and shareable URL.
- Use the quick chips, filter panel, sorting, and “Show more” controls.
- On mobile, open Filters for a touch-friendly bottom sheet with area selection and a clear/apply flow.
- Submit a sample property enquiry or viewing request from a listing; it appears in `/admin`, where you can search, filter, update its status, and export the visible enquiries as CSV.
- Use the floating WhatsApp button or each room card's WhatsApp enquiry action to open a chat with the configured ROOMLY number; card links include the room name and sample ID.
- Property cards and key sections reveal gently as you scroll; animations respect the device's reduced-motion preference.
- The public marketplace uses the ROOMLY visual system in `ui-refresh.css`, with warmer neutrals, simpler controls, and consistent spacing at desktop and mobile widths.
- Open a card to view details and an illustrative move-in estimate.
- Save sample homes (stored in this browser's local storage) and compare up to four.
- Try smart search; it uses a small deterministic keyword matcher, not an AI provider.
- Listing, account, viewing, newsletter, and enquiry controls explain that this preview does not submit data.
- The budget is compared to the listing's displayed billing period. Weekly listings are visibly labelled weekly; monthly listings monthly. This demo does not provide configurable period conversion or a full charge schedule.

Photos and fonts load from Google Fonts and Unsplash when internet access is available. The page remains usable when these assets cannot load.

The admin panel is an unauthenticated local demonstration. It uses this browser's local storage, so enquiries are only visible to this browser profile and are not shared with another device or an operator.

## Configuration

There are no external-service environment variables in this demo. `.env.example` documents the eventual full application integration points; no values are read by this static demo. Do not put real secrets in browser JavaScript.

## Architecture and production path

See [PROJECT_ARCHITECTURE.md](PROJECT_ARCHITECTURE.md), [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md), [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md), and [FEATURE_CHECKLIST.md](FEATURE_CHECKLIST.md). The current server serves static files only. It is not a Next.js, database-backed, authenticated full-stack app and is not ready for Vercel marketplace deployment. Production use needs server-side identity and authorization, PostgreSQL/Prisma migrations, real listing verification, private document storage, validated booking transactions, configured and verified payment webhooks, privacy/legal review for the UAE, accessibility/performance work, and automated tests.

## Demo data reset

Clear the browser site's local storage to remove saved sample spaces. Listing records are generated in `app.js`; they do not persist to a database.
