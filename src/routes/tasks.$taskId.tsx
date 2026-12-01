import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CalendarDays, Coins, Flag, Users, Wallet } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { piAmountForBudget, piAmountLabel } from "@/lib/payment-rules";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useI18n } from "@/lib/i18n";
import { errorMessage, MINI_PROFILE, TASK_WITH_PEOPLE, type Application, type MiniProfile, type TaskWithPeople } from "@/lib/api";
import { isCategory } from "@/lib/categories";
import { EmptyState, LoadingBlock, StatusBadge, UserAvatar } from "@/components/tamora/bits";
import { ReportDialog } from "@/components/tamora/ReportDialog";

export const Route = createFileRoute("/tasks/$taskId")({
  head: () => ({
    meta: [
      { title: "Task details — TAMORA" },
      { name: "description", content: "View task details, budget and deadline, and send a proposal on TAMORA." },
      { property: "og:title", content: "Task details — TAMORA" },
      { property: "og:description", content: "View task details and send a proposal on TAMORA." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TaskPage,
});

type ApplicationWithProvider = Application & { provider: MiniProfile | null };

function TaskPage() {
  const { taskId } = Route.useParams();
  const { t, formatMoney, formatDate, formatRelative } = useI18n();
  const { user } = useAuth();

  const { data: task, isLoading } = useQuery({
    queryKey: ["task", taskId],
    queryFn: async () => {
      const { data, error } = await supabase.from("tasks").select(TASK_WITH_PEOPLE).eq("id", taskId).maybeSingle();
      if (error) throw error;
      return data as unknown as TaskWithPeople | null;
    },
  });

  const { data: count = 0 } = useQuery({
    queryKey: ["task", taskId, "count"],
    queryFn: async () => {
      const { data } = await supabase.rpc("task_application_count", { _task_id: taskId });
      return data ?? 0;
    },
  });

  if (isLoading) return <LoadingBlock />;
  if (!task)
    return (
      <div className="container-page py-16">
        <EmptyState title={t("task.notFound")} action={<Button asChild variant="outline"><Link to="/tasks">{t("nav.browse")}</Link></Button>} />
      </div>
    );

  const isPoster = user?.id === task.poster_id;
  const isProvider = !!user && user.id === task.provider_id;

  return (
    <div className="container-page py-8">
      <Link to="/tasks" className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4 flip-rtl" /> {t("nav.browse")}
      </Link>
      <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
        <article className="space-y-6">
          <div className="rounded-3xl border bg-card p-6 shadow-card sm:p-8">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="primary">{isCategory(task.category) ? t(`cat.${task.category}`) : task.category}</Badge>
              <StatusBadge status={task.status} />
              {task.hidden ? <Badge variant="danger">{t("admin.hidden")}</Badge> : null}
            </div>
            <h1 className="mt-4 text-3xl font-bold leading-tight sm:text-4xl">{task.title}</h1>
            <p className="mt-2 text-sm text-muted-foreground">{t("task.postedOn", { date: formatRelative(task.created_at) })}</p>

            <dl className="mt-6 grid grid-cols-2 gap-3 rounded-2xl bg-secondary p-4 sm:grid-cols-4">
              <Fact icon={<Wallet />} label={t("common.budget")} value={formatMoney(task.budget, task.currency)} />
              <Fact icon={<Coins />} label={t("pi.priceLabel")} value={piAmountLabel(piAmountForBudget(task.budget, task.currency))} />
              <Fact icon={<CalendarDays />} label={t("common.deadline")} value={task.deadline ? formatDate(task.deadline) : t("common.noDeadline")} />
              <Fact icon={<Users />} label={t("task.applicants")} value={String(count)} />
            </dl>

            <h2 className="mt-8 text-lg font-bold">{t("task.description")}</h2>
            <p dir="auto" className="mt-2 whitespace-pre-line leading-relaxed text-foreground/90">{task.description}</p>
            {task.requirements ? (
              <>
                <h2 className="mt-8 text-lg font-bold">{t("task.requirements")}</h2>
                <p dir="auto" className="mt-2 whitespace-pre-line leading-relaxed text-foreground/90">{task.requirements}</p>
              </>
            ) : null}
          </div>

          {isPoster ? <ApplicantsPanel taskId={task.id} open={task.status === "open"} currency={task.currency} /> : null}
        </article>

        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <div className="rounded-3xl border bg-card p-5 shadow-card">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("task.postedBy")}</p>
            <Link to="/u/$userId" params={{ userId: task.poster_id }} className="mt-3 flex items-center gap-3 rounded-xl p-1 hover:bg-secondary">
              <UserAvatar name={task.poster?.display_name} url={task.poster?.avatar_url} className="size-11" />
              <div className="min-w-0">
                <p className="truncate font-semibold">{task.poster?.display_name || t("common.anonymous")}</p>
                {task.poster?.headline ? <p className="truncate text-xs text-muted-foreground">{task.poster.headline}</p> : null}
              </div>
            </Link>
            {task.provider ? (
              <>
                <p className="mt-5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("task.assignedTo")}</p>
                <Link to="/u/$userId" params={{ userId: task.provider.id }} className="mt-3 flex items-center gap-3 rounded-xl p-1 hover:bg-secondary">
                  <UserAvatar name={task.provider.display_name} url={task.provider.avatar_url} className="size-9" />
                  <p className="truncate font-semibold">{task.provider.display_name}</p>
                </Link>
              </>
            ) : null}
          </div>

          {(isPoster || isProvider) && task.status !== "open" && task.status !== "cancelled" ? (
            <Button asChild size="xl" className="w-full">
              <Link to="/workspace/$taskId" params={{ taskId: task.id }}>
                {t("task.openWorkspace")}
              </Link>
            </Button>
          ) : null}

          {isPoster ? <PosterActions task={task} /> : <ApplyPanel task={task} />}

          {user && !isPoster ? (
            <ReportDialog
              target={{ type: "task", taskId: task.id, userId: task.poster_id }}
              trigger={
                <Button variant="ghost" size="sm" className="w-full text-muted-foreground">
                  <Flag /> {t("task.report")}
                </Button>
              }
            />
          ) : null}
        </aside>
      </div>
    </div>
  );
}

function Fact({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1 text-xs text-muted-foreground [&_svg]:size-3.5">
        {icon}
        {label}
      </dt>
      <dd className="mt-1 truncate font-display text-base font-bold tabular sm:text-lg">{value}</dd>
    </div>
  );
}

function PosterActions({ task }: { task: TaskWithPeople }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  if (task.status !== "open") return null;
  async function cancel() {
    const { error } = await supabase.from("tasks").update({ status: "cancelled" }).eq("id", task.id);
    if (error) { toast.error(errorMessage(error, t("common.error"))); return; }
    toast.success(t("task.cancelled"));
    qc.invalidateQueries({ queryKey: ["task", task.id] });
  }
  return (
    <div className="rounded-3xl border bg-primary-soft p-5">
      <p className="font-semibold text-accent-foreground">{t("task.ownTask")}</p>
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="outline" size="sm" className="mt-3">
            {t("task.cancel")}
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("task.cancel")}</AlertDialogTitle>
            <AlertDialogDescription>{t("task.cancelConfirm")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.back")}</AlertDialogCancel>
            <AlertDialogAction onClick={cancel}>{t("common.confirm")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function ApplyPanel({ task }: { task: TaskWithPeople }) {
  const { t, formatMoney } = useI18n();
  const { user, isActive } = useAuth();
  const qc = useQueryClient();
  const [cover, setCover] = useState("");
  const [price, setPrice] = useState("");
  const [busy, setBusy] = useState(false);

  const { data: mine } = useQuery({
    queryKey: ["task", task.id, "my-application", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.from("applications").select("*").eq("task_id", task.id).eq("provider_id", user!.id).maybeSingle();
      return data;
    },
  });

  if (!user) {
    return (
      <div className="rounded-3xl border bg-card p-5 shadow-card">
        <Button asChild size="xl" variant="highlight" className="w-full">
          <Link to="/auth" search={{ redirect: `/tasks/${task.id}` }}>
            {t("task.signInToApply")}
          </Link>
        </Button>
      </div>
    );
  }

  if (mine) {
    async function withdraw() {
      const { error } = await supabase.from("applications").update({ status: "withdrawn" }).eq("id", mine!.id);
      if (error) { toast.error(errorMessage(error, t("common.error"))); return; }
      toast.success(t("task.withdrawn"));
      qc.invalidateQueries({ queryKey: ["task", task.id] });
    }
    return (
      <div className="rounded-3xl border bg-card p-5 shadow-card">
        <div className="flex items-center justify-between gap-2">
          <p className="font-semibold">{t("task.alreadyApplied")}</p>
          <Badge variant={mine.status === "accepted" ? "success" : mine.status === "pending" ? "info" : "muted"}>{t(`app.${mine.status}`)}</Badge>
        </div>
        <p dir="auto" className="mt-3 line-clamp-4 whitespace-pre-line text-sm text-muted-foreground">{mine.cover_letter}</p>
        {mine.proposed_budget ? <p className="mt-2 text-sm font-semibold tabular">{formatMoney(mine.proposed_budget, task.currency)}</p> : null}
        {mine.status === "pending" ? (
          <Button variant="outline" size="sm" className="mt-4" onClick={withdraw}>
            {t("task.withdraw")}
          </Button>
        ) : null}
      </div>
    );
  }

  if (task.status !== "open") {
    return <div className="rounded-3xl border bg-muted p-5 text-sm text-muted-foreground">{t("task.notOpen")}</div>;
  }

  if (!isActive) {
    return <div className="rounded-3xl border bg-destructive-soft p-5 text-sm text-destructive">{t("task.accountInactive")}</div>;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (cover.trim().length < 10) { toast.error(t("task.coverMin")); return; }
    setBusy(true);
    const priceNum = Number(price);
    const { error } = await supabase.from("applications").insert({
      task_id: task.id,
      provider_id: user!.id,
      cover_letter: cover.trim(),
      proposed_budget: price && priceNum > 0 ? priceNum : null,
    });
    setBusy(false);
    if (error) { toast.error(errorMessage(error, t("common.error"))); return; }
    toast.success(t("task.proposalSent"));
    setCover("");
    qc.invalidateQueries({ queryKey: ["task", task.id] });
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-3xl border bg-card p-5 shadow-card">
      <h2 className="text-lg font-bold">{t("task.apply")}</h2>
      <div className="space-y-2">
        <Label htmlFor="cover">{t("task.coverLetter")}</Label>
        <Textarea id="cover" rows={6} value={cover} onChange={(e) => setCover(e.target.value)} placeholder={t("task.coverPh")} maxLength={3000} required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="price">
          {t("task.proposedBudget")} <span className="text-muted-foreground">({task.currency}, {t("common.optional")})</span>
        </Label>
        <Input id="price" type="number" min={1} step="0.01" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
      </div>
      <Button type="submit" size="lg" variant="highlight" className="w-full" disabled={busy}>
        {t("task.sendProposal")}
      </Button>
    </form>
  );
}

function ApplicantsPanel({ taskId, open, currency }: { taskId: string; open: boolean; currency: string }) {
  const { t, formatMoney, formatRelative } = useI18n();
  const qc = useQueryClient();
  const { data: apps, isLoading } = useQuery({
    queryKey: ["task", taskId, "applications"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("applications")
        .select(`*, provider:profiles!applications_provider_id_fkey(${MINI_PROFILE})`)
        .eq("task_id", taskId)
        .neq("status", "withdrawn")
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data as unknown as ApplicationWithProvider[];
    },
  });

  async function select(app: ApplicationWithProvider) {
    const { error } = await supabase.rpc("select_provider", { _application_id: app.id });
    if (error) { toast.error(errorMessage(error, t("common.error"))); return; }
    toast.success(t("task.selected"));
    qc.invalidateQueries({ queryKey: ["task", taskId] });
  }

  return (
    <section className="rounded-3xl border bg-card p-6 shadow-card sm:p-8">
      <h2 className="text-xl font-bold">
        {t("task.applicants")} {apps ? <span className="text-muted-foreground">({apps.length})</span> : null}
      </h2>
      {isLoading ? (
        <LoadingBlock />
      ) : !apps?.length ? (
        <p className="mt-4 text-sm text-muted-foreground">{t("task.noApplicants")}</p>
      ) : (
        <ul className="mt-5 divide-y">
          {apps.map((app) => (
            <li key={app.id} className="py-5 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <Link to="/u/$userId" params={{ userId: app.provider_id }} className="flex min-w-0 items-center gap-3">
                  <UserAvatar name={app.provider?.display_name} url={app.provider?.avatar_url} className="size-10" />
                  <div className="min-w-0">
                    <p className="truncate font-semibold hover:text-primary">{app.provider?.display_name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {app.provider?.headline ? `${app.provider.headline} · ` : ""}
                      {formatRelative(app.created_at)}
                    </p>
                  </div>
                </Link>
                <div className="flex items-center gap-2">
                  {app.proposed_budget ? (
                    <span className="font-display font-bold tabular">{formatMoney(app.proposed_budget, currency)}</span>
                  ) : null}
                  {app.status !== "pending" ? (
                    <Badge variant={app.status === "accepted" ? "success" : "muted"}>{t(`app.${app.status}`)}</Badge>
                  ) : null}
                </div>
              </div>
              <p dir="auto" className="mt-3 whitespace-pre-line text-sm leading-relaxed text-foreground/90">{app.cover_letter}</p>
              {open && app.status === "pending" ? (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button size="sm" className="mt-3">
                      {t("task.select")}
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>{t("task.select")}</AlertDialogTitle>
                      <AlertDialogDescription>{t("task.selectConfirm", { name: app.provider?.display_name ?? "" })}</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>{t("common.back")}</AlertDialogCancel>
                      <AlertDialogAction onClick={() => select(app)}>{t("common.confirm")}</AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
