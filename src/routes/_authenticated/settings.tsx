import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useI18n } from "@/lib/i18n";
import { errorMessage } from "@/lib/api";
import { LoadingBlock, PageHeader } from "@/components/tamora/bits";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({
    meta: [
      { title: "Edit profile — TAMORA" },
      { name: "description", content: "Update your TAMORA profile: skills, services and experience." },
      { property: "og:title", content: "Edit profile — TAMORA" },
      { property: "og:description", content: "Update your TAMORA profile." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const { t } = useI18n();
  const { user, profile } = useAuth();
  const qc = useQueryClient();
  const [form, setForm] = useState({ display_name: "", headline: "", bio: "", skills: "", services: "", experience: "", country: "" });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (profile)
      setForm({
        display_name: profile.display_name,
        headline: profile.headline,
        bio: profile.bio,
        skills: profile.skills.join(", "),
        services: profile.services,
        experience: profile.experience,
        country: profile.country,
      });
  }, [profile]);

  if (!profile || !user) return <LoadingBlock />;
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!form.display_name.trim()) { toast.error(t("settings.nameRequired")); return; }
    setBusy(true);
    const skills = Array.from(new Set(form.skills.split(/[,،]/).map((s) => s.trim()).filter(Boolean))).slice(0, 30);
    const { error } = await supabase
      .from("profiles")
      .update({
        display_name: form.display_name.trim().slice(0, 80),
        headline: form.headline.trim().slice(0, 140),
        bio: form.bio.trim().slice(0, 3000),
        skills,
        services: form.services.trim().slice(0, 3000),
        experience: form.experience.trim().slice(0, 3000),
        country: form.country.trim().slice(0, 80),
      })
      .eq("id", user!.id);
    setBusy(false);
    if (error) { toast.error(errorMessage(error, t("common.error"))); return; }
    toast.success(t("settings.saved"));
    qc.invalidateQueries({ queryKey: ["me"] });
    qc.invalidateQueries({ queryKey: ["profile", user!.id] });
  }

  return (
    <div className="container-page max-w-3xl py-10">
      <PageHeader
        title={t("settings.title")}
        subtitle={t("settings.subtitle")}
        actions={
          <Button asChild variant="outline">
            <Link to="/u/$userId" params={{ userId: user.id }}>
              {t("settings.viewPublic")}
            </Link>
          </Button>
        }
      />
      <form onSubmit={submit} className="space-y-6 rounded-3xl border bg-card p-6 shadow-card sm:p-8">
        <div className="grid gap-6 sm:grid-cols-2">
          <F label={t("settings.displayName")} id="dn">
            <Input id="dn" value={form.display_name} onChange={set("display_name")} maxLength={80} required />
          </F>
          <F label={t("settings.country")} id="country">
            <Input id="country" value={form.country} onChange={set("country")} maxLength={80} />
          </F>
        </div>
        <F label={t("settings.headline")} id="headline">
          <Input id="headline" value={form.headline} onChange={set("headline")} placeholder={t("settings.headlinePh")} maxLength={140} />
        </F>
        <F label={t("settings.bio")} id="bio">
          <Textarea id="bio" rows={4} value={form.bio} onChange={set("bio")} maxLength={3000} />
        </F>
        <F label={t("settings.skills")} id="skills" hint={t("settings.skillsHint")}>
          <Input id="skills" value={form.skills} onChange={set("skills")} />
        </F>
        <F label={t("settings.services")} id="services">
          <Textarea id="services" rows={4} value={form.services} onChange={set("services")} maxLength={3000} />
        </F>
        <F label={t("settings.experience")} id="experience">
          <Textarea id="experience" rows={4} value={form.experience} onChange={set("experience")} maxLength={3000} />
        </F>
        <Button type="submit" size="lg" disabled={busy}>
          {t("common.save")}
        </Button>
      </form>
    </div>
  );
}

function F({ label, id, hint, children }: { label: string; id: string; hint?: string; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
