# DAWQLY public catalog image storage

This feature adds public restaurant-cover and menu-item images to the live catalogue. It is designed for food photos and other deliberately public catalogue artwork only.

## Storage contract

- Bucket: `dawqly-public-catalog`
- Visibility: public object URLs; object listing remains unavailable through client-side Storage RLS.
- Maximum file size: 5 MiB.
- Accepted MIME types: `image/jpeg`, `image/png`, `image/webp`, `image/avif`.
- Object key: `{restaurant-uuid}/restaurants/{image-uuid}.{ext}` for restaurant covers and `{restaurant-uuid}/menu-items/{image-uuid}.{ext}` for menu-item images.
- Both tenant and file identifiers must be UUID v4 values. Uploads use new immutable UUID keys; they never overwrite an existing object.
- Editors may upload/delete menu-item images. Only owners/managers may upload/delete restaurant-cover images. RLS checks the restaurant ID encoded in the key against the caller's membership.
- The database validates that each image path belongs to the same restaurant as the row referencing it.

## Client behavior

The browser adapter accepts only a Supabase publishable/anon key and the current matching authenticated user JWT. It rejects service-role/secret keys, non-image MIME types, mismatched file signatures, oversized files, unsafe project origins and cross-tenant paths.

The restaurant workspace uploads a new immutable object, saves the row's image path, then best-effort deletes the previous object. If the save request fails after upload, the new object is retained until the row can be checked: a network error may occur after the database committed the reference but before the browser received its response. Keeping a possible orphan is safer than deleting an object that a live row may already reference. A future maintenance job can identify genuinely unreferenced objects safely.

Public directory and restaurant detail pages render only image paths validated against the restaurant UUID. Missing images stay missing; the live catalogue never silently falls back to demo artwork.

## Local setup and verification

The declarative bucket configuration lives in `supabase/config.toml`. The local Supabase stack reads it when started. The disposable plain-PostgreSQL CI bootstrap creates only a minimal Storage schema/table shim and a matching bucket metadata row so the RLS policies can be tested without a hosted Storage service.

The new ordered migration is:

`db/migrations/20261222100000_catalog_image_storage.sql`

The rollback removes database columns, constraints and Storage policies but deliberately does not delete bucket objects. Stored bytes are data and are never removed by a schema rollback.

Run the new SQL suite only on disposable/local Supabase:

`db/tests/catalog-image-storage.sql`

The suite runs inside a single transaction and ends with `ROLLBACK`. It covers owner/manager cover uploads, editor menu uploads, cross-tenant denials, invalid extensions, no object listing, delete boundaries and tenant-constrained image paths.

## Release gates

This migration has not been applied to hosted Staging or Production. Before enabling live uploads:

1. Merge the prerequisite order-security PR and this feature PR in dependency order.
2. Run both disposable PostgreSQL and local Supabase Auth/PostgREST workflows successfully on the exact merge candidate.
3. Provision the same bucket settings on hosted Staging using the Supabase Storage bucket configuration mechanism.
4. Apply the migration to Staging and run the Storage API upload/delete acceptance matrix with real authenticated test JWTs for owner, manager, editor, another tenant and a non-member.
5. Confirm public object URLs work while Storage object listing remains denied.
6. Only after a separately approved release plan may Production receive the bucket and migration.

Never store customer documents, identity records, private menus, financial files or other sensitive material in this public bucket.


## Latest hosted verification — after PR #98 (2026-12-22)

The catalogue image migration remains installed on DAWQLY-Staging only. The most recent Staging inventory has 27 hosted migration-ledger entries and 20 public application tables with RLS enabled on all 20. The bucket still contains zero objects. PR #98's RLS audit-policy optimization and its regression test also passed on this Staging database. No Production image migration or bucket was applied.

The outstanding release gate is still authenticated browser acceptance with separate owner, manager, editor, second-tenant and non-member identities. SQL policy tests alone do not prove that the hosted Storage API upload, replacement and delete flows work for real JWTs.
