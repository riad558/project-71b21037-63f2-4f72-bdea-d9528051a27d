import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, CheckCircle2, Coins, ExternalLink, FileUp, RotateCcw, Scale, Send } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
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
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useI18n } from "@/lib/i18n";
import { errorMessage, isSafeUrl, TASK_WITH_PEOPLE, type Message, type PiPayment, type PiEscrow, type PiEscrowEvent, type Review, type Submission, type TaskWithPeople } from "@/lib/api";
import { EmptyState, LoadingBlock, StarInput, Stars, StatusBadge, UserAvatar } from "@/components/tamora/bits";
import { PayWithPiDialog, PiPaymentsPanel } from "@/components/tamora/PiPayments";
import { canPayWithPi, hasPaidAlready } from "@/lib/payment-rules";

export const Route = createFileRoute("/_authenticated/workspace/$taskId")({
  head: () => ({
    meta: [
      { title: "Task workspace — TAMORA" },
      { name: "description", content: "Chat, track status and review submissions for your TAMORA task." },
      { property: "og:title", content: "Task workspace — TAMORA" },
      { property: "og:description", content: "Shared workspace for a TAMORA task." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: WorkspacePage,
});

function WorkspacePage() {
  const { taskId } = Route.useParams();
  const { t } = useI18n();
  const { user, isAdmin } = useAuth();
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["workspace", taskId],
    queryFn: async () => {
      const [task, subs, dispute, reviews, payments, escrow] = await Promise.all([
        supabase.from("tasks").select(TASK_WITH_PEOPLE).eq("id", taskId).maybeSingle(),
        supabase.from("submissions").select("*").eq("task_id", taskId).order("created_at", { ascending: true }),
        supabase.from("disputes").select("id, status").eq("task_id", taskId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
        supabase.from("reviews").select("*").eq("task_id", taskId),
        supabase.from("pi_payments").select("*").eq("task_id", taskId).order("created_at", { ascending: false }),
        supabase.from("pi_escrows").select("*").eq("task_id", taskId).maybeSingle(),
      ]);
      if (task.error) throw task.error;
      if (payments.error || escrow.error) throw payments.error ?? escrow.error;
      const events = escrow.data ? await supabase.from("pi_escrow_events").select("*")
        .eq("escrow_id", escrow.data.id).order("created_at", { ascending: true }) : null;
      if (events?.error) throw events.error;
      return {
        task: task.data as unknown as TaskWithPeople | null,
        submissions: (subs.data ?? []) as Submission[],
        dispute: dispute.data,
        reviews: (reviews.data ?? []) as Review[],
        payments: (payments.data ?? []) as PiPayment[],
        escrow: escrow.data as PiEscrow | null,
        events: (events?.data ?? []) as PiEscrowEvent[],
      };
    },
  });

  if (isLoading || !user) return <LoadingBlock />;
  const task = data?.task;
  const isPoster = task?.poster_id === user.id;
  const isProvider = task?.provider_id === user.id;
  if (!task || (!isPoster && !isProvider && !isAdmin))
    return (
      <div className="container-page py-16">
        <EmptyState title={t("ws.noAccess")} action={<Button asChild variant="outline"><Link to="/dashboard">{t("nav.dashboard")}</Link></Button>} />
      </div>
    );

  const other = isPoster ? task.provider : task.poster;
  const payments = data.payments;
  const alreadyPaid = hasPaidAlready(payments);
  const payable = isPoster && canPayWithPi(task) && !alreadyPaid;

  return (
    <div className="container-page py-8">
      <Link to="/dashboard" className="mb-5 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4 flip-rtl" /> {t("nav.dashboard")}
      </Link>

      <header className="mb-6 rounded-3xl border bg-card p-6 shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="eyebrow">{t("ws.title")}</p>
            <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{task.title}</h1>
            <Link to="/tasks/$taskId" params={{ taskId: task.id }} className="mt-1 inline-block text-sm text-primary hover:underline">
              {t("ws.details")}
            </Link>
          </div>
          <StatusBadge status={task.status} className="text-sm" />
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <Person label={t("ws.poster")} person={task.poster} you={isPoster} />
          <Person label={t("ws.provider")} person={task.provider} you={isProvider} />
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <StatusPanel
            task={task}
            isPoster={isPoster}
            isProvider={isProvider}
            otherName={other?.display_name ?? ""}
            submissions={data.submissions}
            disputeId={data.dispute?.id}
            payTrigger={
              payable ? (
                <PayWithPiButton task={task} payeeName={other?.display_name ?? ""} variant="highlight" />
              ) : undefined
            }
          />
          {task.status === "completed" && (isPoster || isProvider) ? (
            <ReviewPanel task={task} reviews={data.reviews} isPoster={isPoster} />
          ) : null}
          <PiPaymentsPanel
            payments={payments}
            escrow={data.escrow}
            events={data.events}
            onReview={() => { void qc.invalidateQueries({ queryKey: ["workspace", taskId] }); }}
            posterName={task.poster?.display_name ?? ""}
            providerName={task.provider?.display_name ?? ""}
            action={
              payable ? (
                <PayWithPiButton task={task} payeeName={other?.display_name ?? ""} variant="outline" size="sm" />
              ) : undefined
            }
          />
          <SubmissionHistory submissions={data.submissions} />
        </div>
        <Chat taskId={task.id} canSend={(isPoster || isProvider) && task.status !== "cancelled"} posterId={task.poster_id} />
      </div>
    </div>
  );
}

function Person({ label, person, you }: { label: string; person: TaskWithPeople["poster"]; you: boolean }) {
  const { t } = useI18n();
  if (!person) return null;
  return (
    <Link to="/u/$userId" params={{ userId: person.id }} className="flex items-center gap-3 rounded-2xl bg-secondary p-3 hover:bg-accent">
      <UserAvatar name={person.display_name} url={person.avatar_url} />
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="truncate font-semibold">
          {person.display_name} {you ? <span className="text-xs font-normal text-muted-foreground">({t("ws.you")})</span> : null}
        </p>
      </div>
    </Link>
  );
}

function useRefresh(taskId: string) {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["workspace", taskId] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
    qc.invalidateQueries({ queryKey: ["task", taskId] });
  };
}

function PayWithPiButton({
  task,
  payeeName,
  variant = "outline",
  size = "default",
}: {
  task: TaskWithPeople;
  payeeName: string;
  variant?: "outline" | "highlight";
  size?: "default" | "sm" | "lg";
}) {
  const { t } = useI18n();
  const refresh = useRefresh(task.id);
  return (
    <PayWithPiDialog
      task={{ id: task.id, title: task.title, budget: Number(task.budget), currency: task.currency }}
      payeeName={payeeName}
      onPaid={refresh}
      trigger={
        <Button variant={variant} size={size}>
          <Coins /> {t("pi.title")}
        </Button>
      }
    />
  );
}

function StatusPanel({
  task,
  isPoster,
  isProvider,
  otherName,
  submissions,
  disputeId,
  payTrigger,
}: {
  task: TaskWithPeople;
  isPoster: boolean;
  isProvider: boolean;
  otherName: string;
  submissions: Submission[];
  disputeId?: string | undefined;
  payTrigger?: ReactNode;
}) {
  const { t } = useI18n();
  const refresh = useRefresh(task.id);
  const last = submissions[submissions.length - 1];

  async function accept() {
    const { error } = await supabase.rpc("accept_work", { _task_id: task.id });
    if (error) { toast.error(errorMessage(error, t("common.error"))); return; }
    toast.success(t("ws.accepted"));
    refresh();
  }

  let body: ReactNode = null;
  const canDispute = (isPoster || isProvider) && ["in_progress", "submitted"].includes(task.status);

  if (task.status === "in_progress") {
    body = isProvider ? (
      <div className="space-y-4">
        <p className="text-sm">{last?.decision === "revision_requested" ? t("ws.revisionNote") : t("ws.yourTurnProvider")}</p>
        {last?.decision === "revision_requested" && last.feedback ? (
          <blockquote className="rounded-xl border-s-4 border-warning bg-warning-soft p-3 text-sm">{last.feedback}</blockquote>
        ) : null}
        <SubmitWorkDialog taskId={task.id} onDone={refresh} />
      </div>
    ) : (
      <p className="text-sm text-muted-foreground">{t("ws.waitingProvider", { name: otherName })}</p>
    );
  } else if (task.status === "submitted") {
    body = isPoster ? (
      <div className="space-y-4">
        <div>
          <p className="font-semibold">{t("ws.reviewTitle")}</p>
          <p className="text-sm text-muted-foreground">{t("ws.reviewHint")}</p>
        </div>
        {last ? <SubmissionCard submission={last} index={submissions.length} highlight /> : null}
        <div className="flex flex-wrap gap-2">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button className="bg-success text-success-foreground hover:bg-success/90">
                <CheckCircle2 /> {t("ws.accept")}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t("ws.accept")}</AlertDialogTitle>
                <AlertDialogDescription>{t("ws.acceptConfirm")}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t("common.back")}</AlertDialogCancel>
                <AlertDialogAction onClick={accept}>{t("common.confirm")}</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          <TextActionDialog
            trigger={
              <Button variant="outline">
                <RotateCcw /> {t("ws.revision")}
              </Button>
            }
            title={t("ws.revision")}
            placeholder={t("ws.revisionPh")}
            confirm={t("ws.revision")}
            minLength={5}
            onSubmit={async (text) => {
              const { error } = await supabase.rpc("request_revision", { _task_id: task.id, _feedback: text });
              if (error) throw error;
              toast.success(t("ws.revisionSent"));
              refresh();
            }}
          />
          {payTrigger}
        </div>
      </div>
    ) : (
      <p className="text-sm text-muted-foreground">{t("ws.waitingPoster", { name: otherName })}</p>
    );
  } else if (task.status === "completed") {
    body = (
      <p className="flex items-center gap-2 text-sm font-medium text-success">
        <CheckCircle2 className="size-5" /> {t("ws.completedNote")}
      </p>
    );
  } else if (task.status === "disputed") {
    body = (
      <div className="space-y-3">
        <p className="flex items-center gap-2 text-sm font-medium text-destructive">
          <Scale className="size-5" /> {t("ws.disputedNote")}
        </p>
        {disputeId ? (
          <Button asChild variant="outline">
            <Link to="/disputes/$disputeId" params={{ disputeId }}>
              {t("ws.viewDispute")}
            </Link>
          </Button>
        ) : null}
      </div>
    );
  } else if (task.status === "cancelled") {
    body = <p className="text-sm text-muted-foreground">{t("ws.cancelledNote")}</p>;
  }

  return (
    <section className="rounded-3xl border bg-card p-6 shadow-card">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold">{t("common.status")}</h2>
        <StatusBadge status={task.status} />
      </div>
      <div className="mt-4">{body}</div>
      {disputeId && task.status !== "disputed" ? (
        <Link to="/disputes/$disputeId" params={{ disputeId }} className="mt-4 inline-block text-sm text-primary hover:underline">
          {t("ws.viewDispute")}
        </Link>
      ) : null}
      {canDispute ? (
        <div className="mt-5 border-t pt-4">
          <TextActionDialog
            trigger={
              <Button variant="destructive-soft" size="sm">
                <AlertTriangle /> {t("ws.reportProblem")}
              </Button>
            }
            title={t("ws.reportProblem")}
            placeholder={t("ws.reportProblemPh")}
            confirm={t("ws.reportProblem")}
            destructive
            minLength={10}
            onSubmit={async (text) => {
              const { error } = await supabase.rpc("report_problem", { _task_id: task.id, _reason: text });
              if (error) throw error;
              toast.success(t("ws.disputeOpened"));
              refresh();
            }}
          />
        </div>
      ) : null}
    </section>
  );
}

function TextActionDialog({
  trigger,
  title,
  placeholder,
  confirm,
  onSubmit,
  minLength,
  destructive,
}: {
  trigger: ReactNode;
  title: string;
  placeholder: string;
  confirm: string;
  onSubmit: (text: string) => Promise<void>;
  minLength: number;
  destructive?: boolean;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true);
    try {
      await onSubmit(text.trim());
      setOpen(false);
      setText("");
    } catch (err) {
      toast.error(errorMessage(err, t("common.error")));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{placeholder}</DialogDescription>
        </DialogHeader>
        <Textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} maxLength={4000} aria-label={title} />
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            {t("common.cancel")}
          </Button>
          <Button variant={destructive ? "destructive" : "default"} onClick={go} disabled={busy || text.trim().length < minLength}>
            {confirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SubmitWorkDialog({ taskId, onDone }: { taskId: string; onDone: () => void }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (link && !isSafeUrl(link)) { toast.error(t("common.error")); return; }
    setBusy(true);
    const args: { _task_id: string; _message: string; _link?: string } = { _task_id: taskId, _message: message.trim() };
    if (link.trim()) args._link = link.trim();
    const { error } = await supabase.rpc("submit_work", args);
    setBusy(false);
    if (error) { toast.error(errorMessage(error, t("common.error"))); return; }
    toast.success(t("ws.submitted"));
    setOpen(false);
    setMessage("");
    setLink("");
    onDone();
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="lg" variant="highlight">
          <FileUp /> {t("ws.submitWork")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{t("ws.submitTitle")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="sub-msg">{t("ws.submitMessage")}</Label>
            <Textarea id="sub-msg" rows={5} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={t("ws.submitMessagePh")} maxLength={4000} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="sub-link">
              {t("ws.submitLink")} <span className="text-muted-foreground">({t("common.optional")})</span>
            </Label>
            <Input id="sub-link" type="url" dir="ltr" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={busy || message.trim().length < 5}>
              {t("ws.submitWork")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const DECISION_VARIANT = { pending: "highlight", accepted: "success", revision_requested: "warning", disputed: "danger" } as const;

function SubmissionCard({ submission, index, highlight }: { submission: Submission; index: number; highlight?: boolean }) {
  const { t, formatRelative } = useI18n();
  return (
    <div className={`rounded-2xl border p-4 ${highlight ? "border-highlight bg-highlight-soft/50" : "bg-background"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold">
          {t("ws.version", { n: index })} <span className="font-normal text-muted-foreground">· {formatRelative(submission.created_at)}</span>
        </p>
        <Badge variant={DECISION_VARIANT[submission.decision]}>{t(`ws.decision.${submission.decision}`)}</Badge>
      </div>
      <p dir="auto" className="mt-2 whitespace-pre-line text-sm">{submission.message}</p>
      {isSafeUrl(submission.link) ? (
        <a href={submission.link} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
          <ExternalLink className="size-4" /> {t("ws.openLink")}
        </a>
      ) : null}
      {submission.feedback ? (
        <div className="mt-3 rounded-xl bg-warning-soft p-3 text-sm">
          <span className="font-semibold">{t("ws.feedback")}: </span>
          {submission.feedback}
        </div>
      ) : null}
    </div>
  );
}

function SubmissionHistory({ submissions }: { submissions: Submission[] }) {
  const { t } = useI18n();
  return (
    <section className="rounded-3xl border bg-card p-6 shadow-card">
      <h2 className="text-lg font-bold">{t("ws.submissions")}</h2>
      {!submissions.length ? (
        <p className="mt-3 text-sm text-muted-foreground">{t("ws.noSubmissions")}</p>
      ) : (
        <ol className="mt-4 space-y-3">
          {[...submissions].reverse().map((s, i) => (
            <li key={s.id}>
              <SubmissionCard submission={s} index={submissions.length - i} />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function ReviewPanel({ task, reviews, isPoster }: { task: TaskWithPeople; reviews: Review[]; isPoster: boolean }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const refresh = useRefresh(task.id);
  const qc = useQueryClient();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const mine = reviews.find((r) => r.reviewer_id === user?.id);
  const theirs = reviews.find((r) => r.reviewee_id === user?.id);
  const other = isPoster ? task.provider : task.poster;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!rating) { toast.error(t("ws.chooseRating")); return; }
    if (!other || !user) return;
    setBusy(true);
    const { error } = await supabase.from("reviews").insert({
      task_id: task.id,
      reviewer_id: user.id,
      reviewee_id: other.id,
      rating,
      comment: comment.trim(),
    });
    setBusy(false);
    if (error) { toast.error(errorMessage(error, t("common.error"))); return; }
    toast.success(t("ws.reviewSaved"));
    refresh();
    qc.invalidateQueries({ queryKey: ["profile", other.id] });
  }

  return (
    <section className="rounded-3xl border bg-card p-6 shadow-card">
      {mine ? (
        <div>
          <h2 className="text-lg font-bold">{t("ws.yourReview")}</h2>
          <div className="mt-2"><Stars value={mine.rating} size="md" /></div>
          {mine.comment ? <p className="mt-2 text-sm">{mine.comment}</p> : null}
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div>
            <h2 className="text-lg font-bold">{t("ws.rateTitle", { name: other?.display_name ?? "" })}</h2>
            <p className="text-sm text-muted-foreground">{t("ws.rateHint")}</p>
          </div>
          <StarInput value={rating} onChange={setRating} label={t("ws.chooseRating")} />
          <Textarea rows={3} value={comment} onChange={(e) => setComment(e.target.value)} placeholder={t("ws.commentPh")} maxLength={2000} />
          <Button type="submit" disabled={busy}>
            {t("ws.submitReview")}
          </Button>
        </form>
      )}
      {theirs ? (
        <div className="mt-5 border-t pt-4">
          <h3 className="text-sm font-bold">{t("ws.theirReview")}</h3>
          <div className="mt-2"><Stars value={theirs.rating} /></div>
          {theirs.comment ? <p className="mt-2 text-sm">{theirs.comment}</p> : null}
        </div>
      ) : null}
    </section>
  );
}

function Chat({ taskId, canSend, posterId }: { taskId: string; canSend: boolean; posterId: string }) {
  const { t, formatRelative } = useI18n();
  const { user, isActive } = useAuth();
  const qc = useQueryClient();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  const { data: messages = [] } = useQuery({
    queryKey: ["messages", taskId],
    queryFn: async () => {
      const { data, error } = await supabase.from("task_messages").select("*").eq("task_id", taskId).order("created_at", { ascending: true }).limit(500);
      if (error) throw error;
      return data as Message[];
    },
  });

  useEffect(() => {
    const channel = supabase
      .channel(`messages-${taskId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "task_messages", filter: `task_id=eq.${taskId}` }, () => {
        qc.invalidateQueries({ queryKey: ["messages", taskId] });
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [taskId, qc]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [messages.length]);

  async function send(e: FormEvent) {
    e.preventDefault();
    const text = body.trim();
    if (!text || !user) return;
    setBusy(true);
    const { error } = await supabase.from("task_messages").insert({ task_id: taskId, sender_id: user.id, body: text });
    setBusy(false);
    if (error) { toast.error(errorMessage(error, t("common.error"))); return; }
    setBody("");
    qc.invalidateQueries({ queryKey: ["messages", taskId] });
  }

  return (
    <section className="flex h-[560px] flex-col overflow-hidden rounded-3xl border bg-card shadow-card lg:sticky lg:top-20">
      <h2 className="border-b px-5 py-4 text-lg font-bold">{t("ws.chat")}</h2>
      <div className="flex-1 space-y-3 overflow-y-auto bg-secondary/40 px-4 py-4">
        {!messages.length ? <p className="py-10 text-center text-sm text-muted-foreground">{t("ws.noMessages")}</p> : null}
        {messages.map((m) => {
          const mine = m.sender_id === user?.id;
          return (
            <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm ${mine ? "rounded-ee-sm bg-primary text-primary-foreground" : "rounded-es-sm border bg-card"}`}>
                {!mine ? <p className="mb-0.5 text-[11px] font-semibold opacity-70">{m.sender_id === posterId ? t("ws.poster") : t("ws.provider")}</p> : null}
                <p dir="auto" className="whitespace-pre-line break-words">{m.body}</p>
                <p className={`mt-1 text-[10px] ${mine ? "opacity-70" : "text-muted-foreground"}`}>{formatRelative(m.created_at)}</p>
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>
      {canSend && isActive ? (
        <form onSubmit={send} className="flex gap-2 border-t p-3">
          <Input value={body} onChange={(e) => setBody(e.target.value)} placeholder={t("ws.chatPh")} maxLength={4000} aria-label={t("ws.chatPh")} />
          <Button type="submit" size="icon" disabled={busy || !body.trim()} aria-label={t("common.send")}>
            <Send className="flip-rtl" />
          </Button>
        </form>
      ) : null}
    </section>
  );
}
