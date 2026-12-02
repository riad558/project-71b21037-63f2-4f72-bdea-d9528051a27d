import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, CircleAlert, Coins, Loader2, XCircle } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useAuth } from "@/hooks/use-auth";
import { useI18n } from "@/lib/i18n";
import type { DictKey } from "@/lib/i18n-dict";
import { PI_SANDBOX, startPiPayment } from "@/lib/pi";
import { beginPiPayment, cancelPiPayment, completePiPayment, piPaymentsReady } from "@/lib/pi.functions";
import { piAmountForBudget, piAmountLabel, piPaymentMemo, piUnitPrice } from "@/lib/payment-rules";
import type { PiPayment, PiEscrow, PiEscrowEvent } from "@/lib/api";
import { supabase } from "@/integrations/supabase/client";

type Stage = "form" | "waiting" | "paid" | "cancelled" | "failed" | "noPi";

const PI_STATUS_VARIANT: Record<string, "warning" | "info" | "success" | "muted" | "danger"> = {
  pending: "warning",
  approved: "info",
  paid: "success",
  cancelled: "muted",
  failed: "danger",
};

/**
 * Runs the full Pi payment handshake: the browser SDK opens the Pioneer's
 * payment window, and each callback hands the work to a server function that
 * holds the app's Pi API key. The amount comes from the app's fixed Pi price,
 * so the payer never types a number.
 */
export function PayWithPiDialog({
  task,
  payeeName,
  trigger,
  onPaid,
}: {
  task: { id: string; title: string; budget: number; currency: string };
  payeeName: string;
  trigger: ReactNode;
  onPaid: () => void;
}) {
  const { t, formatNumber } = useI18n();
  const beginPayment = useServerFn(beginPiPayment);
  const completePayment = useServerFn(completePiPayment);
  const cancelPayment = useServerFn(cancelPiPayment);
  const checkReady = useServerFn(piPaymentsReady);

  const [open, setOpen] = useState(false);
  const [stage, setStage] = useState<Stage>("form");
  const [errorKey, setErrorKey] = useState<DictKey | null>(null);

  const amount = piAmountForBudget(task.budget, task.currency);
  const unitPrice = piUnitPrice(task.currency);

  function reset() {
    setStage("form");
    setErrorKey(null);
  }

  async function pay() {
    try {
      const ready = await checkReady();
      if (!ready.ok) { setErrorKey("pi.err.escrow_unavailable"); return; }
    } catch {
      setErrorKey("pi.err.network");
      return;
    }
    if (amount <= 0) {
      setErrorKey("pi.err.bad_amount");
      return;
    }
    setErrorKey(null);
    setStage("waiting");

    const started = await startPiPayment(
      { amount, memo: piPaymentMemo(task.title), metadata: { task_id: task.id } },
      {
        onReadyForServerApproval: async (paymentId) => {
          const result = await beginPayment({ data: { taskId: task.id, paymentId, amount } });
           if (!result.ok) { setErrorKey(`pi.err.${result.error}`); throw new Error(result.error); }
        },
        onReadyForServerCompletion: async (paymentId, txid) => {
          const result = await completePayment({ data: { paymentId, txid } });
           if (!result.ok) { setErrorKey(`pi.err.${result.error}`); throw new Error(result.error); }
          setStage("paid");
          onPaid();
        },
        onCancel: async (paymentId) => {
           const result = await cancelPayment({ data: { paymentId, reason: "user_cancelled" } });
           if (result.ok) setStage("cancelled");
           else { setErrorKey(`pi.err.${result.error}`); setStage("failed"); }
        },
        onError: (error) => {
          console.error("[pi] payment failed", error);
          setStage("failed");
        },
      },
    );

    if (!started.ok) setStage(started.error === "not_in_browser" ? "noPi" : "failed");
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) reset();
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        {stage === "form" ? (
          <div className="space-y-5">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Coins className="size-5 text-highlight" /> {t("pi.dialogTitle", { name: payeeName })}
              </DialogTitle>
              <DialogDescription>{t("pi.reservedHint")}</DialogDescription>
            </DialogHeader>

            <div className="rounded-2xl bg-secondary p-4">
              <p className="text-xs text-muted-foreground">{t("pi.reserved")}</p>
              <p className="mt-1 text-2xl font-bold" dir="ltr">
                {piAmountLabel(amount)}
              </p>
              <p className="mt-2 text-xs text-muted-foreground" dir="ltr">
                {t("pi.rate", { price: formatNumber(unitPrice, 2), currency: task.currency })}
              </p>
            </div>

            {errorKey ? <p className="text-sm font-medium text-destructive">{t(errorKey)}</p> : null}

            {PI_SANDBOX ? (
              <p className="rounded-xl bg-secondary px-3 py-2 text-xs text-muted-foreground">
                {t("pi.sandboxNote")}
              </p>
            ) : null}

            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>
                {t("common.cancel")}
              </Button>
              <Button variant="highlight" onClick={pay} disabled={amount <= 0}>
                <Coins /> {t("pi.pay", { amount: piAmountLabel(amount) })}
              </Button>
            </DialogFooter>
          </div>
        ) : null}

        {stage === "waiting" ? (
          <div className="space-y-4 py-4 text-center">
            <Loader2 className="mx-auto size-8 animate-spin text-highlight" />
            <p className="font-semibold">{t("pi.waiting")}</p>
            <p className="text-sm text-muted-foreground">{t("pi.waitingHint")}</p>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>
                {t("pi.close")}
              </Button>
            </DialogFooter>
          </div>
        ) : null}

        {stage === "paid" ? (
          <div className="space-y-4 py-4 text-center">
            <CheckCircle2 className="mx-auto size-9 text-success" />
            <p className="text-lg font-bold">{t("pi.paid")}</p>
            <p className="text-sm text-muted-foreground">
              {t("pi.paidNote", { name: payeeName, amount: piAmountLabel(amount) })}
            </p>
            <DialogFooter>
              <Button onClick={() => setOpen(false)}>{t("pi.close")}</Button>
            </DialogFooter>
          </div>
        ) : null}

        {stage === "cancelled" ? (
          <div className="space-y-4 py-4 text-center">
            <XCircle className="mx-auto size-9 text-muted-foreground" />
            <p className="text-lg font-bold">{t("pi.cancelled")}</p>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>
                {t("pi.close")}
              </Button>
              <Button onClick={reset}>{t("pi.retry")}</Button>
            </DialogFooter>
          </div>
        ) : null}

        {stage === "failed" ? (
          <div className="space-y-4 py-4 text-center">
            <CircleAlert className="mx-auto size-9 text-destructive" />
            <p className="text-lg font-bold">{t("pi.failed")}</p>
            {errorKey ? <p className="text-sm text-muted-foreground">{t(errorKey)}</p> : null}
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>
                {t("pi.close")}
              </Button>
              <Button onClick={reset}>{t("pi.retry")}</Button>
            </DialogFooter>
          </div>
        ) : null}

        {stage === "noPi" ? (
          <div className="space-y-4 py-4 text-center">
            <CircleAlert className="mx-auto size-9 text-warning" />
            <p className="text-lg font-bold">{t("pi.needBrowser")}</p>
            <p className="text-sm text-muted-foreground">{t("pi.needBrowserHint")}</p>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>
                {t("pi.close")}
              </Button>
            </DialogFooter>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

/** Ledger of the Pi payments recorded on one task, visible to both sides. */
export function PiPaymentsPanel({
  payments,
  posterName,
  providerName,
  action,
  escrow,
  events,
  onReview,
}: {
  payments: PiPayment[];
  posterName: string;
  providerName: string;
  action?: ReactNode;
  escrow?: PiEscrow | null;
  events?: PiEscrowEvent[];
  onReview?: () => void;
}) {
  const { t, formatRelative } = useI18n();
  const { user } = useAuth();
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewError, setReviewError] = useState(false);

  async function requestReview() {
    if (!escrow || reviewBusy) return;
    setReviewBusy(true);
    const { error } = await supabase.rpc("pi_escrow_request_review", { _task_id: escrow.task_id });
    setReviewBusy(false);
    setReviewError(Boolean(error));
    if (!error) onReview?.();
  }

  return (
    <section className="rounded-3xl border bg-card p-6 shadow-card">
      <h2 className="flex items-center gap-2 text-lg font-bold">
        <Coins className="size-5 text-highlight" /> {t("pi.panelTitle")}
      </h2>
      <p className="mt-3 text-sm text-muted-foreground">{t("pi.custodyPaused")}</p>
      {escrow ? (
        <div className="mt-4 space-y-3 border-b pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold" dir="ltr">{piAmountLabel(Number(escrow.amount))}</p>
            <Badge variant={escrow.state === "held" ? "success" : "warning"}>
              {t(`pi.escrow.${escrow.state}` as DictKey)}
            </Badge>
          </div>
          {escrow.state === "quoted" ? <p className="text-sm text-muted-foreground">{t("pi.quoteOnly")}</p> : null}
          {escrow.state === "held" && (user?.id === escrow.poster_id || user?.id === escrow.provider_id) ? (
            <Button variant="outline" disabled={reviewBusy} onClick={requestReview}>
              {reviewBusy ? <Loader2 className="animate-spin" /> : <CircleAlert />} {t("pi.requestReview")}
            </Button>
          ) : null}
          {reviewError ? <p className="text-sm text-destructive">{t("common.error")}</p> : null}
          {events?.length ? (
            <ul className="space-y-2 border-t pt-3">
              {events.map((event) => <li key={event.id} className="flex flex-wrap justify-between gap-2 text-xs">
                <span>{t(`pi.event.${event.kind}` as DictKey)}</span>
                <span className="text-muted-foreground">{formatRelative(event.created_at)}</span>
              </li>)}
            </ul>
          ) : null}
        </div>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
      {!payments.length ? (
        <p className="mt-3 text-sm text-muted-foreground">{t("pi.noPayments")}</p>
      ) : (
        <div className="mt-4">
        <p className="text-sm text-warning">{t("pi.legacyWarning")}</p>
        <ul className="mt-3 space-y-3">
          {payments.map((p) => {
            const paid = p.payer_id === user?.id;
            return (
              <li key={p.id} className="rounded-2xl border bg-background p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold">
                    {t("pi.legacyEntry", { amount: piAmountLabel(p.amount), name: paid ? providerName : posterName })}
                  </p>
                  <Badge variant={PI_STATUS_VARIANT[p.status] ?? "muted"}>
                    {t(`pi.status.${p.status}` as DictKey)}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{formatRelative(p.created_at)}</p>
                {p.txid ? (
                  <p dir="ltr" className="mt-2 truncate text-xs text-muted-foreground">
                    {t("pi.txid")}: {p.txid}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
        </div>
      )}
    </section>
  );
}
