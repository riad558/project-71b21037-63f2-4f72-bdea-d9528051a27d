import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink, Gavel, Scale } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useI18n } from "@/lib/i18n";
import {
  errorMessage,
  isSafeUrl,
  MINI_PROFILE,
  TASK_WITH_PEOPLE,
  type Dispute,
  type DisputeEntry,
  type DisputeStatus,
  type MiniProfile,
  type TaskStatus,
  type TaskWithPeople,
} from "@/lib/api";
import { DisputeStatusBadge, EmptyState, LoadingBlock, StatusBadge, UserAvatar } from "@/components/tamora/bits";

export const Route = createFileRoute("/_authenticated/disputes/$disputeId")({
  head: () => ({
    meta: [
      { title: "Dispute case — TAMORA" },
      { name: "description", content: "Explanations, evidence and decisions for a TAMORA dispute." },
      { property: "og:title", content: "Dispute case — TAMORA" },
      { property: "og:description", content: "A structured dispute case on TAMORA." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: DisputePage,
});

type EntryWithAuthor = DisputeEntry & { author: MiniProfile | null };
const DISPUTE_STATUSES: DisputeStatus[] = ["open", "under_review", "resolved", "closed"];

function DisputePage() {
  const { disputeId } = Route.useParams();
  const { t, formatDate, formatRelative } = useI18n();
  const { user, isAdmin } = useAuth();

  const { data, isLoading } = useQuery({
    queryKey: ["dispute", disputeId],
    queryFn: async () => {
      const { data: dispute, error } = await supabase
        .from("disputes")
        .select(`*, opener:profiles!disputes_opened_by_fkey(${MINI_PROFILE})`)
        .eq("id", disputeId)
        .maybeSingle();
      if (error) throw error;
      if (!dispute) return null;
      const [task, entries] = await Promise.all([
        supabase.from("tasks").select(TASK_WITH_PEOPLE).eq("id", dispute.task_id).maybeSingle(),
        supabase
          .from("dispute_entries")
          .select(`*, author:profiles!dispute_entries_author_id_fkey(${MINI_PROFILE})`)
          .eq("dispute_id", disputeId)
          .order("created_at", { ascending: true }),
      ]);
      return {
        dispute: dispute as unknown as Dispute & { opener: MiniProfile | null },
        task: task.data as unknown as TaskWithPeople | null,
        entries: (entries.data ?? []) as unknown as EntryWithAuthor[],
      };
    },
  });

  if (isLoading) return <LoadingBlock />;
  if (!data)
    return (
      <div className="container-page py-16">
        <EmptyState title={t("dispute.notFound")} />
      </div>
    );
  const { dispute, task, entries } = data;
  const isParticipant = !!user && !!task && (task.poster_id === user.id || task.provider_id === user.id);
  const closed = dispute.status === "closed" || dispute.status === "resolved";

  function entryText(e: EntryWithAuthor) {
    if (e.kind === "status_change") {
      if (e.body.startsWith("task:")) return t("dispute.taskChanged", { status: t(`status.${e.body.slice(5) as TaskStatus}`) });
      return t(`dispute.status.${e.body as DisputeStatus}`);
    }
    return e.body;
  }

  return (
    <div className="container-page py-8">
      {task ? (
        <Link to="/workspace/$taskId" params={{ taskId: task.id }} className="mb-5 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4 flip-rtl" /> {t("dispute.backToWorkspace")}
        </Link>
      ) : null}

      <header className="mb-6 rounded-3xl border bg-card p-6 shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="eyebrow inline-flex items-center gap-1.5">
              <Scale className="size-3.5" /> {t("dispute.title")}
            </p>
            <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{task?.title}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("dispute.openedBy", { name: dispute.opener?.display_name ?? "", date: formatDate(dispute.created_at) })}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <DisputeStatusBadge status={dispute.status} />
            {task ? <StatusBadge status={task.status} /> : null}
          </div>
        </div>
        <div className="mt-5 rounded-2xl bg-destructive-soft p-4">
          <p className="text-xs font-semibold text-destructive">{t("dispute.reason")}</p>
          <p dir="auto" className="mt-1 whitespace-pre-line text-sm">{dispute.reason}</p>
        </div>
        <div className="mt-4 rounded-2xl bg-secondary p-4">
          <p className="text-xs font-semibold text-muted-foreground">{t("dispute.decision")}</p>
          <p dir="auto" className="mt-1 whitespace-pre-line text-sm">{dispute.decision || t("dispute.noDecision")}</p>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <section className="rounded-3xl border bg-card p-6 shadow-card">
          <h2 className="text-lg font-bold">{t("dispute.history")}</h2>
          <ol className="relative mt-5 space-y-5 border-s ps-6">
            {entries.map((e) => (
              <li key={e.id} className="relative">
                <span
                  className={`absolute -start-[31px] top-1 size-3.5 rounded-full border-2 border-card ${
                    e.kind === "decision" ? "bg-success" : e.kind === "status_change" ? "bg-info" : e.kind === "evidence" ? "bg-highlight" : "bg-primary"
                  }`}
                />
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <UserAvatar name={e.author?.display_name} url={e.author?.avatar_url} className="size-5 text-[9px]" />
                  <span className="font-semibold text-foreground">{e.author?.display_name}</span>
                  <Badge variant="muted">{t(`dispute.kind.${e.kind as "statement"}`)}</Badge>
                  <span>{formatRelative(e.created_at)}</span>
                </div>
                <p dir="auto" className="mt-1.5 whitespace-pre-line text-sm">{entryText(e)}</p>
                {isSafeUrl(e.evidence_url) ? (
                  <a href={e.evidence_url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
                    <ExternalLink className="size-4" /> {t("ws.openLink")}
                  </a>
                ) : null}
              </li>
            ))}
          </ol>
        </section>

        <aside className="space-y-6">
          {isParticipant && !closed ? <AddEntryForm disputeId={dispute.id} /> : null}
          {closed ? <p className="rounded-2xl bg-muted p-4 text-sm text-muted-foreground">{t("dispute.closedNote")}</p> : null}
          {isAdmin ? <AdminPanel dispute={dispute} /> : null}
        </aside>
      </div>
    </div>
  );
}

function AddEntryForm({ disputeId }: { disputeId: string }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!user || body.trim().length < 3) return;
    if (url && !isSafeUrl(url)) { toast.error(t("common.error")); return; }
    setBusy(true);
    const { error } = await supabase.from("dispute_entries").insert({
      dispute_id: disputeId,
      author_id: user.id,
      kind: url ? "evidence" : "statement",
      body: body.trim(),
      evidence_url: url.trim() || null,
    });
    setBusy(false);
    if (error) { toast.error(errorMessage(error, t("common.error"))); return; }
    toast.success(t("dispute.entryAdded"));
    setBody("");
    setUrl("");
    qc.invalidateQueries({ queryKey: ["dispute", disputeId] });
  }
  return (
    <form onSubmit={submit} className="space-y-4 rounded-3xl border bg-card p-6 shadow-card">
      <h2 className="font-bold">{t("dispute.addStatement")}</h2>
      <Textarea rows={5} value={body} onChange={(e) => setBody(e.target.value)} placeholder={t("dispute.statementPh")} maxLength={4000} aria-label={t("dispute.addStatement")} />
      <div className="space-y-2">
        <Label htmlFor="ev-url">
          {t("dispute.evidenceUrl")} <span className="text-muted-foreground">({t("common.optional")})</span>
        </Label>
        <Input id="ev-url" type="url" dir="ltr" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" />
      </div>
      <Button type="submit" disabled={busy || body.trim().length < 3}>
        {t("dispute.addEntry")}
      </Button>
    </form>
  );
}

function AdminPanel({ dispute }: { dispute: Dispute }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [status, setStatus] = useState<DisputeStatus>(dispute.status);
  const [outcome, setOutcome] = useState<"none" | "completed" | "in_progress" | "cancelled">("none");
  const [decision, setDecision] = useState("");
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    const args: { _dispute_id: string; _status: DisputeStatus; _decision?: string; _task_status?: TaskStatus } = {
      _dispute_id: dispute.id,
      _status: status,
    };
    if (decision.trim()) args._decision = decision.trim();
    if (outcome !== "none") args._task_status = outcome;
    const { error } = await supabase.rpc("admin_update_dispute", args);
    setBusy(false);
    if (error) { toast.error(errorMessage(error, t("common.error"))); return; }
    toast.success(t("dispute.updated"));
    setDecision("");
    setOutcome("none");
    qc.invalidateQueries({ queryKey: ["dispute", dispute.id] });
    qc.invalidateQueries({ queryKey: ["admin"] });
  }
  return (
    <div className="space-y-4 rounded-3xl border-2 border-primary/30 bg-primary-soft/50 p-6">
      <h2 className="flex items-center gap-2 font-bold">
        <Gavel className="size-4" /> {t("dispute.adminPanel")}
      </h2>
      <div className="space-y-2">
        <Label>{t("dispute.setStatus")}</Label>
        <Select value={status} onValueChange={(v) => setStatus(v as DisputeStatus)}>
          <SelectTrigger className="bg-card"><SelectValue /></SelectTrigger>
          <SelectContent>
            {DISPUTE_STATUSES.map((s) => (
              <SelectItem key={s} value={s}>{t(`dispute.status.${s}`)}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label>{t("dispute.taskOutcome")}</Label>
        <Select value={outcome} onValueChange={(v) => setOutcome(v as typeof outcome)}>
          <SelectTrigger className="bg-card"><SelectValue /></SelectTrigger>
          <SelectContent>
            {(["none", "completed", "in_progress", "cancelled"] as const).map((o) => (
              <SelectItem key={o} value={o}>{t(`dispute.outcome.${o}`)}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="decision">{t("dispute.decision")}</Label>
        <Textarea id="decision" rows={4} className="bg-card" value={decision} onChange={(e) => setDecision(e.target.value)} placeholder={t("dispute.decisionPh")} maxLength={4000} />
      </div>
      <Button onClick={save} disabled={busy}>{t("dispute.saveDecision")}</Button>
    </div>
  );
}
