# TAMORA — final security review and staged plan

## Status and approval boundary

Deep scan: **complete/up to date** (December 4). Live code/database checked December 5. Older scans are stale.

**Implementation paused:** no code, database, auth, data or deployment changes. Only review documents/preferences saved. Each stage requires a separate go-ahead; business decisions alone do not authorize implementation. No production deployment, Pi Mainnet or rate changes without explicit approval. Supporting detail: `.lovable/reviews/tamora-security-and-change-inventory.md`.

## Approved rules

- Acceptance establishes the proposed price (fallback posted budget); preserve original budget. Later changes need both parties' approval.
- Suspended accounts cannot act in the marketplace or administration, including reviews/disputes; retain role records.
- Restricted accounts cannot start transactions; allow existing-dispute replies and completed-task reviews. For review, propose other writes active-only; this is not an additional approved rule.
- Full refund before work starts; afterward or during disputes, hold funds pending administration. Proposed start boundary: provider selection, which currently sets `in_progress`.
- No Pi payout without explicit owner acceptance. An admin decision marking a task completed must not fabricate owner acceptance. Testnet and existing rates remain fixed.

## Feature status

**Existing:** auth/session/reset, profiles, task browse/post/applications/selection, chat/link delivery, acceptance/revision, reviews/reports/disputes/admin.
**Incomplete:** account enforcement, cancellation/editing, note privacy, dispute integrity, agreed/mutual pricing and fresh end-to-end/provider verification.
**Missing:** actual Pi custody/payout/refund/recovery and price reconciliation. Uploads are absent, not automatically added; delivery links remain. No rebuild.

## Final consolidated security findings

### Six current deep-scan findings

1. **Error: self-reactivation.** Live table-wide profile UPDATE includes `status`; own-row RLS permits restoring `active`. Effective grants differ from the original field-only migration.
2. **Warning: suspended admin dispute decisions.** `admin_update_dispute` checks role only.
3. **Warning: suspended admin task hiding.** `admin_set_task_hidden` checks role only.
4. **Warning: private participation oracle.** Public `can_access_dispute(dispute_id, uid)` exposes arbitrary accounts' participation.
5. **Warning: suspended admin report access.** Report RLS/admin page lack active-status checks.
6. **Warning: private application counts.** `task_application_count` accepts inaccessible tasks; retain visible listing counts only.

### Older database findings, still reflected in live policies

7. **Scanner-rated Error: public profiles.** All rows/columns readable. Review exposed fields without silently removing public profiles.
8. **Warning: public reviews.** Deliberately public today; audience changes require approval.

These public-read findings are policy concerns, not proof public marketplace pages are inherently wrong. Stale dependency results do not establish current safety.

### Additional inspected gaps (not extra scan verdicts)

- Direct cancellation writes `tasks.status`; task editing/deletion and application withdrawal lack active-account checks.
- Selection/acceptance/revision/dispute RPCs lack consistent status enforcement; selection needs locked application/provider eligibility checks.
- Review/report/dispute writes lack the approved account matrix; closed-case blocking is only in the form.
- Other role-based paths, including `admin_set_user_status`, need active-admin checks.
- Reporters can read `reports.admin_note`; participants can read dispute `note` entries.
- Admin dispute decisions permit overly broad outcomes and final-case changes.
- Funded Pi quotes lock `provider_id`, blocking selection after funding, and use posted rather than agreed prices. Refund review is not a refund; outgoing executors are absent.

**Retest prior fixes:** revoked browser settlement, Pi verification, no signup auto-admin, immutable events. No zero-vulnerability/readiness claim.

## Proposed technical changes — identify before implementing

Keep `applications`, `tasks.provider_id`, RPC names and migrations. No `offers`, `accepted_offer_id` or `accept_task_offer`. Reinspect functions before changes; forward migrations only, no deletions.

### Stage 1 — account enforcement and cancellation

**Database:** revoke table-wide authenticated profile UPDATE; grant only editable fields. Add restricted-execution account-permission helpers; retain `has_role` and check status separately. Harden `select_provider`, `submit_work`, `accept_work`, `request_revision`, `report_problem`, `admin_set_user_status`, `admin_set_task_hidden`, `pi_escrow_request_review`. Tighten task INSERT/UPDATE/DELETE, application INSERT/withdrawal, message/review INSERT, report INSERT/SELECT/UPDATE and private admin-read RLS. Remove direct task-status UPDATE. Add locked owner-only `cancel_task` for open tasks, history/refund-eligibility events, not fake refunds; no delete feature.

**Code:** auth hook; task detail; authenticated post/settings/admin/workspace/dispute pages; `ReportDialog`, `PiPayments`, `SiteHeader`; Pi functions and dictionary. Add permissions, fail-closed profile/role errors, cancellation RPC and duplicate-action guards; retain login/logout and appropriate read-only access.

**Tests:** direct API/RPC attempts for each account/action, restricted dispute/review exceptions, suspended equivalents/admin denial, self-reactivation denial, cancellation ownership/state/concurrency.

### Stage 2 — dispute integrity and privacy

**Database:** reject arbitrary-UID probes through `can_access_dispute`, revoke public/anon execution while preserving authenticated RLS. Scope `task_application_count` to visible tasks. Harden `admin_update_dispute`: active admin, locks, legal transitions, explicit decisions and final-case rules. Lock resolved/closed dispute writes.

Add admin-only `report_admin_notes`; copy/verify existing notes, replace broad report SELECT grants with a safe field allowlist excluding legacy `admin_note`; retain its column/data. Restrict dispute `note` reads to active admins. Public profiles/reviews unchanged pending field-audience review.

**Code:** admin/dispute pages, `ReportDialog`, API types and dictionary; platform type refresh. **Tests:** stranger probes, hidden counts, raw-API notes, closed cases, invalid/concurrent decisions.

### Stage 3 — agreed prices and mutual revisions

**Database:** preserve/lock original `tasks.budget` after acceptance. Add nullable `agreed_budget` and agreement timestamp. Extend locked `select_provider` to adopt the accepted price (fallback original), retaining rejection/notifications. Add participant-readable, RPC-write-only `task_price_changes` (task, proposer, previous/new amount, both approvals, state/timestamps, agreement version) and request/approve/reject RPCs. Require matching-version mutual consent; reject stale/foreign/invalid changes.

Legacy tasks retain their current effective budget with provenance; do not reinterpret old proposals as consent. Review backfills before application. Funded changes stay blocked until verified top-up/refund reconciliation.

**Code:** API types; task/workspace/dashboard; `TaskCard`, `PiPayments`, dictionary; focused pricing-rule module and price-change control. **Tests:** 100 original/80 proposal accepts at 80, original remains 100; absent proposal uses 100; one approval cannot apply 90, both apply once; stale/foreign consent fails; legacy budgets/rates unchanged.

### Stage 4 — regression and remaining usability

Verify registration, Google/email delivery, password recovery, sessions/logout, profiles and full task flow. Change `src/routes/{auth,reset-password}.tsx`, auth hook and header only for demonstrated gaps; do not change provider settings by default. Complete open/unfunded task editing in task detail using `src/lib/task-rules.ts`, existing inputs and dictionary; add database validation parity. Test English/Arabic and mobile/desktop. No fabricated production records.

### Stage 5 — real Pi custody/payout/refund (blocked)

Needs securely supplied Pi API key, app wallet/signing integration and verified outgoing Testnet capability. Approve exact wallet/recovery design and migration inventory separately.

**Database proposal:** additive outgoing ledger (escrow, kind, authoritative recipient/amount/network, unique operation/payment/txid, retry/verification states); service-only reservation/settlement RPCs; permanent events. Adapt `pi_quote_task` and selection/funding to allow provider assignment without changing funded amounts. Reconcile price differences, top-ups/refunds, timeouts and retries.

**Code:** `src/lib/{pi.functions,pi-verification,pi,payment-rules}.ts`, `PiPayments.tsx`, workspace/dispute admin controls and dictionary; outgoing/recovery modules after design approval. Verify actual transactions before released/refunded; cancellation is not a refund. Keep rates unchanged and funding fail-closed until real funding → owner acceptance → payout and cancellation/dispute → refund pass Testnet checks, recipient read-back and restart recovery.

## Verification and preservation gates

Each stage: inspect → approve exact migration → apply narrowly → unit/SQL permission tests → authenticated end-to-end tests with isolated real test accounts → verify data preservation → report → wait for approval. Extend `src/test/` and existing Pi tests. Refresh generated types through the platform only. No write-flow experiments or tests ran in this review.

Preserve branding, bilingual components, auth, existing structures and history. Record structural rules in `AGENTS.md` only when implemented. Fresh security/dependency rescans are later release gates, not deployment permission.
