import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useI18n } from "@/lib/i18n";
import { errorMessage } from "@/lib/api";
import { CATEGORY_GROUPS, CURRENCIES } from "@/lib/categories";
import { PageHeader } from "@/components/tamora/bits";
import { validateTaskInput } from "@/lib/task-rules";
import { piAmountForBudget, piAmountLabel } from "@/lib/payment-rules";

export const Route = createFileRoute("/_authenticated/post")({
  head: () => ({
    meta: [
      { title: "Post a task — TAMORA" },
      { name: "description", content: "Describe your task, set a budget and deadline, and receive proposals from providers worldwide." },
      { property: "og:title", content: "Post a task — TAMORA" },
      { property: "og:description", content: "Describe your task and receive proposals on TAMORA." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PostPage,
});

function PostPage() {
  const { t } = useI18n();
  const { user, isActive, profile } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [form, setForm] = useState({ title: "", description: "", category: "", budget: "", currency: "USD", deadline: "", requirements: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const issues = validateTaskInput(form, new Date());
    const errs: Record<string, string> = {};
    for (const [field, key] of Object.entries(issues)) errs[field] = t(key);
    setErrors(errs);
    if (Object.keys(errs).length || !user) return;
    setBusy(true);
    const { data, error } = await supabase
      .from("tasks")
      .insert({
        poster_id: user.id,
        title: form.title.trim(),
        description: form.description.trim(),
        category: form.category,
        budget: Number(form.budget),
        currency: form.currency,
        deadline: form.deadline || null,
        requirements: form.requirements.trim(),
      })
      .select("id")
      .single();
    setBusy(false);
    if (error) { toast.error(errorMessage(error, t("common.error"))); return; }
    toast.success(t("post.published"));
    qc.invalidateQueries({ queryKey: ["tasks"] });
    navigate({ to: "/tasks/$taskId", params: { taskId: data.id } });
  }

  const inactive = profile && !isActive;

  return (
    <div className="container-page max-w-3xl py-10">
      <PageHeader title={t("post.title")} subtitle={t("post.subtitle")} />
      {inactive ? <div className="mb-6 rounded-2xl bg-destructive-soft p-4 text-sm text-destructive">{t("task.accountInactive")}</div> : null}
      <form onSubmit={submit} className="space-y-6 rounded-3xl border bg-card p-6 shadow-card sm:p-8" noValidate>
        <Field label={t("post.fTitle")} error={errors["title"]} htmlFor="title">
          <Input id="title" value={form.title} onChange={(e) => set("title")(e.target.value)} placeholder={t("post.titlePh")} maxLength={140} />
        </Field>
        <Field label={t("post.fDescription")} error={errors["description"]} htmlFor="description">
          <Textarea id="description" rows={7} value={form.description} onChange={(e) => set("description")(e.target.value)} placeholder={t("post.descPh")} maxLength={5000} />
        </Field>
        <div className="grid gap-6 sm:grid-cols-2">
          <Field label={t("post.fCategory")} error={errors["category"]}>
            <Select value={form.category} onValueChange={set("category")}>
              <SelectTrigger aria-label={t("post.fCategory")}>
                <SelectValue placeholder={t("post.chooseCategory")} />
              </SelectTrigger>
              <SelectContent>
                {CATEGORY_GROUPS.map((g) => (
                  <SelectGroup key={g.key}>
                    <SelectLabel>{t(`group.${g.key}`)}</SelectLabel>
                    {g.categories.map((c) => (
                      <SelectItem key={c} value={c}>
                        {t(`cat.${c}`)}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label={t("post.fDeadline")} error={errors["deadline"]} htmlFor="deadline" optional={t("common.optional")}>
            <Input id="deadline" type="date" value={form.deadline} onChange={(e) => set("deadline")(e.target.value)} />
          </Field>
        </div>
        <div className="grid grid-cols-[1fr_120px] gap-4">
          <Field label={t("post.fBudget")} error={errors["budget"]} htmlFor="budget">
            <Input id="budget" type="number" min={1} step="0.01" inputMode="decimal" value={form.budget} onChange={(e) => set("budget")(e.target.value)} />
          </Field>
          <Field label={t("post.fCurrency")}>
            <Select value={form.currency} onValueChange={set("currency")}>
              <SelectTrigger aria-label={t("post.fCurrency")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CURRENCIES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
        {Number(form.budget) > 0 ? (
          <div className="rounded-2xl bg-secondary px-4 py-3 text-sm">
            <p className="font-semibold" dir="ltr">
              {t("pi.priceOnTask", { amount: piAmountLabel(piAmountForBudget(form.budget, form.currency)) })}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">{t("pi.reservedHint")}</p>
          </div>
        ) : null}
        <Field label={t("post.fRequirements")} htmlFor="requirements" optional={t("common.optional")}>
          <Textarea id="requirements" rows={4} value={form.requirements} onChange={(e) => set("requirements")(e.target.value)} placeholder={t("post.reqPh")} maxLength={3000} />
        </Field>
        <Button type="submit" size="xl" variant="highlight" className="w-full sm:w-auto" disabled={busy || !!inactive}>
          {t("post.publish")}
        </Button>
      </form>
    </div>
  );
}

function Field({ label, error, htmlFor, optional, children }: { label: string; error?: string | undefined; htmlFor?: string | undefined; optional?: string | undefined; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={htmlFor}>
        {label} {optional ? <span className="font-normal text-muted-foreground">({optional})</span> : null}
      </Label>
      {children}
      {error ? <p className="text-sm font-medium text-destructive">{error}</p> : null}
    </div>
  );
}
