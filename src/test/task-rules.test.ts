import { describe, expect, it } from "vitest";
import { validateTaskInput } from "@/lib/task-rules";

const today = new Date("2026-11-20T10:00:00Z");
const valid = {
  title: "Translate a product guide",
  description: "Translate a five page product guide from English to Arabic.",
  category: "translation",
  budget: "120",
  deadline: "2026-12-01",
};

describe("task posting rules", () => {
  it("accepts a complete task", () => {
    expect(validateTaskInput(valid, today)).toEqual({});
  });
  it("requires a title of at least 5 characters", () => {
    expect(validateTaskInput({ ...valid, title: "Hey" }, today).title).toBe("post.errTitle");
  });
  it("requires a description of at least 20 characters", () => {
    expect(validateTaskInput({ ...valid, description: "Too short" }, today).description).toBe("post.errDesc");
  });
  it("requires a budget greater than zero", () => {
    expect(validateTaskInput({ ...valid, budget: "0" }, today).budget).toBe("post.errBudget");
  });
  it("requires a known category", () => {
    expect(validateTaskInput({ ...valid, category: "" }, today).category).toBe("post.errCategory");
  });
  it("rejects a deadline in the past", () => {
    expect(validateTaskInput({ ...valid, deadline: "2026-11-19" }, today).deadline).toBe("post.errDeadline");
  });
});
