"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, ClipboardList, Download, FileDiff, Printer, ShieldCheck, Sparkles } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { MarkdownViewer } from "@/components/markdown-viewer";
import { useWorkspace } from "@/components/workspace-provider";
import { apiFetch } from "@/lib/api";
import type { EngineeringChangeItem, Machine, ReportItem } from "@/lib/types";

export default function ReportsAndChangesPage() {
  const { activeOrg, notify } = useWorkspace();
  const [machines, setMachines] = useState<Machine[]>([]);
  const [selectedMachineId, setSelectedMachineId] = useState("");
  const [reportType, setReportType] = useState("handover_report");
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [activeReport, setActiveReport] = useState<ReportItem | null>(null);
  const [rawMode, setRawMode] = useState(false);
  const [generating, setGenerating] = useState(false);

  // Engineering Change diff state
  const [changes, setChanges] = useState<(EngineeringChangeItem & { approved_by?: string | null })[]>([]);
  const [baseRev, setBaseRev] = useState("rev-1.0");
  const [targetRev, setTargetRev] = useState("rev-1.1");
  const [diffTitle, setDiffTitle] = useState("Compare Baseline Rev 1.0 vs Rev 1.1 I/O Table");
  const [comparing, setComparing] = useState(false);

  const loadData = useCallback(async () => {
    if (!activeOrg) return;
    try {
      const [mList, rList, cList] = await Promise.all([
        apiFetch<Machine[]>("/machines"),
        apiFetch<ReportItem[]>("/reports"),
        apiFetch<(EngineeringChangeItem & { approved_by?: string | null })[]>("/changes"),
      ]);
      setMachines(mList);
      setReports(rList);
      setChanges(cList);
      if (rList.length > 0 && !activeReport) setActiveReport(rList[0]);
      if (mList.length > 0 && !selectedMachineId) setSelectedMachineId(mList[0].id);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to load reports", "error");
    }
  }, [activeOrg, notify, activeReport, selectedMachineId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleGenerateReport() {
    if (!selectedMachineId) return;
    setGenerating(true);
    try {
      const rep = await apiFetch<ReportItem>("/reports/generate", {
        method: "POST",
        body: JSON.stringify({ machine_id: selectedMachineId, report_type: reportType }),
      });
      setReports((prev) => [rep, ...prev]);
      setActiveReport(rep);
      notify(`Generated ${rep.title}`, "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to generate report", "error");
    } finally {
      setGenerating(false);
    }
  }

  async function handleCompareRevisions(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedMachineId) return;
    setComparing(true);
    try {
      const rec = await apiFetch<EngineeringChangeItem>("/changes/compare", {
        method: "POST",
        body: JSON.stringify({
          machine_id: selectedMachineId,
          base_revision: baseRev,
          target_revision: targetRev,
          title: diffTitle,
        }),
      });
      setChanges((prev) => [rec, ...prev]);
      notify(`Computed ${rec.change_code}`, "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Comparison failed", "error");
    } finally {
      setComparing(false);
    }
  }

  async function handleToggleCheck(changeId: string, testId: string) {
    try {
      const updated = await apiFetch<EngineeringChangeItem & { approved_by?: string | null }>(
        `/changes/${changeId}/checklist/${encodeURIComponent(testId)}/toggle`,
        { method: "POST" }
      );
      setChanges((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to update FAT/SAT item", "error");
    }
  }

  async function handleApproveChange(changeId: string) {
    try {
      const updated = await apiFetch<EngineeringChangeItem & { approved_by?: string | null }>(
        `/changes/${changeId}/approve`,
        { method: "POST" }
      );
      setChanges((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      notify(`Signed off ${updated.change_code}`, "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Approval failed", "error");
    }
  }

  function downloadMarkdown(rep: ReportItem) {
    const blob = new Blob([rep.content_markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${rep.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <AppShell
      title="Technical Reports & Engineering Changes"
      subtitle="Scenario D revision comparisons with interactive FAT/SAT checklists and Scenario E source-attributed handover reports."
    >
      <div className="no-print mb-6 grid gap-6 lg:grid-cols-2">
        {/* Scenario E: Report Generator */}
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <ClipboardList className="h-4 w-4 text-amber-400" />
            Generate Technical Report
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <select
              value={selectedMachineId}
              onChange={(e) => setSelectedMachineId(e.target.value)}
              className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs"
            >
              {machines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.machine_code} — {m.name}
                </option>
              ))}
            </select>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
              className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs"
            >
              <option value="handover_report">Machine Handover Report (Scenario E)</option>
              <option value="machine_summary">Machine Summary Report</option>
              <option value="service_report">Field Service Report</option>
              <option value="incident_report">Incident Investigation Report</option>
              <option value="engineering_change_report">Engineering Change Report</option>
            </select>
          </div>
          <button
            onClick={handleGenerateReport}
            disabled={generating || !selectedMachineId}
            className="mt-3 inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {generating ? "Generating..." : "Generate Report from DB Records"}
          </button>
        </section>

        {/* Scenario D: Engineering Change Revision Diff */}
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <FileDiff className="h-4 w-4 text-sky-400" />
            Compare I/O Revisions (Scenario D)
          </div>
          <form onSubmit={handleCompareRevisions} className="mt-4 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                value={baseRev}
                onChange={(e) => setBaseRev(e.target.value)}
                placeholder="rev-1.0"
                className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono text-xs"
              />
              <input
                value={targetRev}
                onChange={(e) => setTargetRev(e.target.value)}
                placeholder="rev-1.1"
                className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono text-xs"
              />
            </div>
            <input
              value={diffTitle}
              onChange={(e) => setDiffTitle(e.target.value)}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={comparing || !selectedMachineId}
              className="inline-flex items-center gap-2 rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
            >
              <FileDiff className="h-3.5 w-3.5" />
              {comparing ? "Comparing..." : "Run Revision Diff & FAT/SAT Checklist"}
            </button>
          </form>
        </section>
      </div>

      {/* Main Split: Reports Preview & Engineering Changes */}
      <div className="grid gap-6 xl:grid-cols-2 print:block">
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 print-container">
          <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-100">
              Generated Reports ({reports.length})
            </h2>
            {activeReport && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setRawMode((v) => !v)}
                  className="rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-xs text-slate-300 hover:bg-white/5"
                >
                  {rawMode ? "Formatted View" : "Raw Markdown"}
                </button>
                <button
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs text-slate-200 hover:bg-white/5"
                >
                  <Printer className="h-3.5 w-3.5" /> Print / PDF
                </button>
                <button
                  onClick={() => downloadMarkdown(activeReport)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs text-slate-200 hover:bg-white/5"
                >
                  <Download className="h-3.5 w-3.5" /> Export .md
                </button>
              </div>
            )}
          </div>

          <div className="no-print mb-3 flex flex-wrap gap-2">
            {reports.map((r) => (
              <button
                key={r.id}
                onClick={() => setActiveReport(r)}
                className={`rounded-lg border px-2.5 py-1 text-xs ${
                  activeReport?.id === r.id
                    ? "border-amber-500/40 bg-amber-500/15 text-amber-200"
                    : "border-[var(--border)] bg-[var(--surface-2)] text-slate-300"
                }`}
              >
                {r.title}
              </button>
            ))}
          </div>

          {activeReport ? (
            <div className="print-container max-h-[38rem] overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--bg)] p-5">
              {rawMode ? (
                <pre className="whitespace-pre-wrap font-mono text-[11px] leading-5 text-slate-200">
                  {activeReport.content_markdown}
                </pre>
              ) : (
                <MarkdownViewer markdown={activeReport.content_markdown} />
              )}
            </div>
          ) : (
            <div className="text-xs text-[var(--muted)]">
              Click Generate Report above to build a source-attributed document.
            </div>
          )}
        </section>

        {/* Revision Diffs + Interactive FAT/SAT */}
        <section className="no-print rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 className="mb-4 text-sm font-semibold text-slate-100">
            Engineering Change & FAT/SAT Records ({changes.length})
          </h2>
          <div className="space-y-4">
            {changes.map((ch) => (
              <div
                key={ch.id}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-4 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-amber-300">{ch.change_code}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sky-300">
                      {ch.base_revision} → {ch.target_revision}
                    </span>
                    {ch.approved_by ? (
                      <span className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                        <ShieldCheck className="h-3 w-3" /> Approved by {ch.approved_by}
                      </span>
                    ) : (
                      <button
                        onClick={() => handleApproveChange(ch.id)}
                        className="rounded border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] text-amber-200 hover:bg-amber-500/25"
                      >
                        Approve ECN
                      </button>
                    )}
                  </div>
                </div>
                <div className="mt-1.5 text-sm font-medium text-slate-100">{ch.title}</div>
                <p className="mt-1 text-[var(--muted)]">{ch.impact_assessment}</p>

                {ch.diff_json.added?.length > 0 && (
                  <div className="mt-3 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.05] p-2.5">
                    <div className="font-mono text-[10px] font-semibold text-emerald-300">
                      ADDED SIGNALS ({ch.diff_json.added.length})
                    </div>
                    {ch.diff_json.added.map((a) => (
                      <div key={a.plc_address} className="mt-1 font-mono text-[11px] text-slate-200">
                        + {a.plc_address} ({a.signal_name}) — {a.device_name}
                      </div>
                    ))}
                  </div>
                )}

                {ch.diff_json.modified?.length > 0 && (
                  <div className="mt-2 rounded-lg border border-amber-500/20 bg-amber-500/[0.05] p-2.5">
                    <div className="font-mono text-[10px] font-semibold text-amber-300">
                      MODIFIED SIGNALS ({ch.diff_json.modified.length})
                    </div>
                    {ch.diff_json.modified.map((mod) => (
                      <div key={mod.plc_address} className="mt-1 font-mono text-[11px] text-slate-200">
                        ~ {mod.plc_address} ({mod.signal_name})
                      </div>
                    ))}
                  </div>
                )}

                {ch.fat_sat_checklist_json?.length > 0 && (
                  <div className="mt-3">
                    <div className="font-mono text-[10px] uppercase text-[var(--muted)]">
                      Interactive FAT/SAT Regression Checks (Click to toggle pass/pending)
                    </div>
                    <div className="mt-1.5 space-y-1.5">
                      {ch.fat_sat_checklist_json.map((chk) => {
                        const passed = chk.status === "passed";
                        return (
                          <button
                            key={chk.test_id}
                            onClick={() => handleToggleCheck(ch.id, chk.test_id)}
                            className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-[11px] transition ${
                              passed
                                ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-100"
                                : "border-[var(--border)] bg-[var(--bg)] text-slate-300 hover:border-sky-500/30"
                            }`}
                          >
                            <span>
                              <span className="font-mono text-sky-300">{chk.test_id}</span>:{" "}
                              {chk.description}
                            </span>
                            <span
                              className={`inline-flex shrink-0 items-center gap-1 font-mono text-[10px] uppercase ${
                                passed ? "text-emerald-300" : "text-amber-300"
                              }`}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {chk.status}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
