"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cpu,
  FileText,
  History,
  Layers,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { MetricCard, StatusBadge, SyntheticBadge } from "@/components/ui-primitives";
import { useWorkspace } from "@/components/workspace-provider";
import { apiFetch } from "@/lib/api";

interface OverviewData {
  metrics: {
    registered_machines: number;
    active_incidents: number;
    verified_memory_incidents: number;
    documents_indexed: number;
    knowledge_chunks: number;
    io_points_indexed: number;
    engineering_changes: number;
    generated_reports: number;
  };
  runtime: {
    ai_runtime_mode: string;
    safety_boundary: string;
    tenant_isolation: string;
  };
  recent_machines: {
    id: string;
    machine_code: string;
    name: string;
    plc_model?: string;
    vision_system?: string;
    commissioning_status: string;
    is_synthetic_demo: boolean;
  }[];
  recent_incidents: {
    id: string;
    machine_id: string;
    incident_code: string;
    title: string;
    severity: string;
    status: string;
    resolution_verified: boolean;
    is_synthetic_demo: boolean;
  }[];
  recent_documents: {
    id: string;
    title: string;
    doc_type: string;
    current_version: number;
    ingestion_status: string;
    is_synthetic_demo: boolean;
  }[];
  recent_activity: {
    id: string;
    action: string;
    resource_type: string;
    created_at: string;
  }[];
}

export default function OverviewPage() {
  const { activeOrg, notify } = useWorkspace();
  const [data, setData] = useState<OverviewData | null>(null);
  const [seeding, setSeeding] = useState(false);

  const loadOverview = useCallback(async () => {
    if (!activeOrg) return;
    try {
      const res = await apiFetch<OverviewData>("/overview");
      setData(res);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to load overview", "error");
    }
  }, [activeOrg, notify]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  async function handleSeedDemo() {
    setSeeding(true);
    try {
      await apiFetch("/organizations/current/demo-seed", { method: "POST" });
      notify("Seeded Synthetic Automated Packing Line (APL-01)", "success");
      await loadOverview();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Seed failed", "error");
    } finally {
      setSeeding(false);
    }
  }

  return (
    <AppShell
      title="Industrial Intelligence Command Center"
      subtitle="Live operational memory, documentation provenance, and diagnostic telemetry derived from verified workspace records."
      actions={
        <button
          onClick={handleSeedDemo}
          disabled={seeding}
          className="inline-flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-medium text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-50"
        >
          <Sparkles className="h-3.5 w-3.5" />
          {seeding ? "Seeding APL-01..." : "Seed Synthetic Demo (APL-01)"}
        </button>
      }
    >
      {/* Metrics Row */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Registered Machines"
          value={data?.metrics.registered_machines ?? "—"}
          helper="Persistent Machine Passports"
          tone="cyan"
          icon={<Cpu className="h-4 w-4" />}
        />
        <MetricCard
          label="Active Incidents"
          value={data?.metrics.active_incidents ?? "—"}
          helper={`${data?.metrics.verified_memory_incidents ?? 0} verified in Permanent Memory`}
          tone={data && data.metrics.active_incidents > 0 ? "amber" : "emerald"}
          icon={<AlertTriangle className="h-4 w-4" />}
        />
        <MetricCard
          label="Documents & Chunks"
          value={data?.metrics.documents_indexed ?? "—"}
          helper={`${data?.metrics.knowledge_chunks ?? 0} indexed chunks • ${data?.metrics.io_points_indexed ?? 0} I/O points`}
          tone="cyan"
          icon={<FileText className="h-4 w-4" />}
        />
        <MetricCard
          label="Changes & Reports"
          value={(data?.metrics.engineering_changes ?? 0) + (data?.metrics.generated_reports ?? 0)}
          helper={`${data?.metrics.engineering_changes ?? 0} ECN diffs • ${data?.metrics.generated_reports ?? 0} reports`}
          tone="emerald"
          icon={<Layers className="h-4 w-4" />}
        />
      </div>

      {/* Main Split */}
      <div className="mt-6 grid gap-6 xl:grid-cols-[1.35fr_0.65fr]">
        {/* Left: Machines & Incidents */}
        <div className="space-y-6">
          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-100">Machine Passports</h2>
                <p className="text-xs text-[var(--muted)]">
                  Click any machine to open its 8-tab engineering workspace.
                </p>
              </div>
              <Link
                href="/machines"
                className="inline-flex items-center gap-1 text-xs font-medium text-sky-400 hover:text-sky-300"
              >
                All machines <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {data?.recent_machines.length ? (
              <div className="space-y-3">
                {data.recent_machines.map((m) => (
                  <Link
                    key={m.id}
                    href={`/machines/${m.id}`}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-4 transition hover:border-sky-500/40 sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-amber-300">
                          {m.machine_code}
                        </span>
                        <span className="text-sm font-medium text-slate-100">{m.name}</span>
                        {m.is_synthetic_demo && <SyntheticBadge />}
                      </div>
                      <div className="mt-1.5 text-xs text-[var(--muted)]">
                        PLC: {m.plc_model || "Not set"} • Vision: {m.vision_system || "Not set"}
                      </div>
                    </div>
                    <StatusBadge status={m.commissioning_status} />
                  </Link>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[var(--border-strong)] p-6 text-center text-xs text-[var(--muted)]">
                No machines registered yet. Register a machine or click{" "}
                <strong className="text-amber-300">Seed Synthetic Demo (APL-01)</strong> above.
              </div>
            )}
          </section>

          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-100">
                  Incidents & Permanent Machine Memory
                </h2>
                <p className="text-xs text-[var(--muted)]">
                  Confirmed resolutions stay separated from unverified AI hypotheses.
                </p>
              </div>
              <Link
                href="/troubleshooting"
                className="inline-flex items-center gap-1 text-xs font-medium text-amber-400 hover:text-amber-300"
              >
                Troubleshooting Console <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {data?.recent_incidents.length ? (
              <div className="space-y-3">
                {data.recent_incidents.map((inc) => (
                  <div
                    key={inc.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-4 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs text-sky-300">{inc.incident_code}</span>
                        <StatusBadge status={inc.severity} />
                        {inc.resolution_verified && (
                          <span className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" /> VERIFIED MEMORY
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 truncate text-sm font-medium text-slate-200">
                        {inc.title}
                      </div>
                    </div>
                    <StatusBadge status={inc.status} />
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-xs text-[var(--muted)]">No incidents recorded yet.</div>
            )}
          </section>
        </div>

        {/* Right: Runtime Status, Ingestion, Activity */}
        <div className="space-y-6">
          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <h2 className="text-sm font-semibold text-slate-100">System & Safety Posture</h2>
            <div className="mt-4 space-y-3 text-xs">
              <div className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5">
                <span className="text-[var(--muted)]">AI Runtime Mode</span>
                <span className="font-mono text-sky-300">
                  {data?.runtime.ai_runtime_mode || "local-grounded-retrieval"}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2.5">
                <span className="flex items-center gap-1.5 text-emerald-200">
                  <ShieldCheck className="h-4 w-4" /> OT Safety Boundary
                </span>
                <span className="font-mono uppercase text-emerald-300">
                  {data?.runtime.safety_boundary || "read-only"}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5">
                <span className="text-[var(--muted)]">Tenant Isolation</span>
                <span className="font-mono uppercase text-emerald-300">
                  {data?.runtime.tenant_isolation || "enforced"}
                </span>
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-100">Document Ingestion</h2>
              <Link href="/documents" className="text-xs text-sky-400 hover:text-sky-300">
                Manage
              </Link>
            </div>
            <div className="space-y-2.5">
              {data?.recent_documents.length ? (
                data.recent_documents.map((d) => (
                  <div
                    key={d.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-medium text-slate-200">{d.title}</div>
                      <div className="font-mono text-[10px] text-[var(--muted)]">
                        {d.doc_type} • v{d.current_version}
                      </div>
                    </div>
                    <StatusBadge status={d.ingestion_status} />
                  </div>
                ))
              ) : (
                <div className="text-xs text-[var(--muted)]">No documents ingested yet.</div>
              )}
            </div>
          </section>

          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="mb-3 flex items-center gap-2">
              <History className="h-4 w-4 text-slate-400" />
              <h2 className="text-sm font-semibold text-slate-100">Recent Audit Log</h2>
            </div>
            <div className="space-y-2">
              {data?.recent_activity.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-center justify-between border-b border-[var(--border)] pb-2 text-xs last:border-b-0"
                >
                  <span className="font-mono text-slate-300">{ev.action}</span>
                  <span className="font-mono text-[10px] text-[var(--muted)]">
                    {new Date(ev.created_at).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
