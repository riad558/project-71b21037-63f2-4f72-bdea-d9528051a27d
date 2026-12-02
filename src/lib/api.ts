import type { Database } from "@/integrations/supabase/types";

export type Tables<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"];
export type Profile = Tables<"profiles">;
export type Task = Tables<"tasks">;
export type Application = Tables<"applications">;
export type Submission = Tables<"submissions">;
export type Review = Tables<"reviews">;
export type Report = Tables<"reports">;
export type Dispute = Tables<"disputes">;
export type DisputeEntry = Tables<"dispute_entries">;
export type Message = Tables<"task_messages">;
export type NotificationRow = Tables<"notifications">;
export type PiPayment = Tables<"pi_payments">;
export type PiEscrow = Tables<"pi_escrows">;
export type PiEscrowEvent = Tables<"pi_escrow_events">;
export type TaskStatus = Database["public"]["Enums"]["task_status"];
export type AccountStatus = Database["public"]["Enums"]["account_status"];
export type DisputeStatus = Database["public"]["Enums"]["dispute_status"];
export type ReportStatus = Database["public"]["Enums"]["report_status"];

export type MiniProfile = Pick<Profile, "id" | "display_name" | "avatar_url" | "headline">;

export const MINI_PROFILE = "id, display_name, avatar_url, headline";
export const TASK_WITH_PEOPLE = `*, poster:profiles!tasks_poster_id_fkey(${MINI_PROFILE}), provider:profiles!tasks_provider_id_fkey(${MINI_PROFILE})`;

export type TaskWithPeople = Task & { poster: MiniProfile | null; provider: MiniProfile | null };

export function errorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === "object" && "message" in err && typeof (err as { message: unknown }).message === "string") {
    const msg = (err as { message: string }).message;
    if (/row-level security|permission denied/i.test(msg)) return fallback;
    return msg;
  }
  return fallback;
}

export function averageRating(reviews: Pick<Review, "rating">[]): number {
  if (!reviews.length) return 0;
  return reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
}

export function isSafeUrl(value: string | null | undefined): value is string {
  if (!value) return false;
  try {
    const u = new URL(value);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}
