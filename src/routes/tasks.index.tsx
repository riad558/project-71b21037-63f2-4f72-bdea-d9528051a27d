import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { TASK_WITH_PEOPLE, type TaskWithPeople } from "@/lib/api";
import { CATEGORY_GROUPS, isCategory, type CategoryKey } from "@/lib/categories";
import { TaskCard } from "@/components/tamora/TaskCard";
import { EmptyState, LoadingBlock, PageHeader } from "@/components/tamora/bits";

const SORTS = ["newest", "budget_high", "budget_low", "deadline"] as const;
type Sort = (typeof SORTS)[number];

type BrowseSearch = {
  q?: string | undefined;
  category?: CategoryKey | undefined;
  min?: number | undefined;
  max?: number | undefined;
  sort?: Sort | undefined;
};

function num(v: unknown): number | undefined {
  const n = Number(v);
  return v !== undefined && v !== "" && Number.isFinite(n) && n >= 0 ? n : undefined;
}

export const Route = createFileRoute("/tasks/")({
  validateSearch: (s: Record<string, unknown>): BrowseSearch => ({
    q: typeof s["q"] === "string" && s["q"].trim() ? s["q"].slice(0, 100) : undefined,
    category: isCategory(s["category"]) ? s["category"] : undefined,
    min: num(s["min"]),
    max: num(s["max"]),
    sort: SORTS.includes(s["sort"] as Sort) ? (s["sort"] as Sort) : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Browse tasks — TAMORA" },
      { name: "description", content: "Find open tasks in design, writing, translation, development, tutoring, home help and more." },
      { property: "og:title", content: "Browse tasks — TAMORA" },
      { property: "og:description", content: "Find open tasks that match your skills on TAMORA." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: BrowsePage,
});

function BrowsePage() {
  const { t } = useI18n();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/tasks/" });
  const [q, setQ] = useState(search.q ?? "");
  const [min, setMin] = useState(search.min?.toString() ?? "");
  const [max, setMax] = useState(search.max?.toString() ?? "");

  useEffect(() => {
    setQ(search.q ?? "");
    setMin(search.min?.toString() ?? "");
    setMax(search.max?.toString() ?? "");
  }, [search.q, search.min, search.max]);

  const { data, isLoading } = useQuery({
    queryKey: ["tasks", "browse", search],
    queryFn: async () => {
      let query = supabase.from("tasks").select(TASK_WITH_PEOPLE).eq("status", "open");
      if (search.category) query = query.eq("category", search.category);
      if (search.min !== undefined) query = query.gte("budget", search.min);
      if (search.max !== undefined) query = query.lte("budget", search.max);
      if (search.q) {
        const term = search.q.replace(/[%,()]/g, " ").trim();
        if (term) query = query.or(`title.ilike.%${term}%,description.ilike.%${term}%`);
      }
      const sort = search.sort ?? "newest";
      if (sort === "budget_high") query = query.order("budget", { ascending: false });
      else if (sort === "budget_low") query = query.order("budget", { ascending: true });
      else if (sort === "deadline") query = query.order("deadline", { ascending: true, nullsFirst: false });
      else query = query.order("created_at", { ascending: false });
      const { data, error } = await query.limit(60);
      if (error) throw error;
      return data as unknown as TaskWithPeople[];
    },
  });

  function apply(e?: FormEvent) {
    e?.preventDefault();
    navigate({
      search: (prev) => ({ ...prev, q: q.trim() || undefined, min: num(min), max: num(max) }),
    });
  }

  const hasFilters = !!(search.q || search.category || search.min !== undefined || search.max !== undefined);

  return (
    <div className="container-page py-10">
      <PageHeader title={t("browse.title")} subtitle={t("browse.subtitle")} />

      <form onSubmit={apply} className="mb-8 grid gap-3 rounded-2xl border bg-card p-4 shadow-card md:grid-cols-[1fr_auto]">
        <div className="relative">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("browse.search")} className="h-11 ps-9" />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap">
          <Select
            value={search.category ?? "all"}
            onValueChange={(v) => navigate({ search: (prev) => ({ ...prev, category: v === "all" ? undefined : (v as CategoryKey) }) })}
          >
            <SelectTrigger className="h-11 col-span-2 sm:w-52">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("common.allCategories")}</SelectItem>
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
          <Input type="number" min={0} inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)} placeholder={t("browse.minBudget")} className="h-11 sm:w-32" aria-label={t("browse.minBudget")} />
          <Input type="number" min={0} inputMode="decimal" value={max} onChange={(e) => setMax(e.target.value)} placeholder={t("browse.maxBudget")} className="h-11 sm:w-32" aria-label={t("browse.maxBudget")} />
          <Select value={search.sort ?? "newest"} onValueChange={(v) => navigate({ search: (prev) => ({ ...prev, sort: v === "newest" ? undefined : (v as Sort) }) })}>
            <SelectTrigger className="h-11 sm:w-44" aria-label={t("browse.sort")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SORTS.map((s) => (
                <SelectItem key={s} value={s}>
                  {t(`browse.sort.${s}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button type="submit" className="h-11">
            <SlidersHorizontal />
            {t("browse.apply")}
          </Button>
        </div>
      </form>

      <div className="mb-4 flex items-center justify-between text-sm text-muted-foreground">
        <span>{data ? t("browse.results", { n: data.length }) : ""}</span>
        {hasFilters ? (
          <Link to="/tasks" search={{}} className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
            <X className="size-4" />
            {t("browse.clear")}
          </Link>
        ) : null}
      </div>

      {isLoading ? (
        <LoadingBlock />
      ) : data && data.length ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {data.map((task) => (
            <TaskCard key={task.id} task={task} />
          ))}
        </div>
      ) : (
        <EmptyState icon={<Search className="size-5" />} title={t("browse.empty")} />
      )}
    </div>
  );
}
