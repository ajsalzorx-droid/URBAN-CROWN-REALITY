# Feature checklist

Legend: `[x]` implemented in local preview; `[~]` partial/demo only; `[ ]` not implemented.

## Public discovery

- [x] Responsive ROOMLY landing page and mobile bottom navigation
- [x] Search sample Dubai listings by location, category, type and displayed asking-price amount
- [x] Dubai area selector in advanced filters; area changes update matching spaces and URL immediately
- [x] Mobile filter bottom sheet with touch-sized controls
- [x] Local customer enquiry and viewing request form connected to `/admin` inbox
- [x] Demo admin inbox with enquiry search, filters, status updates, CSV export and detail drawer
- [x] Admin panel directly reachable at `/admin` and linked from desktop/mobile navigation
- [x] Mobile admin enquiry cards replace the wide desktop table on narrow screens
- [x] Transparent floating WhatsApp contact icon with responsive positioning
- [x] Property-card WhatsApp enquiry links with property-specific prefilled messages
- [x] Smaller floating WhatsApp control and reduced-motion-aware scroll reveal
- [x] Minimal visual refresh for the public marketplace with responsive spacing and calmer controls
- [x] Quick availability/amenity demo chips, sort, filter panel, URL query sync, progressive results
- [x] Property detail dialog and illustrative move-in estimate
- [x] Up to four sample listing comparison
- [x] Browser-local saved listings
- [~] Natural-language search, deterministic keyword parsing only
- [~] Listing photos and fonts depend on external public assets
- [ ] Live property records, map/geolocation/metro routing, reviews or real verification

## Accounts and operations

- [ ] Registration, Auth.js, roles, server authorization and owner dashboard
- [ ] Protected production admin, persistent server-side customer enquiry storage and team access
- [ ] Listing wizard, document verification and admin moderation
- [ ] Unit/room/bed inventory and transactional booking/viewings/applications
- [ ] Live messaging, maintenance, requirement offers, corporate quotations
- [ ] Payments, refunds, receipts, webhook verification, subscriptions
- [ ] Notifications, translations/RTL, PWA/push, accessibility audits
- [ ] PostgreSQL/Prisma schema migrations, API routes, rate limits, audit logs

## Delivery and evidence

- [x] Local dependency-free Node server
- [x] README, project architecture, phased plan, schema plan, environment placeholder
- [ ] Automated test suite (not configured)
- [ ] Production build, deployment configuration, measured performance or security audit

No production verification, payments, availability, bookings, or integrations are claimed.
