import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Flag, MapPin, UserPen } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useI18n } from "@/lib/i18n";
import { averageRating, MINI_PROFILE, TASK_WITH_PEOPLE, type MiniProfile, type Review, type TaskWithPeople } from "@/lib/api";
import { EmptyState, LoadingBlock, Stars, UserAvatar } from "@/components/tamora/bits";
import { ReportDialog } from "@/components/tamora/ReportDialog";
import { TaskCard } from "@/components/tamora/TaskCard";

export const Route = createFileRoute("/u/$userId")({
  head: () => ({
    meta: [
      { title: "Member profile — TAMORA" },
      { name: "description", content: "Skills, services, experience and reviews of a TAMORA member." },
      { property: "og:title", content: "Member profile — TAMORA" },
      { property: "og:description", content: "Skills, services, experience and reviews of a TAMORA member." },
      { property: "og:type", content: "profile" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ProfilePage,
});

type ReviewWithPeople = Review & { reviewer: MiniProfile | null; task: { id: string; title: string; poster_id: string } | null };

function ProfilePage() {
  const { userId } = Route.useParams();
  const { t, formatDate, formatRelative, formatNumber } = useI18n();
  const { user } = useAuth();

  const { data, isLoading } = useQuery({
    queryKey: ["profile", userId],
    queryFn: async () => {
      const [p, r, tasks] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
        supabase
          .from("reviews")
          .select(`*, reviewer:profiles!reviews_reviewer_id_fkey(${MINI_PROFILE}), task:tasks(id, title, poster_id)`)
          .eq("reviewee_id", userId)
          .order("created_at", { ascending: false }),
        supabase.from("tasks").select(TASK_WITH_PEOPLE).eq("poster_id", userId).eq("status", "open").order("created_at", { ascending: false }).limit(6),
      ]);
      if (p.error) throw p.error;
      return {
        profile: p.data,
        reviews: (r.data ?? []) as unknown as ReviewWithPeople[],
        tasks: (tasks.data ?? []) as unknown as TaskWithPeople[],
      };
    },
  });

  if (isLoading) return <LoadingBlock />;
  const profile = data?.profile;
  if (!profile) return <div className="container-page py-16"><EmptyState title={t("profile.notFound")} /></div>;

  const reviews = data.reviews;
  const avg = averageRating(reviews);
  const isMe = user?.id === profile.id;
  const hasDetails = profile.bio || profile.services || profile.experience || profile.skills.length;

  return (
    <div className="container-page py-10">
      <div className="grid gap-8 lg:grid-cols-[320px_1fr]">
        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <div className="rounded-3xl border bg-card p-6 text-center shadow-card">
            <UserAvatar name={profile.display_name} url={profile.avatar_url} className="mx-auto size-24 text-2xl" />
            <h1 className="mt-4 text-2xl font-bold">{profile.display_name || t("common.anonymous")}</h1>
            {profile.headline ? <p className="mt-1 text-sm text-muted-foreground">{profile.headline}</p> : null}
            {reviews.length ? (
              <div className="mt-3 flex items-center justify-center gap-2 text-sm">
                <Stars value={avg} />
                <span className="font-semibold tabular">{t("profile.ratingSummary", { avg: formatNumber(avg, 1), n: reviews.length })}</span>
              </div>
            ) : null}
            <div className="mt-4 flex flex-wrap justify-center gap-2 text-xs text-muted-foreground">
              {profile.country ? (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3.5" /> {profile.country}
                </span>
              ) : null}
              <span>{t("profile.memberSince", { date: formatDate(profile.created_at) })}</span>
            </div>
            {profile.status !== "active" ? (
              <Badge variant="danger" className="mt-4">
                {profile.status === "suspended" ? t("profile.suspended") : t("profile.restricted")}
              </Badge>
            ) : null}
            <div className="mt-5">
              {isMe ? (
                <Button asChild variant="outline" className="w-full">
                  <Link to="/settings">
                    <UserPen /> {t("profile.edit")}
                  </Link>
                </Button>
              ) : user ? (
                <ReportDialog
                  target={{ type: "user", userId: profile.id }}
                  trigger={
                    <Button variant="ghost" size="sm" className="text-muted-foreground">
                      <Flag /> {t("profile.report")}
                    </Button>
                  }
                />
              ) : null}
            </div>
          </div>
          {profile.skills.length ? (
            <div className="rounded-3xl border bg-card p-6 shadow-card">
              <h2 className="text-sm font-bold">{t("profile.skills")}</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {profile.skills.map((s) => (
                  <Badge key={s} variant="primary">
                    {s}
                  </Badge>
                ))}
              </div>
            </div>
          ) : null}
        </aside>

        <div className="space-y-6">
          <div className="space-y-6 rounded-3xl border bg-card p-6 shadow-card sm:p-8">
            {!hasDetails ? <p className="text-sm text-muted-foreground">{t("profile.empty")}</p> : null}
            {profile.bio ? <Section title={t("profile.about")} body={profile.bio} /> : null}
            {profile.services ? <Section title={t("profile.services")} body={profile.services} /> : null}
            {profile.experience ? <Section title={t("profile.experience")} body={profile.experience} /> : null}
          </div>

          <section className="rounded-3xl border bg-card p-6 shadow-card sm:p-8">
            <h2 className="text-xl font-bold">
              {t("profile.reviews")} <span className="text-muted-foreground">({reviews.length})</span>
            </h2>
            {!reviews.length ? (
              <p className="mt-4 text-sm text-muted-foreground">{t("profile.noReviews")}</p>
            ) : (
              <ul className="mt-5 divide-y">
                {reviews.map((r) => (
                  <li key={r.id} className="py-5 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-3">
                      <Link to="/u/$userId" params={{ userId: r.reviewer_id }} className="flex items-center gap-3">
                        <UserAvatar name={r.reviewer?.display_name} url={r.reviewer?.avatar_url} className="size-9" />
                        <div>
                          <p className="font-semibold">{r.reviewer?.display_name}</p>
                          <p className="text-xs text-muted-foreground">
                            {r.task?.poster_id === r.reviewer_id ? t("ws.poster") : t("ws.provider")} · {formatRelative(r.created_at)}
                          </p>
                        </div>
                      </Link>
                      <Stars value={r.rating} />
                    </div>
                    {r.comment ? <p dir="auto" className="mt-3 whitespace-pre-line text-sm leading-relaxed">{r.comment}</p> : null}
                    {r.task ? (
                      <Link to="/tasks/$taskId" params={{ taskId: r.task.id }} className="mt-2 inline-block text-xs font-medium text-primary hover:underline">
                        {r.task.title}
                      </Link>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {data.tasks.length ? (
            <section>
              <h2 className="mb-4 text-xl font-bold">{t("profile.openTasks", { name: profile.display_name })}</h2>
              <div className="grid gap-5 sm:grid-cols-2">
                {data.tasks.map((task) => (
                  <TaskCard key={task.id} task={task} />
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function Section({ title, body }: { title: string; body: string }) {
  return (
    <div>
      <h2 className="text-lg font-bold">{title}</h2>
      <p dir="auto" className="mt-2 whitespace-pre-line leading-relaxed text-foreground/90">{body}</p>
    </div>
  );
}
