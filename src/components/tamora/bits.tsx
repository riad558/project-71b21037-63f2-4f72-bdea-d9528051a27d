import { Star } from "lucide-react";
import type { ReactNode } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/lib/i18n";
import type { DisputeStatus, TaskStatus } from "@/lib/api";
import { cn } from "@/lib/utils";

const STATUS_VARIANT: Record<TaskStatus, "info" | "warning" | "highlight" | "success" | "danger" | "muted"> = {
  open: "info",
  in_progress: "warning",
  submitted: "highlight",
  completed: "success",
  disputed: "danger",
  cancelled: "muted",
};

export function StatusBadge({ status, className }: { status: TaskStatus; className?: string | undefined }) {
  const { t } = useI18n();
  return (
    <Badge variant={STATUS_VARIANT[status]} className={className}>
      {t(`status.${status}`)}
    </Badge>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-display text-lg font-extrabold tracking-tight", className)}>
      <span aria-hidden className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
          <path d="M5 7h14M12 7v12" />
          <circle cx="18.5" cy="17.5" r="2" fill="currentColor" stroke="none" className="text-highlight" />
        </svg>
      </span>
      <span dir="ltr">TAMORA</span>
    </span>
  );
}

export function UserAvatar({
  name,
  url,
  className,
}: {
  name?: string | null | undefined;
  url?: string | null | undefined;
  className?: string | undefined;
}) {
  const initials = (name ?? "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
  return (
    <Avatar className={cn("size-9", className)}>
      {url ? <AvatarImage src={url} alt="" /> : null}
      <AvatarFallback className="bg-primary-soft font-semibold text-accent-foreground">{initials || "?"}</AvatarFallback>
    </Avatar>
  );
}

export function Stars({ value, size = "sm" }: { value: number; size?: "sm" | "md" }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${value.toFixed(1)} / 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          className={cn(
            size === "sm" ? "size-3.5" : "size-5",
            i <= Math.round(value) ? "fill-highlight text-highlight" : "fill-muted text-muted",
          )}
        />
      ))}
    </span>
  );
}

export function StarInput({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((i) => (
        <button
          key={i}
          type="button"
          role="radio"
          aria-checked={value === i}
          aria-label={`${i}`}
          onClick={() => onChange(i)}
          className="rounded-md p-1 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Star className={cn("size-7", i <= value ? "fill-highlight text-highlight" : "fill-muted text-border")} />
        </button>
      ))}
    </div>
  );
}

export function EmptyState({ icon, title, action }: { icon?: ReactNode; title: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed bg-card/50 px-6 py-12 text-center">
      {icon ? <div className="grid size-12 place-items-center rounded-full bg-primary-soft text-primary">{icon}</div> : null}
      <p className="max-w-sm text-sm text-muted-foreground">{title}</p>
      {action}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 pb-6 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-3xl font-bold sm:text-4xl">{title}</h1>
        {subtitle ? <p className="mt-2 text-muted-foreground">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

export function LoadingBlock() {
  const { t } = useI18n();
  return (
    <div className="flex items-center justify-center py-16 text-sm text-muted-foreground" role="status">
      <span className="me-2 size-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      {t("common.loading")}
    </div>
  );
}

const DISPUTE_VARIANT = { open: "danger", under_review: "warning", resolved: "success", closed: "muted" } as const;

export function DisputeStatusBadge({ status }: { status: DisputeStatus }) {
  const { t } = useI18n();
  return <Badge variant={DISPUTE_VARIANT[status]}>{t(`dispute.status.${status}`)}</Badge>;
}
