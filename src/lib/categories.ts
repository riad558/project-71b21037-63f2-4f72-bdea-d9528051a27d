export const CATEGORY_GROUPS = [
  { key: "digital", categories: ["design", "writing", "translation", "development", "marketing", "video", "data"] },
  { key: "professional", categories: ["consulting", "legal", "tutoring"] },
  { key: "everyday", categories: ["home", "errands", "other"] },
] as const;

export type CategoryGroupKey = (typeof CATEGORY_GROUPS)[number]["key"];
export type CategoryKey = (typeof CATEGORY_GROUPS)[number]["categories"][number];

export const CATEGORIES: CategoryKey[] = CATEGORY_GROUPS.flatMap((g) => [...g.categories]);

export function isCategory(value: unknown): value is CategoryKey {
  return typeof value === "string" && (CATEGORIES as string[]).includes(value);
}

export const CURRENCIES = ["USD", "EUR", "GBP", "SAR", "AED", "EGP"] as const;
