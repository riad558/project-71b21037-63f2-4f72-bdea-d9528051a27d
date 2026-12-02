import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { PI_API_BASE, PI_CUSTODY_ENABLED, verifyPiPayment } from "./pi-verification";
import { checkPiAmount } from "./payment-rules";

export type PiPaymentError =
  | "not_configured" | "escrow_unavailable" | "verification_failed" | "identity_mismatch"
  | "bad_amount" | "bad_payment_id" | "task_not_found" | "not_poster" | "no_provider"
  | "task_not_payable" | "already_paid" | "payment_exists" | "payment_not_found"
  | "not_payer" | "pi_api_error" | "network";
export type PiPaymentResult = { ok: true } | { ok: false; error: PiPaymentError };

// The API serves both networks. The DTO network is verified explicitly;
// environment variables cannot switch this application to Mainnet.
async function piCall(path: string, method: "GET" | "POST", body?: unknown): Promise<
  { ok: true; value: unknown } | { ok: false; error: PiPaymentError }
> {
  const key = process.env["PI_API_KEY"];
  if (!key) return { ok: false, error: "not_configured" };
  try {
    const res = await fetch(`${PI_API_BASE}${path}`, {
      method,
      redirect: "manual",
      headers: { Authorization: `Key ${key}`, "Content-Type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return { ok: false, error: "pi_api_error" };
    return { ok: true, value: await res.json() };
  } catch {
    return { ok: false, error: "network" };
  }
}

const paymentIdSchema = z.string().min(8).max(120).regex(/^[a-zA-Z0-9_-]+$/);
const knownErrors: PiPaymentError[] = ["bad_amount", "bad_payment_id", "task_not_found", "not_poster",
  "no_provider", "task_not_payable", "already_paid", "payment_exists", "payment_not_found", "not_payer", "identity_mismatch"];
function ledgerError(message: string): PiPaymentError {
  return knownErrors.find((code) => message.includes(code)) ?? "pi_api_error";
}

/** Bind a Pi identity only after /me has verified its access token. */
export const connectPiIdentity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { accessToken: string }) =>
    z.object({ accessToken: z.string().min(10).max(4096) }).parse(input))
  .handler(async ({ data, context }): Promise<PiPaymentResult> => {
    if (!PI_CUSTODY_ENABLED) return { ok: false, error: "escrow_unavailable" };
    try {
      const response = await fetch(`${PI_API_BASE}/me`, {
        headers: { Authorization: `Bearer ${data.accessToken}` },
        redirect: "manual", signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) return { ok: false, error: "identity_mismatch" };
      const identity = z.object({ uid: z.string().min(1).max(200) }).safeParse(await response.json());
      if (!identity.success) return { ok: false, error: "identity_mismatch" };
      const { data: existing, error: readError } = await context.supabase.from("pi_identities")
        .select("pi_uid").eq("user_id", context.userId).maybeSingle();
      if (readError) return { ok: false, error: "pi_api_error" };
      if (existing) return existing.pi_uid === identity.data.uid ? { ok: true } : { ok: false, error: "identity_mismatch" };
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { error } = await supabaseAdmin.from("pi_identities").insert({ user_id: context.userId, pi_uid: identity.data.uid });
      return error ? { ok: false, error: "identity_mismatch" } : { ok: true };
    } catch {
      return { ok: false, error: "network" };
    }
  });

/** No custody is enabled until outgoing signing and recovery are verified. */
export const beginPiPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { taskId: string; paymentId: string; amount: number | string }) =>
    z.object({ taskId: z.string().uuid(), paymentId: paymentIdSchema, amount: z.union([z.number(), z.string()]) }).parse(input))
  .handler(async ({ data, context }): Promise<PiPaymentResult> => {
    if (!PI_CUSTODY_ENABLED) return { ok: false, error: "escrow_unavailable" };
    if (!process.env["PI_API_KEY"]) return { ok: false, error: "not_configured" };
    const { data: escrow, error: quoteError } = await context.supabase.from("pi_escrows")
      .select("amount, poster_id").eq("task_id", data.taskId).maybeSingle();
    if (quoteError || !escrow) return { ok: false, error: "task_not_found" };
    if (escrow.poster_id !== context.userId) return { ok: false, error: "not_poster" };
    // Never round or accept a client override. The database quote is authoritative.
    if (Number(data.amount) !== Number(escrow.amount)) return { ok: false, error: "bad_amount" };
    const { data: identity } = await context.supabase.from("pi_identities").select("pi_uid")
      .eq("user_id", context.userId).maybeSingle();
    if (!identity) return { ok: false, error: "identity_mismatch" };
    const remote = await piCall(`/payments/${encodeURIComponent(data.paymentId)}`, "GET");
    if (!remote.ok) return remote;
    const verified = verifyPiPayment(remote.value, {
      paymentId: data.paymentId, taskId: data.taskId, uid: identity.pi_uid, amount: Number(escrow.amount),
    }, "approval");
    if (!verified) return { ok: false, error: "verification_failed" };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.rpc("pi_escrow_begin", {
      _task_id: data.taskId, _payer_id: context.userId, _payment_id: data.paymentId,
      _pi_uid: identity.pi_uid, _amount: Number(escrow.amount),
    });
    if (error) return { ok: false, error: ledgerError(error.message) };
    const approved = await piCall(`/payments/${encodeURIComponent(data.paymentId)}/approve`, "POST");
    return approved.ok ? { ok: true } : approved;
  });

/** Recovery remains available for already-started transfers, even when funding is off. */
export const completePiPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { paymentId: string; txid: string }) =>
    z.object({ paymentId: paymentIdSchema, txid: z.string().min(8).max(200) }).parse(input))
  .handler(async ({ data, context }): Promise<PiPaymentResult> => {
    const { data: row, error: readError } = await context.supabase.from("pi_escrow_payments")
      .select("escrow_id,payer_id,pi_uid,amount,status,txid").eq("payment_id", data.paymentId).maybeSingle();
    if (readError || !row) return { ok: false, error: "payment_not_found" };
    if (row.payer_id !== context.userId) return { ok: false, error: "not_payer" };
    const { data: escrow } = await context.supabase.from("pi_escrows").select("task_id")
      .eq("id", row.escrow_id).maybeSingle();
    if (!escrow) return { ok: false, error: "task_not_found" };
    const expected = { paymentId: data.paymentId, taskId: escrow.task_id, uid: row.pi_uid, amount: Number(row.amount), txid: data.txid };
    const remote = await piCall(`/payments/${encodeURIComponent(data.paymentId)}`, "GET");
    if (!remote.ok) return remote;
    const proof = verifyPiPayment(remote.value, expected, "submitted");
    if (!proof) return { ok: false, error: "verification_failed" };
    if (!proof.status.developer_completed) {
      const completed = await piCall(`/payments/${encodeURIComponent(data.paymentId)}/complete`, "POST", { txid: data.txid });
      if (!completed.ok) return completed;
    }
    const final = await piCall(`/payments/${encodeURIComponent(data.paymentId)}`, "GET");
    if (!final.ok) return final;
    if (!verifyPiPayment(final.value, expected, "completion")) return { ok: false, error: "verification_failed" };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.rpc("pi_escrow_settle", {
      _payment_id: data.paymentId, _payer_id: context.userId, _status: "held", _txid: data.txid,
    });
    // Ambiguous external errors never free a funding slot or imply a refund.
    return error ? { ok: false, error: ledgerError(error.message) } : { ok: true };
  });

/** Cancellation is not a refund of an on-chain transfer. */
export const cancelPiPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { paymentId: string; reason?: string }) =>
    z.object({ paymentId: paymentIdSchema, reason: z.string().max(200).optional() }).parse(input))
  .handler(async ({ data, context }): Promise<PiPaymentResult> => {
    const { data: row } = await context.supabase.from("pi_escrow_payments")
      .select("escrow_id,payer_id,pi_uid,amount,status").eq("payment_id", data.paymentId).maybeSingle();
    if (!row) return { ok: false, error: "payment_not_found" };
    if (row.payer_id !== context.userId) return { ok: false, error: "not_payer" };
    if (row.status !== "pending") return { ok: false, error: "task_not_payable" };
    const { data: escrow } = await context.supabase.from("pi_escrows").select("task_id").eq("id", row.escrow_id).maybeSingle();
    if (!escrow) return { ok: false, error: "task_not_found" };
    const remote = await piCall(`/payments/${encodeURIComponent(data.paymentId)}`, "GET");
    if (!remote.ok) return remote;
    const expected = { paymentId: data.paymentId, taskId: escrow.task_id, uid: row.pi_uid, amount: Number(row.amount) };
    // An SDK cancel callback alone is never sufficient evidence.
    if (!verifyPiPayment(remote.value, expected, "cancel")) return { ok: false, error: "verification_failed" };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.rpc("pi_escrow_settle", {
      _payment_id: data.paymentId, _payer_id: context.userId, _status: "cancelled", _txid: "",
    });
    return error ? { ok: false, error: ledgerError(error.message) } : { ok: true };
  });

export const getPiPayment = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { paymentId: string }) => z.object({ paymentId: paymentIdSchema }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: row } = await context.supabase.from("pi_escrow_payments")
      .select("payment_id,amount,status,txid,verified_at").eq("payment_id", data.paymentId).maybeSingle();
    return row ?? null;
  });

export const piPaymentsReady = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async (): Promise<{ ok: boolean }> => ({ ok: PI_CUSTODY_ENABLED && Boolean(process.env["PI_API_KEY"]) }));
export { checkPiAmount };
