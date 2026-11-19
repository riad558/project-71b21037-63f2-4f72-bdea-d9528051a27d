import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Languages, LayoutDashboard, LogOut, Menu, Plus, Search, Shield, UserRound, UserPen } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useI18n } from "@/lib/i18n";
import { Logo, UserAvatar } from "./bits";

export function useSignOut() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  };
}

function LangToggle({ className }: { className?: string }) {
  const { t, toggle } = useI18n();
  return (
    <Button variant="ghost" size="sm" onClick={toggle} aria-label={t("lang.switchLabel")} className={className}>
      <Languages />
      <span>{t("lang.switch")}</span>
    </Button>
  );
}

export function SiteHeader() {
  const { t, dir } = useI18n();
  const { user, profile, isAdmin } = useAuth();
  const signOut = useSignOut();
  const queryClient = useQueryClient();
  const [mobileOpen, setMobileOpen] = useState(false);

  const { data: unread = 0 } = useQuery({
    queryKey: ["notifications-unread", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { count } = await supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user!.id)
        .eq("read", false);
      return count ?? 0;
    },
  });

  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel(`notif-${user.id}-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` },
        () => {
          queryClient.invalidateQueries({ queryKey: ["notifications-unread"] });
          queryClient.invalidateQueries({ queryKey: ["notifications"] });
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, queryClient]);

  const navLink =
    "rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground";
  const activeNav = { className: "text-foreground bg-secondary" };

  return (
    <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur">
      <div className="container-page flex h-16 items-center gap-3">
        <Link to="/" className="shrink-0" aria-label="TAMORA">
          <Logo />
        </Link>
        <nav className="ms-4 hidden items-center gap-1 md:flex">
          <Link to="/tasks" className={navLink} activeProps={activeNav}>
            {t("nav.browse")}
          </Link>
          {user ? (
            <Link to="/dashboard" className={navLink} activeProps={activeNav}>
              {t("nav.dashboard")}
            </Link>
          ) : null}
          {isAdmin ? (
            <Link to="/admin" className={navLink} activeProps={activeNav}>
              {t("nav.admin")}
            </Link>
          ) : null}
        </nav>
        <div className="ms-auto flex items-center gap-1.5">
          <LangToggle className="hidden sm:inline-flex" />
          <Button asChild variant="highlight" size="sm" className="hidden sm:inline-flex">
            <Link to="/post">
              <Plus />
              {t("nav.post")}
            </Link>
          </Button>
          {user ? (
            <>
              <Button asChild variant="ghost" size="icon" className="relative" aria-label={t("dash.notifications")}>
                <Link to="/dashboard" search={{ tab: "notifications" }}>
                  <Bell />
                  {unread > 0 ? (
                    <span className="absolute -top-0.5 end-0.5 grid min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">
                      {unread > 9 ? "9+" : unread}
                    </span>
                  ) : null}
                </Link>
              </Button>
              <DropdownMenu dir={dir}>
                <DropdownMenuTrigger className="hidden rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:block">
                  <UserAvatar name={profile?.display_name} url={profile?.avatar_url} />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel className="truncate">{profile?.display_name || user.email}</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link to="/dashboard">
                      <LayoutDashboard /> {t("nav.dashboard")}
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/u/$userId" params={{ userId: user.id }}>
                      <UserRound /> {t("nav.profile")}
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/settings">
                      <UserPen /> {t("nav.editProfile")}
                    </Link>
                  </DropdownMenuItem>
                  {isAdmin ? (
                    <DropdownMenuItem asChild>
                      <Link to="/admin">
                        <Shield /> {t("nav.admin")}
                      </Link>
                    </DropdownMenuItem>
                  ) : null}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={signOut}>
                    <LogOut /> {t("nav.signOut")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : (
            <Button asChild variant="default" size="sm" className="hidden md:inline-flex">
              <Link to="/auth">{t("nav.signIn")}</Link>
            </Button>
          )}
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="md:hidden" aria-label={t("nav.menu")}>
                <Menu />
              </Button>
            </SheetTrigger>
            <SheetContent side={dir === "rtl" ? "left" : "right"} className="w-72">
              <SheetHeader>
                <SheetTitle className="text-start">
                  <Logo />
                </SheetTitle>
              </SheetHeader>
              <nav className="mt-2 flex flex-col gap-1 px-4" onClick={() => setMobileOpen(false)}>
                {user ? (
                  <div className="mb-3 flex items-center gap-3 rounded-xl bg-secondary p-3">
                    <UserAvatar name={profile?.display_name} url={profile?.avatar_url} />
                    <span className="truncate font-semibold">{profile?.display_name || user.email}</span>
                  </div>
                ) : null}
                <MobileLink to="/tasks" icon={<Search />} label={t("nav.browse")} />
                <MobileLink to="/post" icon={<Plus />} label={t("nav.post")} />
                {user ? (
                  <>
                    <MobileLink to="/dashboard" icon={<LayoutDashboard />} label={t("nav.dashboard")} />
                    <MobileLink to="/settings" icon={<UserPen />} label={t("nav.editProfile")} />
                    <Link
                      to="/u/$userId"
                      params={{ userId: user.id }}
                      className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-secondary [&_svg]:size-4"
                    >
                      <UserRound /> {t("nav.profile")}
                    </Link>
                    {isAdmin ? <MobileLink to="/admin" icon={<Shield />} label={t("nav.admin")} /> : null}
                  </>
                ) : null}
              </nav>
              <div className="mt-4 flex flex-col gap-2 border-t px-4 pt-4">
                <LangToggle className="justify-start" />
                {user ? (
                  <Button variant="outline" onClick={signOut} className="justify-start">
                    <LogOut /> {t("nav.signOut")}
                  </Button>
                ) : (
                  <Button asChild onClick={() => setMobileOpen(false)}>
                    <Link to="/auth">{t("nav.signIn")}</Link>
                  </Button>
                )}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}

function MobileLink({ to, icon, label }: { to: "/tasks" | "/post" | "/dashboard" | "/settings" | "/admin"; icon: ReactNode; label: string }) {
  return (
    <Link
      to={to}
      className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-secondary [&_svg]:size-4"
      activeProps={{ className: "bg-secondary text-primary" }}
    >
      {icon} {label}
    </Link>
  );
}

export function SiteFooter() {
  const { t } = useI18n();
  return (
    <footer className="mt-20 border-t bg-ink text-ink-foreground">
      <div className="container-page flex flex-col gap-6 py-10 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <Logo />
          <p className="max-w-sm text-sm opacity-75">{t("footer.tagline")}</p>
        </div>
        <div className="flex flex-col gap-3 text-sm sm:items-end">
          <div className="flex gap-4">
            <Link to="/tasks" className="opacity-80 hover:opacity-100">
              {t("nav.browse")}
            </Link>
            <Link to="/post" className="opacity-80 hover:opacity-100">
              {t("nav.post")}
            </Link>
          </div>
          <p className="opacity-60">{t("footer.rights", { year: new Date().getFullYear() })}</p>
        </div>
      </div>
    </footer>
  );
}
