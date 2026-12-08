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

  const refreshUser = useCallback(async () => {
    const { token, orgId } = getStoredAuth();
    if (!token) {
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
      setUser(null);
      setActiveOrgId(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    if (!loading && !user && pathname !== "/login") {
      router.replace("/login");
    }
  }, [loading, user, pathname, router]);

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
    clearStoredAuth();
    setUser(null);
    setActiveOrgId(null);
    router.push("/login");
  }, [router]);

  const launchDemoSession = useCallback(async () => {
    const res = await apiFetch<{ access_token: string; default_organization_id: string }>(
      "/auth/demo-session",
      { method: "POST", skipOrgHeader: true }
    );
    setStoredAuth(res.access_token, res.default_organization_id);
    await refreshUser();
    notify("Synthetic Demo Workspace (APL-01) ready", "success");
    router.push("/");
  }, [refreshUser, notify, router]);

  const activeOrg =
    user?.organizations.find((o) => o.id === activeOrgId) || user?.organizations[0] || null;

  return (
    <WorkspaceContext.Provider
      value={{
        user,
        activeOrg,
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
