# ROOMLY data model plan

The applied schema is in `prisma/schema.prisma` and `prisma/migrations/` (listings, enquiries, wishlist_items, site_photos, admins, users, admin_login_limits, admin_login_codes, login_sessions and data_versions). The rest of this page is a plan for later, not yet built.

## Main entities

- Identity/access: `User`, `UserProfile`, `Role`, `Permission`, `OwnerProfile`; role grants and ownership checks are enforced server-side.
- Catalog: `Property`, `PropertyUnit`, `Room`, `RentableSpace`, `PropertyImage`, `PropertyVideo`, `PropertyCategory`, `AccommodationCategory`, `Facility`, `PropertyFacility`, `Location`, `MetroStation`, `RentalPricing`, `Availability`.
- Discovery: `SavedProperty`, `SavedSearch`, `PropertyComparison` (or browser-only comparison if account persistence is not required).
- Trust: `VerificationDocument`, `VerificationReview`, `PropertyReport`, `Review`, `AuditLog`.
- Rental workflow: `Viewing`, `RentalApplication`, `Reservation`, `RentalAgreement`, `Tenant`, `Deposit`.
- Money: `Payment`, `PaymentWebhookEvent`, `Invoice`, `Refund`, `SubscriptionPlan`, `Subscription`, `ListingPromotion`.
- Communication/operations: `Conversation`, `ConversationMember`, `Message`, `Notification`, `SupportTicket`, `MaintenanceRequest`, `AccommodationRequirement`, `RequirementOffer`, `CorporateEnquiry`, `PlatformSettings`.

## Integrity and indexes

Use UUID primary keys, UTC timestamps, `createdAt`/`updatedAt`, suitable soft-delete fields, foreign keys and unique constraints. Index public property status + location + price, property/availability relationships, owner and tenant lookups, pending review queues, and unique external event IDs. Store money in integer fils (`BigInt`) or fixed-precision decimal with explicit currency. Persist billing period, and normalize periods only with an explicit conversion rule. Use a database transaction/locking strategy plus a unique active reservation constraint so two requests cannot reserve the same rentable space. Validate occupancy against approved capacity in the same server-side transaction. Webhook event IDs are unique for idempotency. Keep restricted verification documents in private storage, with access audit records.

Before implementation, settle deletion/retention, operator/company relationships, tenancy model, permit evidence, payment reconciliation, and whether location needs PostGIS/geospatial indexes. A schema diagram and executable migrations should be added with the selected Next.js/Prisma version, rather than claiming this outline is already a migration.
