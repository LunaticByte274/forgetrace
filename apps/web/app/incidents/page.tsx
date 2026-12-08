"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Stethoscope } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { StatusBadge, SyntheticBadge } from "@/components/ui-primitives";
import { useWorkspace } from "@/components/workspace-provider";
import { apiFetch } from "@/lib/api";
import type { IncidentItem } from "@/lib/types";

export default function IncidentsPage() {
  const { activeOrg, notify } = useWorkspace();
  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [filter, setFilter] = useState<"all" | "open" | "resolved">("all");

  const loadIncidents = useCallback(async () => {
    if (!activeOrg) return;
    try {
      const list = await apiFetch<IncidentItem[]>("/incidents");
      setIncidents(list);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to load incidents", "error");
    }
  }, [activeOrg, notify]);

  useEffect(() => {
    loadIncidents();
  }, [loadIncidents]);

  const filtered = incidents.filter((inc) => {
    if (filter === "open") return inc.status !== "resolved";
    if (filter === "resolved") return inc.status === "resolved";
    return true;
  });

  return (
    <AppShell
      title="Incident Register & Permanent Memory"
      subtitle="Full operational history across registered machines, distinguishing active investigations from verified resolutions."
      actions={
        <Link
          href="/troubleshooting"
          className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
        >
          <Stethoscope className="h-4 w-4" /> Troubleshoot / Report Fault
        </Link>
      }
    >
      <div className="mb-5 flex gap-2">
        {(["all", "open", "resolved"] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium capitalize transition ${
              filter === f
                ? "border-amber-500/40 bg-amber-500/15 text-amber-200"
                : "border-[var(--border)] bg-[var(--surface)] text-slate-300"
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      <div className="space-y-4">
        {filtered.map((inc) => (
          <article
            key={inc.id}
            className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-semibold text-sky-300">
                  {inc.incident_code}
                </span>
                <span className="font-mono text-xs text-amber-300">{inc.machine_code}</span>
                <StatusBadge status={inc.severity} />
                <StatusBadge status={inc.status} />
                {inc.is_synthetic_demo && <SyntheticBadge />}
              </div>
              {inc.resolution_verified && (
                <span className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" /> VERIFIED PERMANENT MEMORY
                </span>
              )}
            </div>

            <h2 className="mt-2.5 text-base font-semibold text-slate-100">{inc.title}</h2>
            <p className="mt-1.5 text-xs leading-5 text-[var(--muted)]">{inc.reported_symptom}</p>

            {inc.confirmed_cause && (
              <div className="mt-3 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.06] p-3 text-xs text-emerald-100">
                <div>
                  <strong>Confirmed Cause:</strong> {inc.confirmed_cause}
                </div>
                <div className="mt-1">
                  <strong>Corrective Action:</strong> {inc.corrective_action}
                </div>
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-[var(--muted)]">
              <span>Assigned: {inc.assigned_engineer || "Unassigned"}</span>
              {inc.related_alarm_code && (
                <span className="font-mono text-amber-300">Alarm: {inc.related_alarm_code}</span>
              )}
              {inc.related_signals && (
                <span className="font-mono text-sky-300">Signals: {inc.related_signals}</span>
              )}
            </div>
          </article>
        ))}
      </div>
    </AppShell>
  );
}
