import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Briefcase, ClipboardList, Plus, Send } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useI18n } from "@/lib/i18n";
import { MINI_PROFILE, TASK_WITH_PEOPLE, type Application, type MiniProfile, type NotificationRow, type TaskWithPeople } from "@/lib/api";
import { EmptyState, LoadingBlock, StatusBadge, UserAvatar } from "@/components/tamora/bits";
import type { DictKey } from "@/lib/i18n";
import type { ReactNode } from "react";

const TABS = ["posted", "working", "applications", "notifications"] as const;
type Tab = (typeof TABS)[number];

export const Route = createFileRoute("/_authenticated/dashboard")({
  validateSearch: (s: Record<string, unknown>): { tab?: Tab | undefined } => ({
    tab: TABS.includes(s["tab"] as Tab) ? (s["tab"] as Tab) : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Dashboard — TAMORA" },
      { name: "description", content: "Your posted tasks, active work, proposals and notifications on TAMORA." },
      { property: "og:title", content: "Dashboard — TAMORA" },
      { property: "og:description", content: "Your tasks, work and notifications on TAMORA." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DashboardPage,
});

type AppWithTask = Application & { task: TaskWithPeople | null };
type NotifWithMeta = NotificationRow & { actor: MiniProfile | null; task: { id: string; title: string } | null };

function DashboardPage() {
  const { t } = useI18n();
  const { user, profile } = useAuth();
  const { tab = "posted" } = Route.useSearch();
  const navigate = useNavigate({ from: "/dashboard" });
  const uid = user?.id;

  const { data, isLoading } = useQuery({
    queryKey: ["dashboard", uid],
    enabled: !!uid,
    queryFn: async () => {
      const [posted, working, apps] = await Promise.all([
        supabase.from("tasks").select(TASK_WITH_PEOPLE).eq("poster_id", uid!).order("updated_at", { ascending: false }),
        supabase.from("tasks").select(TASK_WITH_PEOPLE).eq("provider_id", uid!).order("updated_at", { ascending: false }),
        supabase
          .from("applications")
          .select(`*, task:tasks(${TASK_WITH_PEOPLE})`)
          .eq("provider_id", uid!)
          .order("created_at", { ascending: false }),
      ]);
      return {
        posted: (posted.data ?? []) as unknown as TaskWithPeople[],
        working: (working.data ?? []) as unknown as TaskWithPeople[],
        apps: (apps.data ?? []) as unknown as AppWithTask[],
      };
    },
  });

  const posted = data?.posted ?? [];
  const working = data?.working ?? [];
  const active = [...posted, ...working].filter((x) => ["in_progress", "submitted", "disputed"].includes(x.status)).length;
  const completed = [...posted, ...working].filter((x) => x.status === "completed").length;
  const needsAction = [
    ...posted.filter((x) => x.status === "submitted"),
    ...working.filter((x) => x.status === "in_progress"),
  ];

  return (
    <div className="container-page py-10">
      <div className="flex flex-col gap-4 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">{t("dash.title")}</p>
          <h1 className="mt-1 text-3xl font-bold sm:text-4xl">{t("dash.hello", { name: profile?.display_name ?? "" })}</h1>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline">
            <Link to="/tasks">{t("nav.browse")}</Link>
          </Button>
          <Button asChild variant="highlight">
            <Link to="/post">
              <Plus /> {t("nav.post")}
            </Link>
          </Button>
        </div>
      </div>

      <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat label={t("dash.statActive")} value={active} />
        <Stat label={t("dash.statCompleted")} value={completed} />
        <Stat label={t("dash.posted")} value={posted.length} className="hidden sm:block" />
      </div>

      {needsAction.length ? (
        <div className="mb-8 rounded-2xl border border-highlight/50 bg-highlight-soft p-5">
          <h2 className="font-bold">{t("dash.needsAction")}</h2>
          <ul className="mt-3 space-y-2">
            {needsAction.map((task) => (
              <li key={task.id}>
                <Link
                  to="/workspace/$taskId"
                  params={{ taskId: task.id }}
                  className="flex items-center justify-between gap-3 rounded-xl bg-card px-4 py-3 text-sm hover:shadow-card"
                >
                  <span className="truncate font-medium">{task.title}</span>
                  <StatusBadge status={task.status} />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <Tabs value={tab} onValueChange={(v) => navigate({ search: { tab: v as Tab } })}>
        <TabsList className="h-auto w-full flex-wrap justify-start gap-1 bg-secondary p-1 sm:w-auto">
          <TabsTrigger value="posted"><ClipboardList className="size-4" /> {t("dash.posted")}</TabsTrigger>
          <TabsTrigger value="working"><Briefcase className="size-4" /> {t("dash.working")}</TabsTrigger>
          <TabsTrigger value="applications"><Send className="size-4" /> {t("dash.applications")}</TabsTrigger>
          <TabsTrigger value="notifications"><Bell className="size-4" /> {t("dash.notifications")}</TabsTrigger>
        </TabsList>
        <div className="mt-6">
          {isLoading ? (
            <LoadingBlock />
          ) : (
            <>
              <TabsContent value="posted">
                <TaskRows tasks={posted} empty={t("dash.emptyPosted")} cta={<Button asChild variant="highlight"><Link to="/post">{t("nav.post")}</Link></Button>} />
              </TabsContent>
              <TabsContent value="working">
                <TaskRows tasks={working} empty={t("dash.emptyWorking")} cta={<Button asChild><Link to="/tasks">{t("nav.browse")}</Link></Button>} />
              </TabsContent>
              <TabsContent value="applications">
                <AppRows apps={data?.apps ?? []} />
              </TabsContent>
            </>
          )}
          <TabsContent value="notifications">
            <Notifications />
          </TabsContent>
        </div>
      </Tabs>
    </div>
  );
}

function Stat({ label, value, className }: { label: string; value: number; className?: string | undefined }) {
  return (
    <div className={`rounded-2xl border bg-card p-5 shadow-card ${className ?? ""}`}>
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-3xl font-bold tabular">{value}</p>
    </div>
  );
}

function TaskRows({ tasks, empty, cta }: { tasks: TaskWithPeople[]; empty: string; cta: ReactNode }) {
  const { t, formatMoney, formatRelative } = useI18n();
  if (!tasks.length) return <EmptyState title={empty} action={cta} />;
  return (
    <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-card">
      {tasks.map((task) => {
        const inWorkspace = !["open", "cancelled"].includes(task.status);
        const other = task.provider ?? task.poster;
        return (
          <li key={task.id}>
            <Link
              to={inWorkspace ? "/workspace/$taskId" : "/tasks/$taskId"}
              params={{ taskId: task.id }}
              className="flex flex-col gap-2 px-5 py-4 hover:bg-secondary/60 sm:flex-row sm:items-center sm:gap-4"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{task.title}</p>
                <p className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                  {other && inWorkspace ? (
                    <>
                      <UserAvatar name={other.display_name} url={other.avatar_url} className="size-5 text-[9px]" />
                      {other.display_name} ·
                    </>
                  ) : null}
                  {formatRelative(task.updated_at)}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-display font-bold tabular">{formatMoney(task.budget, task.currency)}</span>
                <StatusBadge status={task.status} />
                {inWorkspace ? <span className="hidden text-xs font-semibold text-primary sm:inline">{t("ws.title")} →</span> : null}
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function AppRows({ apps }: { apps: AppWithTask[] }) {
  const { t, formatRelative } = useI18n();
  if (!apps.length)
    return <EmptyState title={t("dash.emptyApps")} action={<Button asChild><Link to="/tasks">{t("nav.browse")}</Link></Button>} />;
  return (
    <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-card">
      {apps.map((app) => (
        <li key={app.id}>
          <Link to="/tasks/$taskId" params={{ taskId: app.task_id }} className="flex items-center gap-4 px-5 py-4 hover:bg-secondary/60">
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{app.task?.title}</p>
              <p className="text-xs text-muted-foreground">{formatRelative(app.created_at)}</p>
            </div>
            <Badge variant={app.status === "accepted" ? "success" : app.status === "pending" ? "info" : "muted"}>{t(`app.${app.status}`)}</Badge>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Notifications() {
  const { t, formatRelative } = useI18n();
  const { user } = useAuth();
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["notifications", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("notifications")
        .select(`*, actor:profiles!notifications_actor_id_fkey(${MINI_PROFILE}), task:tasks(id, title)`)
        .eq("user_id", user!.id)
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data as unknown as NotifWithMeta[];
    },
  });

  async function markAll() {
    await supabase.from("notifications").update({ read: true }).eq("user_id", user!.id).eq("read", false);
    qc.invalidateQueries({ queryKey: ["notifications"] });
    qc.invalidateQueries({ queryKey: ["notifications-unread"] });
  }

  async function open(n: NotifWithMeta) {
    if (!n.read) {
      await supabase.from("notifications").update({ read: true }).eq("id", n.id);
      qc.invalidateQueries({ queryKey: ["notifications-unread"] });
      qc.invalidateQueries({ queryKey: ["notifications"] });
    }
  }

  if (isLoading) return <LoadingBlock />;
  if (!data?.length) return <EmptyState icon={<Bell className="size-5" />} title={t("dash.emptyNotif")} />;
  const hasUnread = data.some((n) => !n.read);

  return (
    <div>
      {hasUnread ? (
        <div className="mb-3 flex justify-end">
          <Button variant="ghost" size="sm" onClick={markAll}>
            {t("dash.markAllRead")}
          </Button>
        </div>
      ) : null}
      <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-card">
        {data.map((n) => {
          const key = `notif.${n.kind}` as DictKey;
          const text = t(key, { actor: n.actor?.display_name ?? t("common.anonymous"), task: n.task?.title ?? "" });
          const toWorkspace = n.kind !== "new_application";
          return (
            <li key={n.id}>
              {n.task_id ? (
                <Link
                  to={toWorkspace ? "/workspace/$taskId" : "/tasks/$taskId"}
                  params={{ taskId: n.task_id }}
                  onClick={() => open(n)}
                  className={`flex items-start gap-3 px-5 py-4 hover:bg-secondary/60 ${n.read ? "" : "bg-primary-soft/60"}`}
                >
                  <UserAvatar name={n.actor?.display_name} url={n.actor?.avatar_url} className="size-8" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm">{text}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{formatRelative(n.created_at)}</p>
                  </div>
                  {!n.read ? <span className="mt-2 size-2 shrink-0 rounded-full bg-primary" /> : null}
                </Link>
              ) : (
                <div className="px-5 py-4 text-sm">{text}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
