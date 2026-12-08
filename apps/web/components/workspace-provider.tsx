"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { apiFetch, clearStoredAuth, getStoredAuth, setStoredAuth } from "@/lib/api";
import type { CurrentUser, OrgSummary } from "@/lib/types";

interface Toast {
  id: string;
  message: string;
  tone: "info" | "success" | "error";
}

interface WorkspaceContextValue {
  user: CurrentUser | null;
  activeOrg: OrgSummary | null;
  isGuestSession: boolean;
  loading: boolean;
  refreshUser: () => Promise<void>;
  selectOrg: (orgId: string) => void;
  logout: () => void;
  launchDemoSession: () => Promise<void>;
  notify: (message: string, tone?: "info" | "success" | "error") => void;
  toasts: Toast[];
  dismissToast: (id: string) => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | undefined>(undefined);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [activeOrgId, setActiveOrgId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const router = useRouter();
  const pathname = usePathname();

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (message: string, tone: "info" | "success" | "error" = "info") => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, message, tone }]);
      setTimeout(() => dismissToast(id), 4500);
    },
    [dismissToast]
  );

  const provisionGuestWorkspace = useCallback(async () => {
    const res = await apiFetch<{ access_token: string; default_organization_id: string }>(
      "/auth/demo-session",
      { method: "POST", skipOrgHeader: true }
    );
    setStoredAuth(res.access_token, res.default_organization_id);
    const me = await apiFetch<CurrentUser>("/auth/me", { skipOrgHeader: true });
    setUser(me);
    setActiveOrgId(res.default_organization_id || me.organizations[0]?.id || null);
  }, []);

  const refreshUser = useCallback(async () => {
    const { token, orgId } = getStoredAuth();
    const explicitLogout =
      typeof window !== "undefined" &&
      window.sessionStorage.getItem("ft_explicit_logout") === "1";

    if (!token) {
      if (pathname !== "/login" && !explicitLogout) {
        try {
          await provisionGuestWorkspace();
        } catch {
          setUser(null);
          setActiveOrgId(null);
        } finally {
          setLoading(false);
        }
        return;
      }
      setUser(null);
      setActiveOrgId(null);
      setLoading(false);
      return;
    }

    try {
      const me = await apiFetch<CurrentUser>("/auth/me", { skipOrgHeader: true });
      setUser(me);
      const validOrg =
        me.organizations.find((o) => o.id === orgId) || me.organizations[0] || null;
      if (validOrg) {
        setActiveOrgId(validOrg.id);
        setStoredAuth(token, validOrg.id);
      }
    } catch {
      clearStoredAuth();
      if (pathname !== "/login") {
        try {
          await provisionGuestWorkspace();
        } catch {
          setUser(null);
          setActiveOrgId(null);
        }
      } else {
        setUser(null);
        setActiveOrgId(null);
      }
    } finally {
      setLoading(false);
    }
  }, [pathname, provisionGuestWorkspace]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const selectOrg = useCallback(
    (orgId: string) => {
      const { token } = getStoredAuth();
      if (token) setStoredAuth(token, orgId);
      setActiveOrgId(orgId);
      notify("Switched active organization workspace", "info");
    },
    [notify]
  );

  const logout = useCallback(() => {
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem("ft_explicit_logout", "1");
    }
    clearStoredAuth();
    setUser(null);
    setActiveOrgId(null);
    router.push("/login");
  }, [router]);

  const launchDemoSession = useCallback(async () => {
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem("ft_explicit_logout");
    }
    await provisionGuestWorkspace();
    notify("Entered ForgeTrace Workspace (APL-01, CNC-04, WLD-02)", "success");
    router.push("/");
  }, [provisionGuestWorkspace, notify, router]);

  const activeOrg =
    user?.organizations.find((o) => o.id === activeOrgId) || user?.organizations[0] || null;
  const isGuestSession = user?.email === "demo.engineer@forgetrace.io";

  return (
    <WorkspaceContext.Provider
      value={{
        user,
        activeOrg,
        isGuestSession,
        loading,
        refreshUser,
        selectOrg,
        logout,
        launchDemoSession,
        notify,
        toasts,
        dismissToast,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspace must be used inside WorkspaceProvider");
  return ctx;
}
