# TAMORA — consolidated security review and staged completion plan

## Review status and approval boundary

The deep security scan is **complete**. Its returned timestamp is December 4, 2026, and it is marked up to date. This review also checked current code and live database policies, grants and function definitions on December 5. The older database-policy and dependency scan results are marked stale; they are not a fresh security clearance.

**No implementation, database mutation, authentication-setting change, data deletion or deployment has been performed in this review.** Only this plan and standing owner preferences have been recorded. Approval of business decisions is not permission to start implementation. Stage 1 requires a separate explicit go-ahead; subsequent stages require their own review checkpoints. No production deployment, Pi Mainnet activation or rate change without explicit owner approval.

## Approved business decisions

- A proposed price is a suggestion until application acceptance. Acceptance establishes that proposed price as the agreed task price. If no price was proposed, use the posted task budget.
- Preserve the original task budget separately. Every later agreed-price change requires approval from both parties.
- Suspended users cannot perform any marketplace action, including dispute participation and reviews. Suspension also disables administrative actions, without deleting the stored role.
- Restricted users cannot start new transactions; they can respond to existing disputes and review previously completed tasks. The proposed permission matrix limits other marketplace writes to active accounts; this is a conservative implementation proposal, not an additional approved business rule.
- Refund in full before work starts; after work starts or during a dispute, retain funds pending an administrative decision. Provider selection currently starts work (`in_progress`) and is the proposed policy boundary.
- Pi remains on Testnet with the existing fixed rates. No payout without the task owner's explicit work acceptance; an admin marking a task completed must not fabricate that acceptance.

## Completed, incomplete and missing functionality

| Area | Existing functionality | Incomplete or missing |
|---|---|---|
| Authentication | Email/password registration and login, Google sign-in, logout, session restoration, password recovery/reset, signed-in page gate | Fresh real-provider/email-delivery checks; fail-closed handling when profile/role reads fail; suspended-admin gate |
| Profiles | Automatic profile creation, editing, public profiles, ratings | Live grants allow self-reactivation; server-side field validation needs parity with form limits |
| Tasks/applications | Browse/search/filter, posting, proposals, selection through `select_provider` | Secure cancellation; full account-status enforcement; agreed-price storage and display; mutual price revisions; task editing has permissions but no complete owner-edit flow |
| Workspace | Chat, link-based delivery, acceptance, revisions, dispute opening, notifications | Consistent permission checks, duplicate-action controls, terminal-state validation; no file upload (links remain supported) |
| Reviews/disputes/reports/admin | Completion reviews, reports, evidence/history, decisions, hiding tasks and account moderation | Restricted/suspended rules, closed-dispute write lock, valid decision transitions, private admin notes |
| Pi | Persistent quotes, verified-payment code, identity binding code, ledger/events, Testnet lock and funding pause | Real wallet custody, outgoing payouts/refunds, reconciliation/recovery, agreed-price/funding reconciliation and live Testnet proof |

These are code/database inspection findings, not a new end-to-end verification of every screen. Existing workflows must be retested after each changed stage. File uploads are not automatically added to scope.

## Consolidated security findings

### Current scan findings — six deep-scan findings

1. **Error: account self-reactivation.** Live checks confirm authenticated users have table-wide `UPDATE` on `profiles`, including `status`; the own-profile policy permits the write. A suspended user can restore `active`. The initial migration's field-only grant does not reflect effective live grants. Fix effective privileges, not merely the form.
2. **Warning: suspended admin can decide disputes.** `admin_update_dispute` checks role, not account status.
3. **Warning: suspended admin can hide/reveal tasks.** `admin_set_task_hidden` has the same role-only check.
4. **Warning: private dispute participation oracle.** Publicly executable `can_access_dispute(dispute_id, uid)` accepts an arbitrary account identifier and exposes private participation.
5. **Warning: suspended admin can access/manage reports.** Report read/update policies and the admin page rely on role without active status.
6. **Warning: arbitrary task application counts.** `task_application_count` counts applications even when the task itself is not visible to the caller. Preserve counts on visible listings, but deny or conceal counts for inaccessible tasks.

### Older database scan findings — still reflected in live policies

7. **Error as rated by the database scanner: unrestricted public profiles.** Public SELECT exposes every profile row/column. Public marketplace profiles are intentional today; review field exposure before deciding whether to narrow it. Do not silently remove public profiles.
8. **Warning: unrestricted public reviews.** Reviews are deliberately public today. Retain legitimate public reviews unless the owner approves a different audience. Public access is a policy decision, not proof of an exploit by itself.

### Additional code/live-policy review gaps (not extra deep-scan verdicts)

- Direct `tasks.status = cancelled` remains in `PosterActions.cancel`; task edit/delete and application withdrawal policies lack active-account checks.
- `select_provider`, `accept_work`, `request_revision` and `report_problem` do not consistently enforce active status. Selection must also re-check the proposed provider's eligibility and pending application under locks.
- Reviews, reports and dispute-entry policies do not implement the approved account matrix. Closed disputes are blocked in the form, but not in the insertion policy.
- `admin_set_user_status` also needs an active-admin check. Inspect all role-based private-read paths, not only the three flagged actions.
- Reporters can read `reports.admin_note`; participants can read dispute entries of kind `note`. Hiding fields in the page would not protect them through the data API.
- `admin_update_dispute` accepts overly broad task outcomes and can alter final cases. Define legal transitions and decision requirements server-side.
- A funded Pi quote currently locks `provider_id`, which would block later provider selection. Quotes also use the posted budget, not an agreed price. These conflicts must be resolved before enabling funding.
- Refund requests presently mark review required; they do not return funds. There is no verified payout/refund executor. Receiving funds remains disabled intentionally.

### Previously closed issues to regression-test

Browser access to legacy Pi settlement RPCs was revoked; payment ownership, amount, identity, network and transaction checks were added; signup no longer promotes the first new user to admin. Preserve these safeguards and the append-only event history. This is not a guarantee that no other vulnerabilities exist.

## Technical change inventory — proposals only

No table renames, no `offers` table, no `accepted_offer_id`, and no `accept_task_offer`. Retain `applications`, `tasks.provider_id` and the existing RPC names. Inspect each live function immediately before any future migration and preserve its existing behavior except the approved hardening.

### Stage 1 — permissions, account enforcement and secure cancellation

**Database:**
- Add a forward migration; do not rewrite historical migrations. Revoke table-wide authenticated profile UPDATE, then grant only editable profile fields. Preserve active-admin status changes through `admin_set_user_status`.
- Introduce narrowly scoped account-permission helpers (active marketplace actor, active admin, eligible existing-case responder/reviewer); restrict EXECUTE to required audiences. Keep `has_role` as the role lookup and require status separately.
- Harden existing `select_provider`, `submit_work`, `accept_work`, `request_revision`, `report_problem`, `admin_set_user_status`, `admin_set_task_hidden` and `pi_escrow_request_review` with the applicable account checks.
- Tighten task INSERT/UPDATE/DELETE, application INSERT/withdrawal UPDATE, message INSERT, review INSERT, report INSERT/SELECT/UPDATE and private admin-read policies. Remove direct task-status UPDATE permission and cancellation from the open-task edit policy.
- Add `cancel_task` RPC for owner-authorized cancellation of open tasks, with row locking, history preservation and a refund-eligibility event rather than a fake refund. No new delete feature.

**Code:** `src/hooks/use-auth.tsx` (explicit action permissions; fail-closed role/profile errors), `src/routes/tasks.$taskId.tsx` (cancel RPC, eligibility, duplicate-action guards), `src/routes/_authenticated/{post,settings,admin}.tsx`, `src/routes/_authenticated/workspace.$taskId.tsx`, `src/routes/_authenticated/disputes.$disputeId.tsx`, `src/components/tamora/{ReportDialog,PiPayments,SiteHeader}.tsx`, `src/lib/pi.functions.ts` and `src/lib/i18n-dict.ts`. Preserve authentication providers and allow login/logout, status display and appropriate read-only access; a suspended session must not authorize writes.

**Tests:** direct authenticated data-API/RPC attempts, not just disabled buttons; concrete active/restricted/suspended cases for each action; restricted dispute replies and completed-task reviews allowed; suspended equivalents denied; self-reactivation and suspended admin operations denied; cancellation ownership/state and double-click tests.

### Stage 2 — dispute integrity and privacy

**Database:** Harden `can_access_dispute` to reject arbitrary third-party account probes and revoke public/anonymous execution while preserving authenticated RLS use. Constrain `task_application_count` to caller-visible tasks. Harden `admin_update_dispute` with active-admin authorization, locks, legal transitions, explicit decision validation and final-case write rules. Tighten dispute-entry INSERT so resolved/closed cases reject writes.

For truly private notes, propose additive admin-only `report_admin_notes` storage and restrict `dispute_entries.kind='note'` reads to active admins. Copy existing report notes with a checked migration, verify preservation, then remove public access to the legacy note field by replacing broad SELECT grants with a safe field allowlist. Keep the original column/data; no deletions. Public profile/review visibility remains unchanged pending a field-audience review.

**Code:** `src/routes/_authenticated/admin.tsx`, `src/routes/_authenticated/disputes.$disputeId.tsx`, `src/components/tamora/ReportDialog.tsx`, `src/lib/api.ts`, `src/lib/i18n-dict.ts` and generated type refresh through the platform only.

**Tests:** stranger probes, hidden-task counts, private notes through raw API, closed-case writes, invalid outcomes, active-admin decisions and concurrent duplicate decisions.

### Stage 3 — agreed pricing and mutual changes

**Database:** Keep `tasks.budget` as the original posted budget and lock it after acceptance. Add nullable `agreed_budget` and agreement timestamp; update `select_provider` atomically to use the accepted application's price (or posted budget), preserving selection/rejection/notification behavior. Add `task_price_changes` with task, proposer, previous/new amount, approvals from both participants, state and timestamps; participant-only reads and RPC-only writes. Proposed RPCs: request, approve and reject a price change. Apply a change only when both approvals refer to the same current agreement version.

Do not retroactively treat an old proposal as historically agreed: existing assigned/completed tasks retain their current budget as the legacy effective price, with provenance recorded. Review backfill counts/values before application; do not invent consent. Reject unilateral, stale, non-positive or unsupported-currency changes. Preserve immutable payment quotes/events; funded adjustments wait for verified top-up/refund reconciliation in Stage 5.

**Code:** `src/lib/api.ts`, `src/routes/tasks.$taskId.tsx`, `src/routes/_authenticated/workspace.$taskId.tsx`, `src/routes/_authenticated/dashboard.tsx`, `src/components/tamora/{TaskCard,PiPayments}.tsx`, `src/lib/i18n-dict.ts`; add focused pricing rules and a price-change control module. All budget/quote displays must distinguish original and agreed amounts.

**Tests:** posted 100/proposed 80 accepts at 80 while original remains 100; absent proposal uses 100; one approval cannot apply 90; both approvals apply 90 once; stale/foreign approvals fail; legacy values and fixed rates remain unchanged.

### Stage 4 — regression and remaining core usability

Verify registration, session restoration, logout, password recovery, Google sign-in, profile editing and the complete real task flow. Review auth error handling in `src/routes/{auth,reset-password}.tsx`, `src/hooks/use-auth.tsx` and `src/components/tamora/SiteHeader.tsx`; change only demonstrated gaps, not provider settings by default. Complete owner editing for open unfunded tasks in `src/routes/tasks.$taskId.tsx` using `src/lib/task-rules.ts`, existing input components and bilingual copy. Add database validation parity for editable fields. Retest English/Arabic and mobile/desktop layouts. No fake data presented as real functionality.

### Stage 5 — real Pi custody, payouts and refunds (blocked)

Requires the Pi API key in secure settings, an application wallet/signing integration and confirmed outgoing Testnet capability. Before coding, approve a concrete wallet/recovery design and its exact migration inventory.

Proposed additive outgoing-transfer ledger: escrow, payout/refund kind, authoritative recipient/amount/network, unique operation key/payment ID/txid, verification and retry state; permanent events remain in `pi_escrow_events`. Add service-only reservation/settlement RPCs and verified server executors. Update `pi_quote_task` and funding/selection integration so valid provider assignment is possible without modifying a funded amount; handle agreed-price differences explicitly. Add reconciliation for timeouts, duplicate callbacks and restart recovery. Never mark released/refunded on a callback alone; verify the actual outgoing transaction. Pending incoming cancellation is not a refund.

**Code:** `src/lib/{pi.functions,pi-verification,pi,payment-rules}.ts`, `src/components/tamora/PiPayments.tsx`, workspace/dispute admin controls and bilingual copy; add separate outgoing-transfer and recovery modules only after design approval. Existing exchange rates stay unchanged. Funding remains fail-closed until real funding → owner acceptance → payout and cancellation/dispute → refund flows are verified on Testnet, including recipient read-back and recovery.

## Stage acceptance and preservation

Each stage: inspect live definitions → approve exact migration → apply only additive/narrow changes → run focused unit and SQL permission tests → authenticated end-to-end checks with isolated real test accounts → verify records and existing-data counts → report results → wait for the next stage's go-ahead. Extend tests under `src/test/`, including existing payment, verification and ledger-security tests. Refresh generated types through the platform; never hand-edit them. Record any implemented structural rules in `AGENTS.md` only when implementation occurs.

No existing user records or historical payments will be deleted. Preserve branding, components, bilingual layout and authentication configuration. A scan pass alone does not authorize publishing or certify global payment readiness.