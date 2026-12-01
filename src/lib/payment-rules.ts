/**
 * Pure payment rules for Pi payments. No browser or database access here, so
 * the rules stay testable and are reused by the dialog and the server function.
 */

export const PI_MIN_AMOUNT = 0.01;
export const PI_MAX_AMOUNT = 99999;

/**
 * The app's fixed Pi price list: what one Pi costs in each supported currency.
 * 1 Pi = 0.32 USD is the anchor; the rest are the app's own fixed prices and
 * are meant to be edited here, in one place, by the owner.
 */
export const PI_PRICE: Record<string, number> = {
  USD: 0.32,
  EUR: 0.3,
  GBP: 0.25,
  SAR: 1.2,
  AED: 1.18,
  EGP: 16,
};

export const PI_PRICE_FALLBACK_CURRENCY = "USD";

/** What one Pi costs in the given currency. */
export function piUnitPrice(currency: string): number {
  return PI_PRICE[currency] ?? PI_PRICE[PI_PRICE_FALLBACK_CURRENCY] ?? 0.32;
}

/** Convert a task budget into the Pi amount it reserves, rounded to 2 decimals. */
export function piAmountForBudget(budget: number | string, currency: string): number {
  const value = Number(budget);
  if (!Number.isFinite(value) || value <= 0) return 0;
  const price = piUnitPrice(currency);
  if (price <= 0) return 0;
  return Math.round((value / price) * 100) / 100;
}

export type PiAmountIssue = "ok" | "empty" | "notNumber" | "tooSmall" | "tooLarge";

/** Validate a user-typed Pi amount. */
export function checkPiAmount(raw: string | number | null | undefined): PiAmountIssue {
  const text = String(raw ?? "").trim();
  if (!text) return "empty";
  const value = Number(text);
  if (!Number.isFinite(value)) return "notNumber";
  if (value < PI_MIN_AMOUNT) return "tooSmall";
  if (value > PI_MAX_AMOUNT) return "tooLarge";
  return "ok";
}

/** The amount to actually send, rounded to 2 decimals, or `null` when invalid. */
export function piAmountForPayment(raw: string | number | null | undefined): number | null {
  if (checkPiAmount(raw) !== "ok") return null;
  return Math.round(Number(raw) * 100) / 100;
}

/** Display form of a Pi amount, e.g. `12.5 Pi` — at most two decimals, no trailing zeros. */
export function piAmountLabel(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  return `${Number.isInteger(rounded) ? rounded.toFixed(0) : String(rounded)} Pi`;
}

/** The memo shown in the Pioneer's wallet. Kept short and on one line. */
export function piPaymentMemo(title: string): string {
  const clean = title.replace(/\s+/g, " ").trim().slice(0, 80);
  return `TAMORA: ${clean || "task"}`;
}

/** Only a task with a chosen provider, that isn't cancelled or disputed, can be paid for. */
export function canPayWithPi(task: { provider_id: string | null; status: string }): boolean {
  return !!task.provider_id && !["cancelled", "disputed"].includes(task.status);
}

/** A task counts as paid once one of its payments reached the `paid` state. */
export function hasPaidAlready(payments: { status: string }[]): boolean {
  return payments.some((p) => p.status === "paid");
}
