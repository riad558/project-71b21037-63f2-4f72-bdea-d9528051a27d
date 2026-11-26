import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ClipboardList, Flag, LayoutGrid, Scale, Search, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useI18n } from "@/lib/i18n";
import {
  errorMessage,
  MINI_PROFILE,
  TASK_WITH_PEOPLE,
  type AccountStatus,
  type Dispute,
  type MiniProfile,
  type Profile,
  type Report,
  type ReportStatus,
  type TaskWithPeople,
} from "@/lib/api";
import { DisputeStatusBadge, EmptyState, LoadingBlock, PageHeader, StatusBadge, UserAvatar } from "@/components/tamora/bits";

const TABS = ["overview", "users", "reports", "disputes", "tasks"] as const;
type Tab = (typeof TABS)[number];

export const Route = createFileRoute("/_authenticated/admin")({
  validateSearch: (s: Record<string, unknown>): { tab?: Tab | undefined } => ({ tab: TABS.includes(s["tab"] as Tab) ? (s["tab"] as Tab) : undefined }),
  beforeLoad: async ({ context }) => {
    const { data } = await supabase.from("user_roles").select("role").eq("user_id", context.user.id).eq("role", "admin").maybeSingle();
    if (!data) throw redirect({ to: "/dashboard" });
  },
  head: () => ({
    meta: [
      { title: "Admin dashboard — TAMORA" },
      { name: "description", content: "Moderate users, reports, disputes and listings on TAMORA." },
      { property: "og:title", content: "Admin dashboard — TAMORA" },
      { property: "og:description", content: "TAMORA moderation dashboard." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminPage,
});

type ReportRow = Report & { reporter: MiniProfile | null; target_user: MiniProfile | null; target_task: { id: string; title: string } | null };
type DisputeRow = Dispute & { task: { id: string; title: string } | null; opener: MiniProfile | null };

function useAdminData() {
  return useQuery({
    queryKey: ["admin"],
    queryFn: async () => {
      const [profiles, roles, reports, disputes, tasks] = await Promise.all([
        supabase.from("profiles").select("*").order("created_at", { ascending: false }).limit(1000),
        supabase.from("user_roles").select("user_id, role").eq("role", "admin"),
        supabase
          .from("reports")
          .select(
            `*, reporter:profiles!reports_reporter_id_fkey(${MINI_PROFILE}), target_user:profiles!reports_target_user_id_fkey(${MINI_PROFILE}), target_task:tasks(id, title)`,
          )
          .order("created_at", { ascending: false })
          .limit(500),
        supabase
          .from("disputes")
          .select(`*, task:tasks(id, title), opener:profiles!disputes_opened_by_fkey(${MINI_PROFILE})`)
          .order("updated_at", { ascending: false })
          .limit(500),
        supabase.from("tasks").select(TASK_WITH_PEOPLE).order("created_at", { ascending: false }).limit(500),
      ]);
      return {
        profiles: (profiles.data ?? []) as Profile[],
        admins: new Set((roles.data ?? []).map((r) => r.user_id)),
        reports: (reports.data ?? []) as unknown as ReportRow[],
        disputes: (disputes.data ?? []) as unknown as DisputeRow[],
        tasks: (tasks.data ?? []) as unknown as TaskWithPeople[],
      };
    },
  });
}

function AdminPage() {
  const { t } = useI18n();
  const { tab = "overview" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data, isLoading } = useAdminData();

  const openReports = data?.reports.filter((r) => r.status === "open" || r.status === "reviewing") ?? [];
  const activeDisputes = data?.disputes.filter((d) => d.status === "open" || d.status === "under_review") ?? [];

  return (
    <div className="container-page py-10">
      <PageHeader title={t("admin.title")} subtitle={t("admin.subtitle")} />
      <Tabs value={tab} onValueChange={(v) => navigate({ search: { tab: v as Tab } })}>
        <TabsList className="h-auto w-full flex-wrap justify-start gap-1 bg-secondary p-1 sm:w-auto">
          <TabsTrigger value="overview"><LayoutGrid className="size-4" /> {t("admin.overview")}</TabsTrigger>
          <TabsTrigger value="users"><Users className="size-4" /> {t("admin.users")}</TabsTrigger>
          <TabsTrigger value="reports">
            <Flag className="size-4" /> {t("admin.reports")}
            {openReports.length ? <Badge variant="danger" className="ms-1 px-1.5">{openReports.length}</Badge> : null}
          </TabsTrigger>
          <TabsTrigger value="disputes">
            <Scale className="size-4" /> {t("admin.disputes")}
            {activeDisputes.length ? <Badge variant="danger" className="ms-1 px-1.5">{activeDisputes.length}</Badge> : null}
          </TabsTrigger>
          <TabsTrigger value="tasks"><ClipboardList className="size-4" /> {t("admin.tasks")}</TabsTrigger>
        </TabsList>
        <div className="mt-6">
          {isLoading || !data ? (
            <LoadingBlock />
          ) : (
            <>
              <TabsContent value="overview"><Overview data={data} openReports={openReports.length} activeDisputes={activeDisputes.length} /></TabsContent>
              <TabsContent value="users"><UsersTab profiles={data.profiles} admins={data.admins} reports={data.reports} /></TabsContent>
              <TabsContent value="reports"><ReportsTab reports={data.reports} /></TabsContent>
              <TabsContent value="disputes"><DisputesTab disputes={data.disputes} /></TabsContent>
              <TabsContent value="tasks"><TasksTab tasks={data.tasks} /></TabsContent>
            </>
          )}
        </div>
      </Tabs>
    </div>
  );
}

type AdminData = NonNullable<ReturnType<typeof useAdminData>["data"]>;

function Overview({ data, openReports, activeDisputes }: { data: AdminData; openReports: number; activeDisputes: number }) {
  const { t } = useI18n();
  const limited = data.profiles.filter((p) => p.status !== "active").length;
  const flagged = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of data.reports) if (r.target_user_id && r.status !== "dismissed") counts.set(r.target_user_id, (counts.get(r.target_user_id) ?? 0) + 1);
    return [...counts.entries()]
      .filter(([, n]) => n >= 2)
      .sort((a, b) => b[1] - a[1])
      .map(([id, n]) => ({ profile: data.profiles.find((p) => p.id === id), n }))
      .filter((x) => x.profile);
  }, [data]);

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <AdminStat label={t("admin.statUsers")} value={data.profiles.length} />
        <AdminStat label={t("admin.statTasks")} value={data.tasks.length} />
        <AdminStat label={t("admin.statOpenReports")} value={openReports} alert={openReports > 0} />
        <AdminStat label={t("admin.statActiveDisputes")} value={activeDisputes} alert={activeDisputes > 0} />
        <AdminStat label={t("admin.statSuspended")} value={limited} />
      </div>
      <section className="rounded-3xl border bg-card p-6 shadow-card">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <AlertTriangle className="size-5 text-warning" /> {t("admin.flagged")}
        </h2>
        {!flagged.length ? (
          <p className="mt-3 text-sm text-muted-foreground">{t("admin.noFlagged")}</p>
        ) : (
          <ul className="mt-4 divide-y">
            {flagged.map(({ profile, n }) => (
              <li key={profile!.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <Link to="/u/$userId" params={{ userId: profile!.id }} className="flex items-center gap-3">
                  <UserAvatar name={profile!.display_name} url={profile!.avatar_url} />
                  <span className="font-semibold">{profile!.display_name}</span>
                  <AccountBadge status={profile!.status} />
                </Link>
                <div className="flex items-center gap-2">
                  <Badge variant="danger">{t("admin.reportsCount", { n })}</Badge>
                  <StatusActions profile={profile!} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function AdminStat({ label, value, alert }: { label: string; value: number; alert?: boolean }) {
  return (
    <div className={`rounded-2xl border p-5 shadow-card ${alert ? "border-destructive/30 bg-destructive-soft" : "bg-card"}`}>
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className={`mt-1 font-display text-3xl font-bold tabular ${alert ? "text-destructive" : ""}`}>{value}</p>
    </div>
  );
}

const ACCOUNT_VARIANT = { active: "success", restricted: "warning", suspended: "danger" } as const;
function AccountBadge({ status }: { status: AccountStatus }) {
  const { t } = useI18n();
  return <Badge variant={ACCOUNT_VARIANT[status]}>{t(`account.${status}`)}</Badge>;
}

function StatusActions({ profile }: { profile: Profile }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const qc = useQueryClient();
  if (profile.id === user?.id) return <Badge variant="primary">{t("admin.you")}</Badge>;
  async function set(status: AccountStatus) {
    const { error } = await supabase.rpc("admin_set_user_status", { _user_id: profile.id, _status: status });
    if (error) { toast.error(errorMessage(error, t("common.error"))); return; }
    toast.success(t("admin.statusUpdated"));
    qc.invalidateQueries({ queryKey: ["admin"] });
    qc.invalidateQueries({ queryKey: ["profile", profile.id] });
  }
  return (
    <div className="flex flex-wrap gap-1.5">
      {profile.status !== "active" ? <Button size="sm" variant="outline" onClick={() => set("active")}>{t("admin.activate")}</Button> : null}
      {profile.status !== "restricted" ? <Button size="sm" variant="outline" onClick={() => set("restricted")}>{t("admin.restrict")}</Button> : null}
      {profile.status !== "suspended" ? <Button size="sm" variant="destructive-soft" onClick={() => set("suspended")}>{t("admin.suspend")}</Button> : null}
    </div>
  );
}

function UsersTab({ profiles, admins, reports }: { profiles: Profile[]; admins: Set<string>; reports: ReportRow[] }) {
  const { t, formatDate } = useI18n();
  const [q, setQ] = useState("");
  const list = profiles.filter((p) => p.display_name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className="space-y-4">
      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("admin.searchUsers")} className="ps-9" />
      </div>
      {!list.length ? (
        <EmptyState title={t("admin.noUsers")} />
      ) : (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-card">
          {list.map((p) => {
            const n = reports.filter((r) => r.target_user_id === p.id && r.status !== "dismissed").length;
            return (
              <li key={p.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <Link to="/u/$userId" params={{ userId: p.id }} className="flex min-w-0 items-center gap-3">
                  <UserAvatar name={p.display_name} url={p.avatar_url} />
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-semibold">
                      <span className="truncate">{p.display_name}</span>
                      {admins.has(p.id) ? <Badge variant="primary">{t("admin.adminBadge")}</Badge> : null}
                      <AccountBadge status={p.status} />
                      {n ? <Badge variant="danger">{t("admin.reportsCount", { n })}</Badge> : null}
                    </p>
                    <p className="text-xs text-muted-foreground">{t("admin.joined", { date: formatDate(p.created_at) })}</p>
                  </div>
                </Link>
                <StatusActions profile={p} />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

const REPORT_VARIANT = { open: "danger", reviewing: "warning", resolved: "success", dismissed: "muted" } as const;
const REPORT_FILTERS = ["active", "resolved", "dismissed", "all"] as const;

function ReportsTab({ reports }: { reports: ReportRow[] }) {
  const { t } = useI18n();
  const [filter, setFilter] = useState<(typeof REPORT_FILTERS)[number]>("active");
  const list = reports.filter((r) =>
    filter === "all" ? true : filter === "active" ? r.status === "open" || r.status === "reviewing" : r.status === filter,
  );
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {REPORT_FILTERS.map((f) => (
          <Button key={f} size="sm" variant={filter === f ? "default" : "outline"} onClick={() => setFilter(f)}>
            {f === "all" ? t("admin.all") : f === "active" ? `${t("reportStatus.open")} / ${t("reportStatus.reviewing")}` : t(`reportStatus.${f}`)}
          </Button>
        ))}
      </div>
      {!list.length ? <EmptyState title={t("admin.noReports")} /> : <div className="space-y-3">{list.map((r) => <ReportCard key={r.id} report={r} />)}</div>}
    </div>
  );
}

function ReportCard({ report }: { report: ReportRow }) {
  const { t, formatRelative } = useI18n();
  const qc = useQueryClient();
  const [note, setNote] = useState(report.admin_note);
  async function update(patch: { status?: ReportStatus; admin_note?: string }) {
    const { error } = await supabase.from("reports").update(patch).eq("id", report.id);
    if (error) { toast.error(errorMessage(error, t("common.error"))); return; }
    toast.success(t("admin.reportUpdated"));
    qc.invalidateQueries({ queryKey: ["admin"] });
  }
  return (
    <article className="rounded-2xl border bg-card p-5 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="danger">{t(`reason.${report.reason as "spam"}`)}</Badge>
            <Badge variant={REPORT_VARIANT[report.status]}>{t(`reportStatus.${report.status}`)}</Badge>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            {t("admin.reporter", { name: report.reporter?.display_name ?? "" })} · {formatRelative(report.created_at)}
          </p>
        </div>
        <div className="text-sm">
          <span className="text-muted-foreground">{t("admin.target")}: </span>
          {report.target_task ? (
            <Link to="/tasks/$taskId" params={{ taskId: report.target_task.id }} className="font-semibold text-primary hover:underline">
              {report.target_task.title}
            </Link>
          ) : null}
          {report.target_task && report.target_user ? " · " : null}
          {report.target_user ? (
            <Link to="/u/$userId" params={{ userId: report.target_user.id }} className="font-semibold text-primary hover:underline">
              {report.target_user.display_name}
            </Link>
          ) : null}
        </div>
      </div>
      {report.details ? <p dir="auto" className="mt-3 whitespace-pre-line rounded-xl bg-secondary p-3 text-sm">{report.details}</p> : null}
      <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <div className="space-y-1">
          <label className="text-xs font-semibold text-muted-foreground" htmlFor={`note-${report.id}`}>{t("admin.note")}</label>
          <Textarea id={`note-${report.id}`} rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} />
        </div>
        <Button size="sm" variant="outline" onClick={() => update({ admin_note: note.trim() })} disabled={note === report.admin_note}>
          {t("admin.saveNote")}
        </Button>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {report.status === "open" ? <Button size="sm" variant="outline" onClick={() => update({ status: "reviewing" })}>{t("admin.markReviewing")}</Button> : null}
        {report.status !== "resolved" ? <Button size="sm" onClick={() => update({ status: "resolved" })}>{t("admin.resolve")}</Button> : null}
        {report.status !== "dismissed" ? <Button size="sm" variant="ghost" onClick={() => update({ status: "dismissed" })}>{t("admin.dismiss")}</Button> : null}
      </div>
    </article>
  );
}

function DisputesTab({ disputes }: { disputes: DisputeRow[] }) {
  const { t, formatRelative } = useI18n();
  if (!disputes.length) return <EmptyState title={t("admin.noDisputes")} />;
  return (
    <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-card">
      {disputes.map((d) => (
        <li key={d.id}>
          <Link to="/disputes/$disputeId" params={{ disputeId: d.id }} className="flex flex-col gap-2 px-5 py-4 hover:bg-secondary/60 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="truncate font-semibold">{d.task?.title}</p>
              <p className="line-clamp-1 text-sm text-muted-foreground">{d.reason}</p>
              <p className="text-xs text-muted-foreground">
                {d.opener?.display_name} · {formatRelative(d.updated_at)}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <DisputeStatusBadge status={d.status} />
              <span className="text-xs font-semibold text-primary">{t("admin.openCase")} →</span>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function TasksTab({ tasks }: { tasks: TaskWithPeople[] }) {
  const { t, formatMoney, formatRelative } = useI18n();
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const list = tasks.filter((x) => x.title.toLowerCase().includes(q.trim().toLowerCase()));
  async function toggle(task: TaskWithPeople) {
    const { error } = await supabase.rpc("admin_set_task_hidden", { _task_id: task.id, _hidden: !task.hidden });
    if (error) { toast.error(errorMessage(error, t("common.error"))); return; }
    toast.success(t("admin.listingUpdated"));
    qc.invalidateQueries({ queryKey: ["admin"] });
    qc.invalidateQueries({ queryKey: ["tasks"] });
  }
  return (
    <div className="space-y-4">
      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("browse.search")} className="ps-9" />
      </div>
      {!list.length ? (
        <EmptyState title={t("admin.noTasks")} />
      ) : (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-card">
          {list.map((task) => (
            <li key={task.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <Link to="/tasks/$taskId" params={{ taskId: task.id }} className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 font-semibold">
                  <span className="truncate">{task.title}</span>
                  {task.hidden ? <Badge variant="danger">{t("admin.hidden")}</Badge> : null}
                </p>
                <p className="text-xs text-muted-foreground">
                  {task.poster?.display_name} · {formatMoney(task.budget, task.currency)} · {formatRelative(task.created_at)}
                </p>
              </Link>
              <div className="flex items-center gap-2">
                <StatusBadge status={task.status} />
                <Button size="sm" variant={task.hidden ? "outline" : "destructive-soft"} onClick={() => toggle(task)}>
                  {task.hidden ? t("admin.unhide") : t("admin.hide")}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
