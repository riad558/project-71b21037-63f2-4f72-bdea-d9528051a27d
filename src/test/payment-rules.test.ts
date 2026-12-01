import { describe, expect, it } from "vitest";
import {
  canPayWithPi,
  checkPiAmount,
  hasPaidAlready,
  piAmountForBudget,
  piAmountForPayment,
  piAmountLabel,
  piPaymentMemo,
  piUnitPrice,
} from "@/lib/payment-rules";

describe("pi fixed rate", () => {
  it("prices one Pi at 0.32 USD", () => {
    expect(piUnitPrice("USD")).toBe(0.32);
  });

  it("converts a USD budget into the Pi amount it reserves", () => {
    expect(piAmountForBudget(100, "USD")).toBe(312.5);
    expect(piAmountForBudget("32", "USD")).toBe(100);
  });

  it("converts other currencies with their own fixed price", () => {
    expect(piAmountForBudget(100, "EGP")).toBe(6.25);
    expect(piAmountForBudget(1, "EUR")).toBe(3.33);
  });

  it("falls back to the USD price for an unknown currency", () => {
    expect(piAmountForBudget(100, "XXX")).toBe(312.5);
  });

  it("returns no Pi for a missing or non-positive budget", () => {
    expect(piAmountForBudget(0, "USD")).toBe(0);
    expect(piAmountForBudget(-5, "USD")).toBe(0);
    expect(piAmountForBudget("", "USD")).toBe(0);
  });

  it("labels a Pi amount without trailing zeros", () => {
    expect(piAmountLabel(312.5)).toBe("312.5 Pi");
    expect(piAmountLabel(100)).toBe("100 Pi");
    expect(piAmountLabel(6.25)).toBe("6.25 Pi");
  });
});

describe("pi payment amount rules", () => {
  it("accepts a normal amount", () => {
    expect(checkPiAmount("12.5")).toBe("ok");
    expect(checkPiAmount(1)).toBe("ok");
  });

  it("rejects an empty or non-numeric amount", () => {
    expect(checkPiAmount("")).toBe("empty");
    expect(checkPiAmount("   ")).toBe("empty");
    expect(checkPiAmount("abc")).toBe("notNumber");
  });

  it("rejects amounts below the minimum", () => {
    expect(checkPiAmount("0")).toBe("tooSmall");
    expect(checkPiAmount("0.001")).toBe("tooSmall");
    expect(checkPiAmount("-5")).toBe("tooSmall");
  });

  it("rejects amounts above the maximum", () => {
    expect(checkPiAmount("100000")).toBe("tooLarge");
    expect(checkPiAmount("999999")).toBe("tooLarge");
  });

  it("rounds the amount sent to two decimals", () => {
    expect(piAmountForPayment("12.567")).toBe(12.57);
    expect(piAmountForPayment("3")).toBe(3);
    expect(piAmountForPayment("0")).toBeNull();
    expect(piAmountForPayment("100000")).toBeNull();
  });
});

describe("pi payment eligibility", () => {
  it("needs a chosen provider", () => {
    expect(canPayWithPi({ provider_id: null, status: "open" })).toBe(false);
    expect(canPayWithPi({ provider_id: "p-1", status: "submitted" })).toBe(true);
  });

  it("blocks cancelled and disputed tasks", () => {
    expect(canPayWithPi({ provider_id: "p-1", status: "cancelled" })).toBe(false);
    expect(canPayWithPi({ provider_id: "p-1", status: "disputed" })).toBe(false);
    expect(canPayWithPi({ provider_id: "p-1", status: "completed" })).toBe(true);
  });

  it("counts only a paid payment as paid", () => {
    expect(hasPaidAlready([{ status: "pending" }, { status: "cancelled" }])).toBe(false);
    expect(hasPaidAlready([{ status: "paid" }])).toBe(true);
    expect(hasPaidAlready([])).toBe(false);
  });
});

describe("pi wallet memo", () => {
  it("collapses whitespace and keeps the task title", () => {
    expect(piPaymentMemo("  Build   a logo  ")).toBe("TAMORA: Build a logo");
  });

  it("falls back to 'task' for an empty title", () => {
    expect(piPaymentMemo("   ")).toBe("TAMORA: task");
  });

  it("caps the memo at 80 title characters", () => {
    expect(piPaymentMemo("x".repeat(200)).length).toBe("TAMORA: ".length + 80);
  });
});
