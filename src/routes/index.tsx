import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  FileSearch,
  MessagesSquare,
  Repeat,
  ShieldCheck,
  Sparkles,
  Star,
  Workflow,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { TASK_WITH_PEOPLE, type TaskWithPeople } from "@/lib/api";
import { CATEGORY_GROUPS } from "@/lib/categories";
import { CATEGORY_ICONS } from "@/components/tamora/category-icons";
import { TaskCard } from "@/components/tamora/TaskCard";
import { EmptyState, LoadingBlock } from "@/components/tamora/bits";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "TAMORA — Global marketplace for tasks, services & skills" },
      {
        name: "description",
        content:
          "Post tasks, offer your services and work with skilled freelancers worldwide. Clear delivery workflow, honest reviews and fair dispute handling.",
      },
      { property: "og:title", content: "TAMORA — Global marketplace for tasks, services & skills" },
      {
        property: "og:description",
        content: "Post tasks, offer your services and work with skilled freelancers worldwide.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HomePage,
});


function HomePage() {
  const { t } = useI18n();
  const { data: latest, isLoading } = useQuery({
    queryKey: ["tasks", "latest"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tasks")
        .select(TASK_WITH_PEOPLE)
        .eq("status", "open")
        .order("created_at", { ascending: false })
        .limit(6);
      if (error) throw error;
      return data as unknown as TaskWithPeople[];
    },
  });

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden border-b bg-hero">
        <div className="container-page grid items-center gap-12 py-14 sm:py-20 lg:grid-cols-[1.15fr_1fr]">
          <div>
            <p className="eyebrow">{t("home.eyebrow")}</p>
            <h1 className="mt-4 text-4xl font-extrabold leading-[1.05] sm:text-6xl">{t("home.title")}</h1>
            <p className="mt-5 max-w-xl text-lg text-muted-foreground">{t("home.subtitle")}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="xl" variant="highlight">
                <Link to="/post">{t("home.ctaPost")}</Link>
              </Button>
              <Button asChild size="xl" variant="outline">
                <Link to="/tasks">
                  {t("home.ctaBrowse")}
                  <ArrowRight className="flip-rtl" />
                </Link>
              </Button>
            </div>
            <ul className="mt-8 grid gap-2.5 text-sm sm:grid-cols-3">
              {[t("home.trust1"), t("home.trust2"), t("home.trust3")].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
          <HeroVisual />
        </div>
      </section>

      {/* Latest tasks */}
      <section className="container-page py-16">
        <div className="mb-8 flex items-end justify-between gap-4">
          <h2 className="text-2xl font-bold sm:text-3xl">{t("home.latestTitle")}</h2>
          <Link to="/tasks" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
            {t("common.viewAll")} <ArrowRight className="size-4 flip-rtl" />
          </Link>
        </div>
        {isLoading ? (
          <LoadingBlock />
        ) : latest && latest.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {latest.map((task) => (
              <TaskCard key={task.id} task={task} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<Sparkles className="size-5" />}
            title={t("home.latestEmpty")}
            action={
              <Button asChild variant="highlight">
                <Link to="/post">{t("home.ctaPost")}</Link>
              </Button>
            }
          />
        )}
      </section>

      {/* Categories */}
      <section className="border-y bg-card/60">
        <div className="container-page py-16">
          <h2 className="mb-8 text-2xl font-bold sm:text-3xl">{t("home.categoriesTitle")}</h2>
          <div className="grid gap-8 lg:grid-cols-3">
            {CATEGORY_GROUPS.map((group) => (
              <div key={group.key}>
                <h3 className="eyebrow mb-3">{t(`group.${group.key}`)}</h3>
                <div className="grid gap-2">
                  {group.categories.map((cat) => (
                    <Link
                      key={cat}
                      to="/tasks"
                      search={{ category: cat }}
                      className="group flex items-center gap-3 rounded-xl border bg-background px-4 py-3 text-sm font-medium transition-colors hover:border-primary/40 hover:bg-primary-soft"
                    >
                      <span className="grid size-8 place-items-center rounded-lg bg-primary-soft text-primary group-hover:bg-background [&_svg]:size-4">
                        {CATEGORY_ICONS[cat]}
                      </span>
                      {t(`cat.${cat}`)}
                      <ArrowRight className="ms-auto size-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 flip-rtl" />
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="container-page py-16">
        <h2 className="mb-10 text-2xl font-bold sm:text-3xl">{t("home.howTitle")}</h2>
        <ol className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {(
            [
              ["home.how1Title", "home.how1Desc", <FileSearch key="1" />],
              ["home.how2Title", "home.how2Desc", <BadgeCheck key="2" />],
              ["home.how3Title", "home.how3Desc", <MessagesSquare key="3" />],
              ["home.how4Title", "home.how4Desc", <Star key="4" />],
            ] as const
          ).map(([title, desc, icon], i) => (
            <li key={title} className="relative rounded-2xl border bg-card p-6 shadow-card">
              <span className="font-display text-5xl font-extrabold text-primary/15 tabular">0{i + 1}</span>
              <div className="mt-2 grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground [&_svg]:size-5">
                {icon}
              </div>
              <h3 className="mt-4 text-lg font-bold">{t(title)}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{t(desc)}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Roles + safety */}
      <section className="container-page grid gap-5 pb-4 md:grid-cols-2">
        <div className="rounded-3xl bg-primary p-8 text-primary-foreground">
          <Repeat className="size-8 text-highlight" />
          <h3 className="mt-4 text-2xl font-bold">{t("home.bothTitle")}</h3>
          <p className="mt-3 opacity-85">{t("home.bothDesc")}</p>
        </div>
        <div className="rounded-3xl border bg-highlight-soft p-8">
          <ShieldCheck className="size-8 text-primary" />
          <h3 className="mt-4 text-2xl font-bold">{t("home.safetyTitle")}</h3>
          <p className="mt-3 text-muted-foreground">{t("home.safetyDesc")}</p>
        </div>
      </section>

      {/* Final CTA */}
      <section className="container-page pt-16">
        <div className="flex flex-col items-start justify-between gap-6 rounded-3xl border bg-card p-8 shadow-card sm:flex-row sm:items-center sm:p-10">
          <div>
            <h2 className="text-2xl font-bold sm:text-3xl">{t("home.finalTitle")}</h2>
            <p className="mt-2 text-muted-foreground">{t("home.finalDesc")}</p>
          </div>
          <Button asChild size="xl">
            <Link to="/post">
              {t("home.ctaPost")}
              <ArrowRight className="flip-rtl" />
            </Link>
          </Button>
        </div>
      </section>
    </>
  );
}

function HeroVisual() {
  const { t } = useI18n();
  return (
    <div className="relative mx-auto w-full max-w-md" aria-hidden>
      <div className="absolute -inset-4 rotate-3 rounded-[2rem] bg-primary/10" />
      <div className="relative rounded-3xl border bg-card p-6 shadow-lift">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
            <span className="size-2 animate-pulse rounded-full bg-success" />
            {t("home.cardLabel")}
          </span>
          <span className="rounded-full bg-highlight-soft px-2.5 py-0.5 text-xs font-semibold text-highlight-foreground">
            {t("home.cardStatus")}
          </span>
        </div>
        <p className="mt-4 font-display text-xl font-bold leading-snug">{t("home.cardTitle")}</p>
        <div className="mt-4 flex items-center gap-3 rounded-xl bg-secondary p-3 text-sm">
          <Workflow className="size-4 text-primary" />
          {t("home.cardSubmitted")}
        </div>
        <div className="mt-4 space-y-2">
          {[78, 92, 64].map((w, i) => (
            <div key={i} className="h-2 rounded-full bg-muted" style={{ width: `${w}%` }} />
          ))}
        </div>
        <div className="mt-6 grid grid-cols-2 gap-2">
          <span className="rounded-lg bg-primary py-2.5 text-center text-sm font-semibold text-primary-foreground">
            {t("home.cardAccept")}
          </span>
          <span className="rounded-lg border py-2.5 text-center text-sm font-semibold">{t("home.cardRevise")}</span>
        </div>
      </div>
      <div className="absolute -bottom-6 -start-4 flex items-center gap-2 rounded-2xl border bg-card px-4 py-3 shadow-lift">
        <div className="flex">
          {[1, 2, 3, 4, 5].map((i) => (
            <Star key={i} className="size-4 fill-highlight text-highlight" />
          ))}
        </div>
        <span className="text-sm font-bold tabular">5.0</span>
      </div>
    </div>
  );
}
