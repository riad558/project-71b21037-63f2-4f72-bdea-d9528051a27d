import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { AFTER_AUTH_KEY, safeRedirect, useAuth } from "@/hooks/use-auth";
import { useI18n } from "@/lib/i18n";
import { errorMessage } from "@/lib/api";
import { Logo } from "@/components/tamora/bits";

type Mode = "signin" | "signup" | "forgot";

export const Route = createFileRoute("/auth")({
  validateSearch: (search: Record<string, unknown>): { redirect?: string | undefined; mode?: Mode | undefined } => ({
    redirect: typeof search["redirect"] === "string" ? search["redirect"] : undefined,
    mode: search["mode"] === "signup" || search["mode"] === "forgot" ? search["mode"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Sign in — TAMORA" },
      { name: "description", content: "Sign in or create your TAMORA account to post tasks and offer services." },
      { property: "og:title", content: "Sign in — TAMORA" },
      { property: "og:description", content: "Sign in or create your TAMORA account to post tasks and offer services." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function GoogleLogo() {
  return (
    <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="18" height="18">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
    </svg>
  );
}

function AuthPage() {
  const { t } = useI18n();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const { user, ready } = useAuth();
  const [mode, setMode] = useState<Mode>(search.mode ?? "signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const target = safeRedirect(search.redirect);

  useEffect(() => {
    if (ready && user) {
      window.sessionStorage.removeItem(AFTER_AUTH_KEY);
      if (target === "/") navigate({ to: "/dashboard", replace: true });
      else window.location.assign(target);
    }
  }, [ready, user, target, navigate]);

  async function google() {
    setBusy(true);
    window.sessionStorage.setItem(AFTER_AUTH_KEY, target === "/" ? "/dashboard" : target);
    const result = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin });
    if (result.error) {
      setBusy(false);
      toast.error(errorMessage(result.error, t("common.error")));
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setNotice(null);
    if (mode !== "forgot" && password.length < 8) { toast.error(t("auth.passwordMin")); return; }
    setBusy(true);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin, data: { display_name: name.trim() } },
        });
        if (error) throw error;
        if (!data.session) setNotice(t("auth.checkEmail"));
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setNotice(t("auth.resetSent"));
      }
    } catch (err) {
      toast.error(errorMessage(err, t("common.error")));
    } finally {
      setBusy(false);
    }
  }

  const title = mode === "signin" ? t("auth.signInTitle") : mode === "signup" ? t("auth.signUpTitle") : t("auth.forgotTitle");

  return (
    <div className="bg-hero">
      <div className="container-page flex min-h-[calc(100vh-4rem)] items-center justify-center py-12">
        <div className="w-full max-w-md rounded-3xl border bg-card p-6 shadow-lift sm:p-8">
          <Logo className="mb-6" />
          <h1 className="text-2xl font-bold">{title}</h1>
          {mode !== "forgot" ? <p className="mt-1 text-sm text-muted-foreground">{t("auth.subtitle")}</p> : null}

          {notice ? (
            <div className="mt-6 rounded-xl bg-success-soft p-4 text-sm font-medium text-success" role="status">
              {notice}
            </div>
          ) : null}

          {mode !== "forgot" ? (
            <>
              <button
                type="button"
                onClick={google}
                disabled={busy}
                className="btn-google mt-6 inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-lg px-3 text-sm font-medium transition-colors disabled:opacity-60"
              >
                <GoogleLogo />
                {t("auth.google")}
              </button>
              <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
                <span className="h-px flex-1 bg-border" />
                {t("auth.or")}
                <span className="h-px flex-1 bg-border" />
              </div>
            </>
          ) : (
            <div className="h-6" />
          )}

          <form onSubmit={submit} className="space-y-4">
            {mode === "signup" ? (
              <div className="space-y-2">
                <Label htmlFor="name">{t("auth.name")}</Label>
                <Input id="name" value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" maxLength={80} />
              </div>
            ) : null}
            <div className="space-y-2">
              <Label htmlFor="email">{t("auth.email")}</Label>
              <Input id="email" type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
            </div>
            {mode !== "forgot" ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password">{t("auth.password")}</Label>
                  {mode === "signin" ? (
                    <button type="button" onClick={() => setMode("forgot")} className="text-xs font-medium text-primary hover:underline">
                      {t("auth.forgot")}
                    </button>
                  ) : null}
                </div>
                <Input
                  id="password"
                  type="password"
                  dir="ltr"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={8}
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                />
              </div>
            ) : null}
            <Button type="submit" size="lg" className="w-full" disabled={busy}>
              {mode === "signin" ? t("auth.signIn") : mode === "signup" ? t("auth.signUp") : t("auth.sendReset")}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            {mode === "signin" ? (
              <>
                {t("auth.noAccount")}{" "}
                <button className="font-semibold text-primary hover:underline" onClick={() => setMode("signup")}>
                  {t("auth.switchSignUp")}
                </button>
              </>
            ) : mode === "signup" ? (
              <>
                {t("auth.haveAccount")}{" "}
                <button className="font-semibold text-primary hover:underline" onClick={() => setMode("signin")}>
                  {t("auth.switchSignIn")}
                </button>
              </>
            ) : (
              <button className="font-semibold text-primary hover:underline" onClick={() => setMode("signin")}>
                {t("auth.backToSignIn")}
              </button>
            )}
          </p>
          <p className="mt-4 text-center">
            <Link to="/" className="text-xs text-muted-foreground hover:text-foreground">
              ← TAMORA
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
