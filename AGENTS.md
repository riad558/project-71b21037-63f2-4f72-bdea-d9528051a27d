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
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules (TAMORA)

- All UI copy lives in `src/lib/i18n-dict.ts` (English + Arabic) and is read through `useI18n().t`; never hardcode visible strings, because the site must switch fully between LTR English and RTL Arabic.
- Use logical Tailwind utilities (`ms-`, `pe-`, `start-`, `text-start`) and `flip-rtl` on directional icons so layouts mirror correctly in Arabic.
- Task status changes (select provider, submit, accept, revision, report problem, admin decisions, suspensions) go only through the SECURITY DEFINER database functions; clients never update `status`/`provider_id` directly, so the workflow can't be skipped.
- Roles live in `public.user_roles` and are checked with `has_role`; signup never grants admin, because automatic promotion lets a stranger seize the platform.
- Data is read with the browser client + React Query and protected by RLS; signed-in pages live under `src/routes/_authenticated/` (client-only gate).
- Pi payments: identity and payment DTOs are verified server-side before service-only ledger RPCs; legacy settlement RPCs must never be executable by authenticated clients because they allow forged payment states.
- Pi escrow uses persistent server quotes and append-only events, separately from the preserved legacy ledger; an estimate never implies funds custody.
- Keep Pi funding fail-closed in code until outgoing wallet signing, recovery and refund integration are implemented and verified; environment variables alone must not enable custody.
