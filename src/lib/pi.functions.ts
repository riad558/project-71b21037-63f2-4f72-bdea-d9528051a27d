import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { checkPiAmount, piAmountForPayment } from "./payment-rules";

/**
 * Server side of the Pi payment flow.
 *
 * The Pi Browser hands the app a payment id and a transaction id; only the
 * server holds the app's Pi API key, so approval and completion happen here.
 * The ledger row itself is written by the SECURITY DEFINER database functions,
 * so the client can never mark a payment as paid on its own.
 */

export type PiPaymentError =
  | "not_configured"
  | "bad_amount"
  | "bad_payment_id"
  | "task_not_found"
  | "not_poster"
  | "no_provider"
  | "task_not_payable"
  | "already_paid"
  | "payment_exists"
  | "payment_not_found"
  | "not_payer"
  | "pi_api_error"
  | "network";

export type PiPaymentResult = { ok: true } | { ok: false; error: PiPaymentError };

const MAINNET_BASE = "https://api.minepi.com/v2";
const TESTNET_BASE = "https://api-testnet.minepi.com/v2";

function piConfig(): { key: string | null; base: string } {
  const key = process.env["PI_API_KEY"] ?? null;
  const configured = process.env["PI_API_BASE"];
  const base = configured ?? (process.env["PI_NETWORK"] === "mainnet" ? MAINNET_BASE : TESTNET_BASE);
  return { key, base };
}

type PiCall = { ok: true } | { ok: false; error: PiPaymentError };

async function piCall(path: string, method: "GET" | "POST", body?: unknown): Promise<PiCall> {
  const { key, base } = piConfig();
  if (!key) return { ok: false, error: "not_configured" };

  try {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: {
        Authorization: `Key ${key}`,
        "Content-Type": "application/json",
      },
      body: body === undefined ? null : JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      console.error(`[pi] ${method} ${path} failed with status ${res.status}`);
      return { ok: false, error: "pi_api_error" };
    }
    await res.json().catch(() => ({}));
    return { ok: true };
  } catch (error) {
    console.error(`[pi] ${method} ${path} threw`, error);
    return { ok: false, error: "network" };
  }
}

function ledgerError(message: string): PiPaymentError {
  const known: PiPaymentError[] = [
    "bad_amount",
    "bad_payment_id",
    "task_not_found",
    "not_poster",
    "no_provider",
    "task_not_payable",
    "already_paid",
    "payment_exists",
    "payment_not_found",
    "not_payer",
  ];
  const hit = known.find((code) => message.includes(code));
  return hit ?? "pi_api_error";
}

const paymentIdSchema = z.string().min(8).max(120);

/** Record the payment in the ledger and tell Pi the app accepts it. */
export const beginPiPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { taskId: string; paymentId: string; amount: number | string }) =>
    z
      .object({
        taskId: z.string().uuid(),
        paymentId: paymentIdSchema,
        amount: z.union([z.number(), z.string()]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<PiPaymentResult> => {
    const amount = piAmountForPayment(data.amount);
    if (amount === null) return { ok: false, error: "bad_amount" };

    const { error } = await context.supabase.rpc("pi_payment_begin", {
      _task_id: data.taskId,
      _payment_id: data.paymentId,
      _amount: amount,
    });
    if (error) return { ok: false, error: ledgerError(error.message) };

    return await piCall(`/payments/${encodeURIComponent(data.paymentId)}/approve`, "POST");
  });

/** Confirm the blockchain transaction with Pi and mark the ledger row paid. */
export const completePiPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { paymentId: string; txid: string }) =>
    z.object({ paymentId: paymentIdSchema, txid: z.string().min(8).max(200) }).parse(input),
  )
  .handler(async ({ data, context }): Promise<PiPaymentResult> => {
    const result = await piCall(`/payments/${encodeURIComponent(data.paymentId)}/complete`, "POST", {
      txid: data.txid,
    });

    const { error } = await context.supabase.rpc("pi_payment_settle", {
      _payment_id: data.paymentId,
      _status: result.ok ? "paid" : "failed",
      _txid: result.ok ? data.txid : "",
      _note: result.ok ? "" : result.error,
    });
    if (error) return { ok: false, error: ledgerError(error.message) };

    return result;
  });

/** Drop a payment the Pioneer walked away from. */
export const cancelPiPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { paymentId: string; reason?: string }) =>
    z.object({ paymentId: paymentIdSchema, reason: z.string().max(200).optional() }).parse(input),
  )
  .handler(async ({ data, context }): Promise<PiPaymentResult> => {
    const result = await piCall(`/payments/${encodeURIComponent(data.paymentId)}/cancel`, "POST", {
      reason: data.reason ?? "user_cancelled",
    });

    const { error } = await context.supabase.rpc("pi_payment_settle", {
      _payment_id: data.paymentId,
      _status: "cancelled",
      _txid: "",
      _note: data.reason ?? "",
    });
    if (error) return { ok: false, error: ledgerError(error.message) };

    return result;
  });

/** Read one payment back so the UI can show its real state. */
export const getPiPayment = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { paymentId: string }) =>
    z.object({ paymentId: paymentIdSchema }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: row } = await context.supabase
      .from("pi_payments")
      .select("id, task_id, payer_id, payee_id, amount, currency, status, txid, created_at")
      .eq("payment_id", data.paymentId)
      .maybeSingle();
    return row ?? null;
  });

/** Whether the app can talk to Pi at all — used to explain a disabled button. */
export const piPaymentsReady = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async (): Promise<{ ok: boolean }> => ({ ok: Boolean(process.env["PI_API_KEY"]) }));

export { checkPiAmount };
