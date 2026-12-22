# DAWQLY — verified project state after PR #96

**Verification date:** 22 December 2026  
**Repository:** ppomp179-ui/dawqly-marketplace-foundation  
**Main HEAD:** bb3b3dad40fcc94fa101033fd2ed4378932d78d9  
**Scope:** review of the owner-supplied 30-page blueprint, the supplied Freebuff recording, GitHub main/PRs/Actions, Supabase Staging and Production inventories, Lovable state, Cloudflare resources and Vercel projects.

## Executive verdict

DAWQLY has a substantial marketplace codebase and a significantly more complete Staging schema than the 21 December blueprint snapshot describes. PR #95 and PR #96 are both merged. Their database migrations have now been applied to DAWQLY-Staging and both transactional SQL suites passed.

**It is not ready for public release or real customer ordering.** There are no Auth users or restaurants on Staging or Production, no authenticated browser acceptance, and no DAWQLY deployment on Cloudflare or Vercel. Production is still on its original two-migration baseline. Do not enable live checkout or treat Demo content as live marketplace data.

## 1. Uploaded blueprint and Freebuff video

The blueprint defines a multi-tenant, Arabic-first/English-ready restaurant marketplace; customer discovery and menu customization; restaurant operations; platform administration; server-side price calculation; idempotent order creation; RLS and tenant isolation; and phased release gates. It explicitly distinguishes code presence, local tests, CI, Staging application and Production deployment. It requires feature branches/PRs and forbids unapproved Production changes.

The uploaded video shows Freebuff finishing platform-admin role management (PR #95) and the aggregate operational overview (PR #96). The video lists AI/phone/WhatsApp, 3D/AR, payments, notifications, subscriptions, courier tracking, table QR and native apps as later work. GitHub has since merged PR #96, so the merge commit—not a video frame—is the current code baseline.

## 2. GitHub repository and CI

Main HEAD: bb3b3dad40fcc94fa101033fd2ed4378932d78d9.

PRs merged into main include:

- #89 — SECURITY DEFINER function-by-function review.
- #90 — per-account order-submission rate limit.
- #92 — catalogue image Storage and workspace upload UI.
- #94 — patched dependency/security maintenance.
- #95 — platform-admin user/role management and audit trail.
- #96 — platform-admin aggregate operational overview.

The main branch contains 25 ordered SQL migration files. The recursive repository tree returned 324 entries, including five GitHub Actions workflows, migration/rollback/test directories, marketplace/customer/restaurant/admin routes and components, and project documentation.

Main checks on the PR #96 merge:

- CI run 51148225983 — success.
- Local Supabase Auth/PostgREST HTTP run 51148225731 — success.
- Cloudflare Worker compatibility dry run 51148225758 — success.
- Cloudflare Preview deployment run 51148225903 — skipped by the safety guard; not a deployment.

The final PR #96 candidate passed its checks after a correction to test-fixture assumptions. An earlier failed local HTTP run was on the pre-correction candidate and is not the final merged state.

There are still open older documentation PRs (#3, #7, #20, #21, #23 and #85). They were not merged, closed or rewritten as part of this audit. Review them later for superseded content; do not treat them as deployed features.

## 3. Latest Staging rollout completed in this session

Supabase project: DAWQLY-Staging, ref mpgutfjcfuaudzddkuhw, eu-west-1, PostgreSQL 17.12, ACTIVE_HEALTHY.

The Staging ledger had 24 entries before this session. Two migrations were applied from the exact merged main files, in dependency order:

| Migration                                          | Staging ledger version | Result  |
| -------------------------------------------------- | ---------------------: | ------- |
| 20261222120000_platform_admin_role_management      |         20261222194249 | Applied |
| 20261222130000_platform_admin_operational_overview |         20261222194250 | Applied |

The Staging ledger now has 26 entries. This differs from the 25 repository migration files because the pre-existing historical ingredient-customisation split is preserved in the hosted ledger. No migration history was edited manually.

### Tests executed on hosted Staging

- db/tests/platform-admin-role-management.sql — passed; user listing/search/pagination, permanent-admin requirements, guest denial, idempotent grant/revoke, audit events, self-revoke denial, last-admin protection and ACL tests.
- db/tests/platform-admin-operational-overview.sql — passed; aggregate counter checks, no-subject denial and anon denial.

Both scripts explicitly use BEGIN/ROLLBACK. Post-test audit confirmed no synthetic rows were retained.

### Staging database inventory

- Public application tables: 20.
- RLS enabled: 20/20.
- RLS-disabled public application tables: 0.
- Auth users: 0.
- Profiles: 0.
- Restaurants: 0.
- Restaurant memberships: 0.
- Branches: 0.
- Menu items: 0.
- Orders/order items: 0.
- Platform role audit rows: 0.
- dawqly-public-catalog bucket: present; public object retrieval enabled; 5 MiB cap; JPEG/PNG/WebP/AVIF; zero objects.

The bucket is for intentionally public catalogue artwork only. It is not appropriate for customer documents or private data.

### Staging security and performance findings

The latest Supabase issue scan completed all security/performance/health checks and returned no critical issues. It still reported:

- 11 authenticated-callable SECURITY DEFINER warnings. These RPCs need authenticated execution by design; the new role RPCs have fixed empty search_path, anon is denied, and each function checks permanent Platform Admin authorization. The checkout/admin RPCs retain their reviewed tenant/role checks. The warning remains visible and should be tracked, not hidden by revoking required API execution.
- One low-severity Auth RLS init-plan warning on platform_role_audit_admin_read because auth.jwt() is evaluated without a scalar SELECT wrapper. This is a performance optimization, not a current critical security issue. A forward-only migration and regression test should correct it; do not edit migrations already applied.
- 14 informational unused-index notices. With zero restaurant/order workload, do not delete indexes solely because they have not yet been used.

## 4. Production isolation

Supabase project: DAWQLY-Production, ref ryilcsjaeykbtkcdmncr, eu-west-1, PostgreSQL 17.12, ACTIVE_HEALTHY.

The Production migration ledger still contains only:

- 20261217130527_dawqly_phase2_initial_schema
- 20261217130942_dawqly_currency_fk_index

Production has no orders/order_items schema or checkout RPCs. It has no Auth users, profiles, restaurants, branches, categories or menu items. It has not received the order rate-limit, image Storage, role-management or operational-overview migrations.

**No Production migration, DDL, data seed, privilege change, Auth setting or live feature flag was made during this work.** The Production baseline requires a separate schema/ACL reconciliation, backup/restore rehearsal and explicit owner approval before release.

NEXORA was not modified.

## 5. Publication and hosting

- Cloudflare resource inventory lists one Worker named bybit-bridge, unrelated to DAWQLY; no DAWQLY Pages project and no DAWQLY Worker were found.
- Vercel project search returned no project named/linked to DAWQLY.
- Lovable project e6116644-13af-4e1a-80f0-eaca73b3ecb3 reports latest_commit_sha equal to the current main HEAD, but is_published=false and project.status=needs_attention with attentionReason=out_of_credits.
- The GitHub Preview workflow was skipped. A dry-run success is not a deploy.

Therefore there is no verified public DAWQLY URL or public production deployment at this checkpoint.

## 6. Product readiness

| Capability                             | Code state                                      | Hosted operational state                                                       |
| -------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------ |
| Demo marketplace and public UI         | Implemented                                     | Preview/demo only                                                              |
| Live public catalogue adapter          | Implemented                                     | Empty Staging/Production data                                                  |
| Customer Auth and saved addresses      | Implemented behind gates                        | No Staging users / browser acceptance                                          |
| Restaurant workspace                   | Implemented                                     | No restaurant/member identities                                                |
| Menu ingredients/modifiers             | Implemented                                     | No real catalogue data                                                         |
| Delivery and dine-in order RPCs        | Implemented and SQL-tested                      | Staging schema present; no Auth/browser order acceptance; absent in Production |
| Platform-admin moderation              | Implemented                                     | Needs first admin bootstrap and browser acceptance                             |
| Platform-admin user/role management    | PR #95 merged; migration applied/tested Staging | No real admin identity                                                         |
| Platform-admin operations overview     | PR #96 merged; migration applied/tested Staging | No real admin identity/data                                                    |
| Catalogue images                       | Implemented; Staging bucket/migration present   | No authenticated upload acceptance and no objects                              |
| PWA                                    | Shell/offline fallback only                     | No offline ordering or sync                                                    |
| AI phone/WhatsApp                      | Not operational                                 | Not available                                                                  |
| 3D/AR menus                            | Not implemented                                 | Not available                                                                  |
| Payments/subscriptions/notifications   | Not operational                                 | Not available                                                                  |
| Courier tracking and QR/table sessions | Not implemented                                 | Not available                                                                  |
| Native Android/iOS                     | Not published                                   | Not available                                                                  |

## 7. Next actions, in order

1. Trusted project owner creates/identifies a permanent Staging Auth user and performs the one-time first-admin bootstrap documented in docs/platform-admin-bootstrap.md. Do not expose bootstrap SQL through the client.
2. Correct the RLS init-plan warning using a new forward-only migration created through the repository's normal migration workflow; add a regression test and rerun Staging Advisor.
3. Create separate Staging identities for owner, manager, editor, customer and non-member; complete real JWT/PostgREST/Storage/browser permission tests.
4. Run image upload/replace/delete tests and import one owner-approved Staging restaurant/menu. Do not fabricate real data.
5. Test full customer and restaurant journeys for Delivery and Dine-in on Android/mobile and weak network, including price tampering, duplicate submission, rate-limit, tenant isolation and status transitions.
6. Configure Cloudflare Preview credentials inside GitHub secure settings and deliberately opt in to a demo-only Preview deploy; test URL/HTTPS/logs/rollback.
7. Complete Production schema and ACL reconciliation, backup/restore rehearsal and a separately approved release plan.
8. After the core pilot is stable, scope AI, voice/WhatsApp, payments, notifications, 3D/AR, QR and mobile apps as independent projects.

## 8. Boundaries of this audit

This work used GitHub API, Supabase management/database tools, Cloudflare account inventory, Vercel project inventory and Lovable project metadata. A local Git clone and local Bun/Supabase CLI were not available in the execution environment, so no claim is made that the full app was rebuilt locally here. Exact main CI, local Supabase HTTP integration and Worker dry-run evidence are linked above. The two newest SQL suites were executed directly against the empty hosted Staging database inside rollback transactions.

No merge, public deployment, real-data import or Production change was performed.
