import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useI18n } from "@/lib/i18n";
import { errorMessage } from "@/lib/api";

const REASONS = ["suspicious_account", "inappropriate_task", "fraudulent_offer", "harassment", "spam", "other"] as const;
type Reason = (typeof REASONS)[number];

export function ReportDialog({
  target,
  trigger,
}: {
  target: { type: "user"; userId: string } | { type: "task"; taskId: string; userId?: string };
  trigger: ReactNode;
}) {
  const { t } = useI18n();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<Reason>(target.type === "task" ? "inappropriate_task" : "suspicious_account");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!user) return;
    setBusy(true);
    const { error } = await supabase.from("reports").insert({
      reporter_id: user.id,
      target_type: target.type,
      target_user_id: target.type === "user" ? target.userId : (target.userId ?? null),
      target_task_id: target.type === "task" ? target.taskId : null,
      reason,
      details: details.trim(),
    });
    setBusy(false);
    if (error) { toast.error(errorMessage(error, t("common.error"))); return; }
    toast.success(t("report.sent"));
    setOpen(false);
    setDetails("");
  }

  if (!user) return null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{target.type === "user" ? t("report.titleUser") : t("report.titleTask")}</DialogTitle>
          <DialogDescription>{t("report.desc")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>{t("report.reason")}</Label>
            <Select value={reason} onValueChange={(v) => setReason(v as Reason)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {REASONS.map((r) => (
                  <SelectItem key={r} value={r}>
                    {t(`reason.${r}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="report-details">
              {t("report.details")} <span className="text-muted-foreground">({t("common.optional")})</span>
            </Label>
            <Textarea
              id="report-details"
              value={details}
              maxLength={3000}
              onChange={(e) => setDetails(e.target.value)}
              placeholder={t("report.detailsPh")}
              rows={4}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            {t("common.cancel")}
          </Button>
          <Button variant="destructive" onClick={submit} disabled={busy}>
            {t("report.send")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
