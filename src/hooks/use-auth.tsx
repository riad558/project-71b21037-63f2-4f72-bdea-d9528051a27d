import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { Profile } from "@/lib/api";

export const AFTER_AUTH_KEY = "tamora-after-auth";

export function safeRedirect(value: string | undefined | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return "/";
  return value;
}

type AuthValue = {
  user: User | null;
  ready: boolean;
  profile: Profile | null;
  isAdmin: boolean;
  isActive: boolean;
};

const AuthContext = createContext<AuthValue>({ user: null, ready: false, profile: null, isAdmin: false, isActive: false });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const router = useRouter();
  const queryClient = useQueryClient();

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null);
      setReady(true);
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      if (event === "SIGNED_IN") {
        const next = window.sessionStorage.getItem(AFTER_AUTH_KEY);
        if (next) {
          window.sessionStorage.removeItem(AFTER_AUTH_KEY);
          if (safeRedirect(next) !== "/" && window.location.pathname === "/") router.history.push(safeRedirect(next));
        }
      }
      router.invalidate();
      if (event !== "SIGNED_OUT") queryClient.invalidateQueries();
    });
    supabase.auth.getSession().then(({ data: s }) => {
      setUser(s.session?.user ?? null);
      setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, [router, queryClient]);

  const { data: me } = useQuery({
    queryKey: ["me", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const [profileRes, rolesRes] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", user!.id).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", user!.id),
      ]);
      if (profileRes.error) throw profileRes.error;
      return {
        profile: profileRes.data,
        isAdmin: (rolesRes.data ?? []).some((r) => r.role === "admin"),
      };
    },
  });

  const value: AuthValue = {
    user,
    ready,
    profile: user ? (me?.profile ?? null) : null,
    isAdmin: user ? !!me?.isAdmin : false,
    isActive: user ? me?.profile?.status === "active" : false,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
