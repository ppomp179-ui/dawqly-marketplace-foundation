<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.

<!-- LOVABLE:END -->

## DAWQLY architecture

- Keep the visual prototype on the native TanStack Start / React / Tailwind v4 stack; `ARCHITECTURE.md` defines the phased backend boundaries, and no backend or provider integration is enabled before its approval gates are resolved.

## Phase 2 offline database boundaries

- Keep review-only SQL in `db/migrations/` and matching reversals in `db/rollback/`; do not connect Cloud or touch managed migrations until separately approved, so Phase 1 remains independent.
- Run database verification only through `scripts/verify-checkout-local.sh`, which creates a private Unix-socket PostgreSQL cluster with mock Supabase auth roles and deletes it afterward; never infer production Supabase verification from these tests.
- Authorize tenant access via private, fixed-search-path membership helpers and composite tenant foreign keys; direct membership/admin writes are privileged-only to prevent escalation.
- Keep catalog monetary values as exact PostgreSQL numeric values with reference-table ISO currencies; future browser contracts must carry money as decimal strings, not floating-point totals.
