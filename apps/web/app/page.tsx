"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bot,
  CheckCircle2,
  ClipboardList,
  Cpu,
  FileDiff,
  FileText,
  History,
  Layers,
  ShieldCheck,
  Sparkles,
  Stethoscope,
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

interface AnalyticsData {
  commissioning_breakdown: Record<string, number>;
  incident_severity: Record<string, number>;
  incident_status: Record<string, number>;
  document_health: Record<string, number>;
  quality_series: {
    batch_code: string;
    machine_code: string;
    defect_category: string;
    defect_count: number;
    sample_size: number;
    defect_rate_pct: number;
  }[];
}

export default function OverviewPage() {
  const { activeOrg, notify } = useWorkspace();
  const [data, setData] = useState<OverviewData | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [seeding, setSeeding] = useState(false);

  const loadOverview = useCallback(async () => {
    if (!activeOrg) return;
    try {
      const [ov, an] = await Promise.all([
        apiFetch<OverviewData>("/overview"),
        apiFetch<AnalyticsData>("/analytics"),
      ]);
      setData(ov);
      setAnalytics(an);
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
      notify("Seeded Synthetic Demonstration Factory (APL-01, CNC-04, WLD-02)", "success");
      await loadOverview();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Seed failed", "error");
    } finally {
      setSeeding(false);
    }
  }

  const totalIncidents = analytics
    ? Object.values(analytics.incident_status).reduce((a, b) => a + b, 0)
    : 0;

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
          {seeding ? "Seeding Demo Plant..." : "Seed Synthetic Demo Plant"}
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

      {/* 5-Scenario Interactive Workflow Ribbon */}
      <section className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="mb-3 flex items-center justify-between">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-amber-300">
            MVP & Verification Workflows (Scenarios A–E)
          </span>
          <span className="text-[11px] text-[var(--muted)]">
            Every workflow executes against live backend APIs
          </span>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          {[
            {
              code: "Scenario A",
              label: "Machine Passport",
              href: data?.recent_machines[0] ? `/machines/${data.recent_machines[0].id}` : "/machines",
              icon: Cpu,
            },
            {
              code: "Scenario B",
              label: "Keyence Signal Q&A",
              href: "/intelligence",
              icon: Bot,
            },
            {
              code: "Scenario C",
              label: "Fault Troubleshooting",
              href: "/troubleshooting",
              icon: Stethoscope,
            },
            {
              code: "Scenario D",
              label: "Revision Diff & FAT",
              href: "/reports",
              icon: FileDiff,
            },
            {
              code: "Scenario E",
              label: "Handover Report",
              href: "/reports",
              icon: ClipboardList,
            },
          ].map((sc) => {
            const Icon = sc.icon;
            return (
              <Link
                key={sc.code}
                href={sc.href}
                className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 text-xs transition hover:border-sky-500/40 hover:bg-white/[0.04]"
              >
                <div>
                  <div className="font-mono text-[10px] text-sky-300">{sc.code}</div>
                  <div className="font-medium text-slate-100">{sc.label}</div>
                </div>
                <Icon className="h-4 w-4 text-amber-400" />
              </Link>
            );
          })}
        </div>
      </section>

      {/* Main Split */}
      <div className="mt-6 grid gap-6 xl:grid-cols-[1.35fr_0.65fr]">
        <div className="space-y-6">
          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-100">Machine Passports</h2>
                <p className="text-xs text-[var(--muted)]">
                  Click any machine to inspect its 8-tab engineering workspace and SVG signal topology.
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
                <strong className="text-amber-300">Seed Synthetic Demo Plant</strong> above.
              </div>
            )}
          </section>

          {/* Real Data-Backed Analytics Panel */}
          {analytics && (
            <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
              <div className="mb-4 flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-sky-400" />
                <h2 className="text-sm font-semibold text-slate-100">
                  Real Workspace Analytics (Derived from DB Records)
                </h2>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                {/* Incident Resolution SVG Donut Ring */}
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-4">
                  <div className="text-xs font-medium text-slate-200">
                    Incident Resolution & Memory Ratio ({totalIncidents} total)
                  </div>
                  {(() => {
                    const resolved = analytics.incident_status.resolved || 0;
                    const investigating = analytics.incident_status.investigating || 0;
                    const open = analytics.incident_status.open || 0;
                    const total = Math.max(totalIncidents, 1);
                    const circ = 2 * Math.PI * 34;
                    const rLen = (resolved / total) * circ;
                    const iLen = (investigating / total) * circ;
                    const oLen = (open / total) * circ;
                    const resolvedPct = totalIncidents > 0 ? Math.round((resolved / totalIncidents) * 100) : 0;
                    return (
                      <div className="mt-3 flex items-center gap-5">
                        <svg width="88" height="88" viewBox="0 0 88 88" className="shrink-0 -rotate-90">
                          <circle cx="44" cy="44" r="34" fill="none" stroke="#1e293b" strokeWidth="9" />
                          {resolved > 0 && (
                            <circle
                              cx="44"
                              cy="44"
                              r="34"
                              fill="none"
                              stroke="#10b981"
                              strokeWidth="9"
                              strokeDasharray={`${rLen} ${circ}`}
                              strokeDashoffset={0}
                            />
                          )}
                          {investigating > 0 && (
                            <circle
                              cx="44"
                              cy="44"
                              r="34"
                              fill="none"
                              stroke="#f59e0b"
                              strokeWidth="9"
                              strokeDasharray={`${iLen} ${circ}`}
                              strokeDashoffset={-rLen}
                            />
                          )}
                          {open > 0 && (
                            <circle
                              cx="44"
                              cy="44"
                              r="34"
                              fill="none"
                              stroke="#ef4444"
                              strokeWidth="9"
                              strokeDasharray={`${oLen} ${circ}`}
                              strokeDashoffset={-(rLen + iLen)}
                            />
                          )}
                        </svg>
                        <div className="flex-1 space-y-1.5 text-xs">
                          <div className="font-mono text-lg font-semibold text-emerald-300 tabular-nums">
                            {resolvedPct}% Verified
                          </div>
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="flex items-center gap-1.5 text-slate-300">
                              <span className="h-2 w-2 rounded-full bg-emerald-500" /> Resolved
                            </span>
                            <span className="font-mono">{resolved}</span>
                          </div>
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="flex items-center gap-1.5 text-slate-300">
                              <span className="h-2 w-2 rounded-full bg-amber-500" /> Investigating
                            </span>
                            <span className="font-mono">{investigating}</span>
                          </div>
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="flex items-center gap-1.5 text-slate-300">
                              <span className="h-2 w-2 rounded-full bg-red-500" /> Open
                            </span>
                            <span className="font-mono">{open}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* Quality Defect Rate Chart */}
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-4">
                  <div className="text-xs font-medium text-slate-200">
                    Recorded Batch Defect Rates
                  </div>
                  {analytics.quality_series.length > 0 ? (
                    <div className="mt-3 space-y-2 text-xs">
                      {analytics.quality_series.map((q) => (
                        <div key={q.batch_code}>
                          <div className="flex justify-between text-[11px]">
                            <span className="font-mono text-sky-300">
                              {q.machine_code} • {q.batch_code}
                            </span>
                            <span className="font-mono text-amber-300">
                              {q.defect_rate_pct}% ({q.defect_count}/{q.sample_size})
                            </span>
                          </div>
                          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--bg)]">
                            <div
                              className="h-full bg-sky-400"
                              style={{ width: `${Math.min(q.defect_rate_pct * 20, 100)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="mt-3 text-xs text-[var(--muted)]">
                      No quality batches recorded yet.
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}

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
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-slate-400" />
                <h2 className="text-sm font-semibold text-slate-100">Recent Audit Log</h2>
              </div>
              <Link href="/settings" className="text-xs text-sky-400 hover:text-sky-300">
                Full log
              </Link>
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
