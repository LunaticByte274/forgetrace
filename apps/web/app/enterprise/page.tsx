"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bot, Building2, Eye, Play, Plus, Power, ShieldCheck, Trash2, Webhook } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Modal } from "@/components/ui-primitives";
import { useWorkspace } from "@/components/workspace-provider";
import { apiFetch } from "@/lib/api";

interface SiteItem {
  id: string;
  name: string;
  location?: string | null;
  description?: string | null;
  machine_count: number;
  project_count: number;
}

interface AgentItem {
  id: string;
  agent_type: string;
  name: string;
  description: string;
  allowed_scopes: string[];
  ot_write_permitted: boolean;
  is_enabled: boolean;
  last_run_summary?: string | null;
  last_run_at?: string | null;
}

interface IntegrationItem {
  id: string;
  name: string;
  system_type: string;
  endpoint_url: string;
  subscribed_events: string[];
  is_enabled: boolean;
  last_status?: string | null;
}

export default function EnterprisePage() {
  const { activeOrg, notify } = useWorkspace();
  const [sites, setSites] = useState<SiteItem[]>([]);
  const [agents, setAgents] = useState<AgentItem[]>([]);
  const [integrations, setIntegrations] = useState<IntegrationItem[]>([]);

  const [siteModal, setSiteModal] = useState(false);
  const [siteForm, setSiteForm] = useState({ name: "", location: "", description: "" });

  const [intModal, setIntModal] = useState(false);
  const [intForm, setIntForm] = useState({
    name: "",
    system_type: "cmms",
    endpoint_url: "https://cmms.example.com/webhooks/forgetrace",
  });

  const [previewPayload, setPreviewPayload] = useState<Record<string, unknown> | null>(null);

  const loadAll = useCallback(async () => {
    if (!activeOrg) return;
    try {
      const [sList, aList, iList] = await Promise.all([
        apiFetch<SiteItem[]>("/enterprise/sites"),
        apiFetch<AgentItem[]>("/enterprise/agents"),
        apiFetch<IntegrationItem[]>("/enterprise/integrations"),
      ]);
      setSites(sList);
      setAgents(aList);
      setIntegrations(iList);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to load enterprise modules", "error");
    }
  }, [activeOrg, notify]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleRunAgent(agentId: string) {
    try {
      const res = await apiFetch<{ summary: string }>(`/enterprise/agents/${agentId}/run`, {
        method: "POST",
      });
      notify(res.summary, "success");
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Agent execution failed", "error");
    }
  }

  async function handleToggleAgent(agentId: string) {
    try {
      await apiFetch(`/enterprise/agents/${agentId}/toggle`, { method: "POST" });
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Toggle failed", "error");
    }
  }

  async function handleCreateSite(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch("/enterprise/sites", {
        method: "POST",
        body: JSON.stringify(siteForm),
      });
      setSiteModal(false);
      setSiteForm({ name: "", location: "", description: "" });
      notify("Site created", "success");
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to create site", "error");
    }
  }

  async function handleCreateIntegration(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch("/enterprise/integrations", {
        method: "POST",
        body: JSON.stringify(intForm),
      });
      setIntModal(false);
      notify("ERP/CMMS integration registered", "success");
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to register integration", "error");
    }
  }

  async function handlePreviewWebhook(id: string) {
    try {
      const res = await apiFetch<Record<string, unknown>>(
        `/enterprise/integrations/${id}/preview-payload`,
        { method: "POST" }
      );
      setPreviewPayload(res);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Preview failed", "error");
    }
  }

  return (
    <AppShell
      title="Enterprise Platform & Specialized Agents"
      subtitle="Phase 6: Multi-site management, configurable read-only specialized agents, and signed ERP/MES/CMMS integrations."
    >
      {/* Specialized Agents */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              Configurable Specialized Industrial Agents ({agents.length})
            </h2>
          </div>
          <span className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] text-emerald-300">
            <ShieldCheck className="h-3 w-3" /> OT_WRITE_PERMITTED = FALSE
          </span>
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {agents.map((ag) => (
            <div
              key={ag.id}
              className="flex flex-col justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-4 text-xs"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] uppercase text-sky-300">
                    {ag.agent_type} agent
                  </span>
                  <button
                    onClick={() => handleToggleAgent(ag.id)}
                    className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[10px] ${
                      ag.is_enabled
                        ? "bg-emerald-500/15 text-emerald-300"
                        : "bg-slate-700 text-slate-300"
                    }`}
                  >
                    <Power className="h-3 w-3" />
                    {ag.is_enabled ? "ENABLED" : "PAUSED"}
                  </button>
                </div>
                <div className="mt-2 text-sm font-semibold text-slate-100">{ag.name}</div>
                <p className="mt-1 text-[var(--muted)]">{ag.description}</p>
                <div className="mt-2.5 flex flex-wrap gap-1">
                  {ag.allowed_scopes.map((sc) => (
                    <span
                      key={sc}
                      className="rounded border border-[var(--border)] bg-[var(--bg)] px-1.5 py-0.5 font-mono text-[10px] text-slate-300"
                    >
                      {sc}
                    </span>
                  ))}
                </div>
                {ag.last_run_summary && (
                  <div className="mt-3 rounded-lg border border-sky-500/20 bg-sky-500/[0.05] p-2.5 text-[11px] text-sky-100">
                    {ag.last_run_summary}
                  </div>
                )}
              </div>

              <button
                onClick={() => handleRunAgent(ag.id)}
                disabled={!ag.is_enabled}
                className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-500 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-40"
              >
                <Play className="h-3.5 w-3.5" /> Run Agent Analysis
              </button>
            </div>
          ))}
        </div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {/* Multi-Site Management */}
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-sky-400" />
              <h2 className="text-sm font-semibold text-slate-100">
                Multi-Site Facility Rollups ({sites.length})
              </h2>
            </div>
            <button
              onClick={() => setSiteModal(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-sky-500/35 bg-sky-500/10 px-3 py-1.5 text-xs font-medium text-sky-200"
            >
              <Plus className="h-3.5 w-3.5" /> Add Site
            </button>
          </div>
          <div className="space-y-3 text-xs">
            {sites.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-4"
              >
                <div>
                  <div className="text-sm font-semibold text-slate-100">{s.name}</div>
                  <div className="mt-1 text-[var(--muted)]">{s.location || "—"}</div>
                  <div className="mt-1.5 font-mono text-[11px] text-sky-300">
                    {s.machine_count} machines • {s.project_count} projects
                  </div>
                </div>
                <button
                  onClick={async () => {
                    try {
                      await apiFetch(`/enterprise/sites/${s.id}`, { method: "DELETE" });
                      notify("Site deleted", "info");
                      await loadAll();
                    } catch (err) {
                      notify(err instanceof Error ? err.message : "Failed to delete site", "error");
                    }
                  }}
                  className="rounded p-1.5 text-slate-500 hover:text-red-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* ERP / MES / CMMS Integrations */}
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Webhook className="h-4 w-4 text-amber-400" />
              <h2 className="text-sm font-semibold text-slate-100">
                ERP / MES / CMMS Webhooks ({integrations.length})
              </h2>
            </div>
            <button
              onClick={() => setIntModal(true)}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950"
            >
              <Plus className="h-3.5 w-3.5" /> Add Webhook
            </button>
          </div>
          <div className="space-y-3 text-xs">
            {integrations.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-100">{item.name}</span>
                  <span className="rounded border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-mono text-[10px] uppercase text-sky-300">
                    {item.system_type}
                  </span>
                </div>
                <div className="mt-1.5 truncate font-mono text-[11px] text-[var(--muted)]">
                  {item.endpoint_url}
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <span className="font-mono text-[10px] text-emerald-300">
                    {item.subscribed_events.join(", ")}
                  </span>
                  <button
                    onClick={() => handlePreviewWebhook(item.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1 text-[11px] text-slate-200 hover:bg-white/5"
                  >
                    <Eye className="h-3 w-3" /> Signed Payload Preview
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <Modal open={siteModal} onClose={() => setSiteModal(false)} title="Add Plant / Site">
        <form onSubmit={handleCreateSite} className="space-y-3 text-xs">
          <label className="block">
            <span className="text-slate-300">Site Name *</span>
            <input
              required
              value={siteForm.name}
              onChange={(e) => setSiteForm({ ...siteForm, name: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-slate-300">Location</span>
            <input
              value={siteForm.location}
              onChange={(e) => setSiteForm({ ...siteForm, location: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSiteModal(false)}
              className="rounded-lg border border-[var(--border)] px-4 py-2 text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-sky-500 px-4 py-2 font-semibold text-slate-950"
            >
              Save Site
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={intModal} onClose={() => setIntModal(false)} title="Add ERP / CMMS Webhook">
        <form onSubmit={handleCreateIntegration} className="space-y-3 text-xs">
          <label className="block">
            <span className="text-slate-300">Integration Name *</span>
            <input
              required
              value={intForm.name}
              onChange={(e) => setIntForm({ ...intForm, name: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-slate-300">System Type</span>
            <select
              value={intForm.system_type}
              onChange={(e) => setIntForm({ ...intForm, system_type: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
            >
              <option value="cmms">CMMS</option>
              <option value="erp">ERP</option>
              <option value="mes">MES</option>
              <option value="webhook">Custom Webhook</option>
            </select>
          </label>
          <label className="block">
            <span className="text-slate-300">HTTPS Endpoint *</span>
            <input
              required
              value={intForm.endpoint_url}
              onChange={(e) => setIntForm({ ...intForm, endpoint_url: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono text-sm"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIntModal(false)}
              className="rounded-lg border border-[var(--border)] px-4 py-2 text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-amber-500 px-4 py-2 font-semibold text-slate-950"
            >
              Save Integration
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={!!previewPayload}
        onClose={() => setPreviewPayload(null)}
        title="Signed ERP/CMMS Sync Payload Preview"
      >
        <pre className="overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4 font-mono text-[11px] text-sky-200">
          {JSON.stringify(previewPayload, null, 2)}
        </pre>
      </Modal>
    </AppShell>
  );
}
