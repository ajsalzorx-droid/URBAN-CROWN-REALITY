# ROOMLY implementation plan

## Delivered in this local preview

Responsive brand/home page, Dubai sample inventory, location/type/category/price search, filter chips and panel, sorting, progressive listing display, property detail dialogs, clearly illustrative cost estimate, browser-local saved list, up-to-four comparison, simple deterministic text search, newsletter demo feedback, mobile navigation, and local Node static server.

## Production milestones

1. Establish the Next.js TypeScript application and design system; add automated lint/type/build checks.
2. Create Prisma/PostgreSQL schema and reviewed migrations; seed only conspicuously sample-tagged development records.
3. Add server-side public property search, canonical filter URLs, pagination, details and map provider adapter.
4. Add Auth.js, verified identity flows, ownership/role authorization, saved search and customer views.
5. Build owner listing drafts, private documents, operator verification review and publish-only-after-approval workflow.
6. Add room/bed inventory, atomic applications/reservations, viewing scheduling and expiry jobs.
7. Add payment provider sandbox, signed idempotent webhook handling, receipts and authorized cash/bank records.
8. Add conversations, maintenance, requirements, corporate requests, notifications and audit history.
9. Add admin permissions, moderation, compliance expiry, localization/RTL, PWA and SEO safeguards.
10. Complete security/privacy/legal review, accessibility and device testing, realistic performance measurement, backups, monitoring and staged deployment.

Do not enable live listings or money collection until the relevant operator authorization, local legal review, merchant approval, credentials and operational support are actually in place.
