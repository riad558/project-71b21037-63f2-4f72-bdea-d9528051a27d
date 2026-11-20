import { isCategory } from "./categories";
import type { DictKey } from "./i18n-dict";

export type TaskInput = { title: string; description: string; category: string; budget: string; deadline: string };

/** Returns a map of field -> translation key for every rule the input breaks. */
export function validateTaskInput(input: TaskInput, today: Date): Partial<Record<keyof TaskInput, DictKey>> {
  const issues: Partial<Record<keyof TaskInput, DictKey>> = {};
  const title = input.title.trim();
  if (title.length < 5 || title.length > 140) issues.title = "post.errTitle";
  if (input.description.trim().length < 20) issues.description = "post.errDesc";
  if (!isCategory(input.category)) issues.category = "post.errCategory";
  const budget = Number(input.budget);
  if (!input.budget || !Number.isFinite(budget) || budget <= 0) issues.budget = "post.errBudget";
  if (input.deadline) {
    const todayStr = today.toISOString().slice(0, 10);
    if (input.deadline < todayStr) issues.deadline = "post.errDeadline";
  }
  return issues;
}
