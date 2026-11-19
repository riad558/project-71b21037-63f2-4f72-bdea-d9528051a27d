import { Link } from "@tanstack/react-router";
import { CalendarDays } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import type { TaskWithPeople } from "@/lib/api";
import { isCategory } from "@/lib/categories";
import { StatusBadge, UserAvatar } from "./bits";

export function TaskCard({ task, showStatus = false }: { task: TaskWithPeople; showStatus?: boolean }) {
  const { t, formatMoney, formatDate, formatRelative } = useI18n();
  return (
    <Link
      to="/tasks/$taskId"
      params={{ taskId: task.id }}
      className="group flex h-full flex-col gap-4 rounded-2xl border bg-card p-5 shadow-card transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-semibold text-primary">
          {isCategory(task.category) ? t(`cat.${task.category}`) : task.category}
        </span>
        {showStatus ? <StatusBadge status={task.status} /> : null}
      </div>
      <div className="flex-1">
        <h3 className="line-clamp-2 text-lg font-bold leading-snug group-hover:text-primary">{task.title}</h3>
        <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{task.description}</p>
      </div>
      <div className="flex items-end justify-between gap-3 border-t pt-4">
        <div className="flex min-w-0 items-center gap-2">
          <UserAvatar name={task.poster?.display_name} url={task.poster?.avatar_url} className="size-7" />
          <div className="min-w-0 text-xs">
            <p className="truncate font-medium">{task.poster?.display_name || t("common.anonymous")}</p>
            <p className="text-muted-foreground">{formatRelative(task.created_at)}</p>
          </div>
        </div>
        <div className="text-end">
          <p className="font-display text-lg font-bold tabular">{formatMoney(task.budget, task.currency)}</p>
          <p className="inline-flex items-center gap-1 text-xs text-muted-foreground">
            <CalendarDays className="size-3" />
            {task.deadline ? formatDate(task.deadline) : t("common.noDeadline")}
          </p>
        </div>
      </div>
    </Link>
  );
}
