import { describe, expect, it } from "vitest";
import { PI_API_BASE, PI_CUSTODY_ENABLED, PI_NETWORK, canReleaseEscrow, verifyPiPayment } from "@/lib/pi-verification";
import { PI_SANDBOX } from "@/lib/pi";
import { piUnitPrice } from "@/lib/payment-rules";

const expected = { paymentId: "payment-123", taskId: "11111111-1111-4111-8111-111111111111", uid: "pi-user-1", amount: 312.5, txid: "transaction-123" };
const payment = {
  identifier: expected.paymentId, user_uid: expected.uid, amount: 312.5,
  direction: "user_to_app", network: "Pi Testnet", metadata: { task_id: expected.taskId },
  status: { developer_approved: true, transaction_verified: true, developer_completed: true, cancelled: false, user_cancelled: false },
  transaction: { txid: expected.txid, verified: true },
};

describe("Pi launch safety", () => {
  it("keeps custody off until actual payouts and refunds can be verified", () => {
    expect(PI_CUSTODY_ENABLED).toBe(false);
  });
  it("keeps Testnet in both SDK and verified server network", () => {
    expect(PI_SANDBOX).toBe(true);
    expect(PI_NETWORK).toBe("Pi Testnet");
    expect(PI_API_BASE).toBe("https://api.minepi.com/v2");
    expect(verifyPiPayment({ ...payment, network: "Pi Network" }, expected, "completion")).toBeNull();
  });
  it("preserves every existing currency price without owner approval", () => {
    expect(["USD", "EUR", "GBP", "SAR", "AED", "EGP"].map(piUnitPrice)).toEqual([0.32, 0.3, 0.25, 1.2, 1.18, 16]);
  });
});

describe("server transaction verification", () => {
  it("accepts a fully verified Testnet incoming transfer", () => {
    expect(verifyPiPayment(payment, expected, "completion")?.transaction?.txid).toBe("transaction-123");
  });
  it("rejects client manipulation of the amount without rounding it away", () => {
    expect(verifyPiPayment({ ...payment, amount: 312.501 }, expected, "completion")).toBeNull();
  });
  it("rejects a payment belonging to another Pi identity", () => {
    expect(verifyPiPayment({ ...payment, user_uid: "other-user" }, expected, "approval")).toBeNull();
  });
  it("rejects replaying another task's payment identifier", () => {
    expect(verifyPiPayment({ ...payment, identifier: "another-payment" }, expected, "completion")).toBeNull();
    expect(verifyPiPayment({ ...payment, metadata: { task_id: "22222222-2222-4222-8222-222222222222" } }, expected, "completion")).toBeNull();
  });
  it("rejects an outgoing transfer presented as funding", () => {
    expect(verifyPiPayment({ ...payment, direction: "app_to_user" }, expected, "completion")).toBeNull();
  });
  it("rejects an unverified blockchain transaction", () => {
    expect(verifyPiPayment({ ...payment, transaction: { txid: expected.txid, verified: false } }, expected, "completion")).toBeNull();
    expect(verifyPiPayment({ ...payment, status: { ...payment.status, transaction_verified: false } }, expected, "completion")).toBeNull();
  });
  it("rejects a mismatched transaction ID", () => {
    expect(verifyPiPayment(payment, { ...expected, txid: "forged-transaction" }, "completion")).toBeNull();
  });
  it("does not settle funds until Pi reports server completion", () => {
    const incomplete = { ...payment, status: { ...payment.status, developer_completed: false } };
    expect(verifyPiPayment(incomplete, expected, "submitted")).not.toBeNull();
    expect(verifyPiPayment(incomplete, expected, "completion")).toBeNull();
  });
  it("never treats cancellation as a refund of money already transferred", () => {
    expect(verifyPiPayment({ ...payment, status: { ...payment.status, cancelled: true } }, expected, "cancel")).toBeNull();
  });
  it("requires remote cancellation evidence before freeing an unfunded payment", () => {
    const pending = { ...payment, transaction: null, status: { ...payment.status, developer_completed: false, transaction_verified: false } };
    expect(verifyPiPayment(pending, expected, "cancel")).toBeNull();
    expect(verifyPiPayment({ ...pending, status: { ...pending.status, user_cancelled: true } }, expected, "cancel")).not.toBeNull();
  });
});

describe("provider release rule", () => {
  const approved = { state: "held", taskStatus: "completed", posterConfirmed: true, hasOpenDispute: false };
  it("requires the poster's explicit confirmation", () => {
    expect(canReleaseEscrow({ ...approved, posterConfirmed: false })).toBe(false);
    expect(canReleaseEscrow(approved)).toBe(true);
  });
  it("does not release merely submitted work", () => {
    expect(canReleaseEscrow({ ...approved, taskStatus: "submitted" })).toBe(false);
  });
  it("freezes provider release during an open dispute", () => {
    expect(canReleaseEscrow({ ...approved, hasOpenDispute: true })).toBe(false);
  });
  it("never releases an estimate or a pending transfer", () => {
    expect(canReleaseEscrow({ ...approved, state: "quoted" })).toBe(false);
    expect(canReleaseEscrow({ ...approved, state: "funding" })).toBe(false);
  });
});