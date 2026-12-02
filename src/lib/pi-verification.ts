import { z } from "zod";

// Network selection is intentionally not driven by environment variables.
export const PI_NETWORK = "Pi Testnet" as const;
export const PI_API_BASE = "https://api.minepi.com/v2";
export const PI_CUSTODY_ENABLED = false;

export const piPaymentSchema = z.object({
  identifier: z.string().min(8).max(120),
  user_uid: z.string().min(1),
  amount: z.number().finite().positive(),
  direction: z.literal("user_to_app"),
  network: z.literal(PI_NETWORK),
  metadata: z.object({ task_id: z.string().uuid() }),
  status: z.object({
    developer_approved: z.boolean(),
    transaction_verified: z.boolean(),
    developer_completed: z.boolean(),
    cancelled: z.boolean(),
    user_cancelled: z.boolean(),
  }),
  transaction: z.object({ txid: z.string().min(8), verified: z.boolean() }).nullable(),
});

export type VerifiedPiPayment = z.infer<typeof piPaymentSchema>;

export function verifyPiPayment(
  value: unknown,
  expected: { paymentId: string; taskId: string; uid: string; amount: number; txid?: string },
  phase: "approval" | "submitted" | "completion" | "cancel",
): VerifiedPiPayment | null {
  const parsed = piPaymentSchema.safeParse(value);
  if (!parsed.success) return null;
  const p = parsed.data;
  if (p.identifier !== expected.paymentId || p.user_uid !== expected.uid ||
      p.metadata.task_id !== expected.taskId || p.amount !== expected.amount) return null;
  if (phase === "cancel") {
    return (p.status.cancelled || p.status.user_cancelled) && !p.transaction &&
      !p.status.transaction_verified && !p.status.developer_completed ? p : null;
  }
  if (p.status.cancelled || p.status.user_cancelled) return null;
  if ((phase === "submitted" || phase === "completion") && (!p.status.developer_approved ||
      !p.status.transaction_verified || (phase === "completion" && !p.status.developer_completed) ||
      !p.transaction?.verified || p.transaction.txid !== expected.txid)) return null;
  return p;
}

export function canReleaseEscrow(input: {
  state: string; taskStatus: string; posterConfirmed: boolean; hasOpenDispute: boolean;
}): boolean {
  return input.state === "held" && input.taskStatus === "completed" &&
    input.posterConfirmed && !input.hasOpenDispute;
}