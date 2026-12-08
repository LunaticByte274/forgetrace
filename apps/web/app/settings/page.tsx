"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Building2, Plus, ShieldCheck, Users } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { useWorkspace } from "@/components/workspace-provider";
import { apiFetch } from "@/lib/api";

interface Member {
  id: string;
  user_id: string;
  email: string;
  full_name: string;
  role: string;
}

export default function SettingsPage() {
  const { user, activeOrg, selectOrg, refreshUser, notify } = useWorkspace();
  const [members, setMembers] = useState<Member[]>([]);
  const [newOrgName, setNewOrgName] = useState("");
  const [creatingOrg, setCreatingOrg] = useState(false);

  const loadMembers = useCallback(async () => {
    if (!activeOrg) return;
    try {
      const list = await apiFetch<Member[]>("/organizations/current/members");
      setMembers(list);
    } catch {
      // ignore if viewer or unavailable
    }
  }, [activeOrg]);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  async function handleCreateOrg(e: React.FormEvent) {
    e.preventDefault();
    if (!newOrgName.trim()) return;
    setCreatingOrg(true);
    try {
      const org = await apiFetch<{ id: string; name: string }>("/organizations", {
        method: "POST",
        body: JSON.stringify({ name: newOrgName.trim() }),
        skipOrgHeader: true,
      });
      await refreshUser();
      selectOrg(org.id);
      setNewOrgName("");
      notify(`Created organization ${org.name}`, "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to create organization", "error");
    } finally {
      setCreatingOrg(false);
    }
  }

  return (
    <AppShell
      title="Workspace & Organization Settings"
      subtitle="Tenant isolation, role-based access control, and industrial safety posture."
    >
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Organizations */}
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Building2 className="h-4 w-4 text-amber-400" />
            Your Organizations
          </div>
          <div className="mt-4 space-y-2.5">
            {user?.organizations.map((org) => (
              <div
                key={org.id}
                className={`flex items-center justify-between rounded-xl border p-3.5 ${
                  org.id === activeOrg?.id
                    ? "border-amber-500/40 bg-amber-500/10"
                    : "border-[var(--border)] bg-[var(--surface-2)]"
                }`}
              >
                <div>
                  <div className="text-sm font-medium text-slate-100">{org.name}</div>
                  <div className="font-mono text-[11px] text-[var(--muted)]">
                    {org.slug} • role: {org.role}
                  </div>
                </div>
                {org.id === activeOrg?.id ? (
                  <span className="rounded bg-amber-500/20 px-2.5 py-1 font-mono text-[10px] text-amber-200">
                    ACTIVE
                  </span>
                ) : (
                  <button
                    onClick={() => selectOrg(org.id)}
                    className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs text-slate-200 hover:bg-white/5"
                  >
                    Switch
                  </button>
                )}
              </div>
            ))}
          </div>

          <form onSubmit={handleCreateOrg} className="mt-5 flex gap-2">
            <input
              value={newOrgName}
              onChange={(e) => setNewOrgName(e.target.value)}
              placeholder="New organization name..."
              className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={creatingOrg}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950"
            >
              <Plus className="h-3.5 w-3.5" /> Create
            </button>
          </form>
        </section>

        {/* Members & Safety */}
        <div className="space-y-6">
          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Users className="h-4 w-4 text-sky-400" />
              Organization Members ({members.length})
            </div>
            <div className="mt-4 space-y-2">
              {members.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <div className="font-medium text-slate-100">{m.full_name}</div>
                    <div className="text-[var(--muted)]">{m.email}</div>
                  </div>
                  <span className="rounded border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-mono text-[10px] uppercase text-sky-300">
                    {m.role}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.06] p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
              <ShieldCheck className="h-4 w-4" />
              Mandatory Industrial Safety & Privacy Policy
            </div>
            <ul className="mt-3 space-y-1.5 text-xs leading-5 text-emerald-100/80">
              <li>• ForgeTrace is strictly read-only with respect to industrial hardware.</li>
              <li>• Customer documents are isolated per tenant and excluded from model training.</li>
              <li>• AI runtime credentials (OpenAI API) are decoupled from development tools.</li>
            </ul>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
