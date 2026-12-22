# DAWQLY public catalog image storage

This feature stores intentionally public restaurant-cover and menu-item food imagery for the live catalogue. It is not a private document store.

## Storage contract

- Bucket: dawqly-public-catalog
- Public object URLs: enabled; object listing is not exposed to client roles.
- Maximum file size: 5 MiB.
- Accepted MIME types: image/jpeg, image/png, image/webp, image/avif.
- Object keys: {restaurant-uuid}/restaurants/{image-uuid}.{ext} and {restaurant-uuid}/menu-items/{image-uuid}.{ext}.
- Tenant and image identifiers must be UUID v4 values. Uploads use new immutable UUID keys and never overwrite an existing object.
- Editors may upload/delete menu-item images. Only owners/managers may upload/delete restaurant-cover images. RLS checks the tenant UUID in the object path against the caller's membership.
- Database constraints ensure an image path belongs to the restaurant row that references it.

## Client behavior

The browser adapter accepts only a Supabase publishable/anon key and the current matching authenticated user JWT. It rejects service-role/secret keys, non-image MIME types, mismatched file signatures, oversized files, unsafe project origins and cross-tenant paths.

The workspace uploads a new immutable object, saves the row image path, then best-effort deletes the previous object. When a save request fails after upload, the new object is retained until the row can be checked. A network error can happen after the database commits but before the browser receives the response; retaining a possible orphan is safer than deleting an object a live row might reference.

Public directory and restaurant detail pages render only validated image paths. Missing images stay missing; live mode never silently falls back to demo artwork.

## Schema and hosted state — 2026-12-22

The ordered repository migration is:

    db/migrations/20261222100000_catalog_image_storage.sql

The migration is applied to DAWQLY-Staging only. The hosted Staging bucket exists and has the settings above; restaurants.cover_image_path and menu_items.image_path are present. Staging has 20 public application tables with RLS enabled on all 20. There are currently zero Auth users, restaurants, memberships, menu items or Storage objects, so real owner/manager/editor upload acceptance remains outstanding.

DAWQLY-Production has not received this migration, image columns or bucket. Do not apply this schema or import images to Production without the separate release approval.

The rollback removes database columns, constraints and Storage policies but deliberately does not delete stored bucket objects. Data bytes are not removed by a schema rollback.

## Verification

The transactional SQL suite is:

    db/tests/catalog-image-storage.sql

It covers owner/manager cover upload/delete boundaries, editor menu-image upload/delete boundaries, cross-tenant denial, invalid extensions, denied object listing and tenant-constrained image paths. Hosted Staging acceptance recorded in docs/staging-acceptance-2026-12-22.md confirmed the suite completed without SQL exceptions and left no test objects. The separate PR #95/#96 tests also ran on Staging after these image controls were installed.

A successful SQL policy test does not prove an authenticated browser upload. Before calling image uploads operational, test the hosted Storage API using separate real Staging JWTs for owner, manager, editor, another tenant and a non-member. Confirm public object retrieval while object listing remains denied.

Never store customer documents, identity records, private menus, financial files or other sensitive material in this public bucket.
