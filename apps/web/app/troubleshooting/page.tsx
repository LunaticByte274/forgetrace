"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  History,
  MessageSquarePlus,
  Plus,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Modal, StatusBadge, SyntheticBadge } from "@/components/ui-primitives";
import { useWorkspace } from "@/components/workspace-provider";
import { apiFetch } from "@/lib/api";
import type { IncidentItem, InvestigationResult, Machine } from "@/lib/types";

export default function TroubleshootingPage() {
  const { activeOrg, notify } = useWorkspace();
  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [machines, setMachines] = useState<Machine[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [investigation, setInvestigation] = useState<InvestigationResult | null>(null);
  const [investigating, setInvestigating] = useState(false);
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});

  // Note & Confirm resolution forms
  const [noteText, setNoteText] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [confirmForm, setConfirmForm] = useState({
    engineer_finding: "",
    confirmed_cause: "",
    corrective_action: "",
  });
  const [confirming, setConfirming] = useState(false);

  // New fault modal
  const [newModal, setNewModal] = useState(false);
  const [faultForm, setFaultForm] = useState({
    machine_id: "",
    title: "",
    reported_symptom: "",
    severity: "critical",
    related_alarm_code: "",
    related_signals: "",
  });

  const loadData = useCallback(async () => {
    if (!activeOrg) return;
    try {
      const [incList, mList] = await Promise.all([
        apiFetch<IncidentItem[]>("/incidents"),
        apiFetch<Machine[]>("/machines"),
      ]);
      setIncidents(incList);
      setMachines(mList);
      if (incList.length > 0 && !selectedId) {
        const openFirst = incList.find((i) => i.status !== "resolved") || incList[0];
        setSelectedId(openFirst.id);
      }
      if (mList.length > 0 && !faultForm.machine_id) {
        setFaultForm((prev) => ({ ...prev, machine_id: mList[0].id }));
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to load incidents", "error");
    }
  }, [activeOrg, notify, selectedId, faultForm.machine_id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const selected = incidents.find((i) => i.id === selectedId) || null;

  async function handleInvestigate() {
    if (!selected) return;
    setInvestigating(true);
    setCheckedSteps({});
    try {
      const res = await apiFetch<InvestigationResult>(
        `/incidents/${selected.id}/investigate`,
        { method: "POST" }
      );
      setInvestigation(res);
      notify("Diagnostic workflow generated from machine evidence", "success");
      await loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Investigation failed", "error");
    } finally {
      setInvestigating(false);
    }
  }

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || !noteText.trim()) return;
    setSavingNote(true);
    try {
      const updated = await apiFetch<IncidentItem>(`/incidents/${selected.id}/notes`, {
        method: "POST",
        body: JSON.stringify({ note: noteText.trim(), is_verified_observation: true }),
      });
      setIncidents((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
      setNoteText("");
      notify("Observation recorded to incident timeline", "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to add note", "error");
    } finally {
      setSavingNote(false);
    }
  }

  async function handleConfirm(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setConfirming(true);
    try {
      const updated = await apiFetch<IncidentItem>(`/incidents/${selected.id}/confirm`, {
        method: "POST",
        body: JSON.stringify({ ...confirmForm, mark_resolved: true }),
      });
      setIncidents((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
      setConfirmForm({ engineer_finding: "", confirmed_cause: "", corrective_action: "" });
      notify("Resolution confirmed and stored in Permanent Machine Memory", "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Confirmation failed", "error");
    } finally {
      setConfirming(false);
    }
  }

  async function handleCreateFault(e: React.FormEvent) {
    e.preventDefault();
    const tempId = `opt-${Date.now()}`;
    const machine = machines.find((m) => m.id === faultForm.machine_id);
    const optimistic: IncidentItem = {
      id: tempId,
      machine_id: faultForm.machine_id,
      machine_code: machine?.machine_code,
      incident_code: "PENDING",
      title: faultForm.title,
      reported_symptom: faultForm.reported_symptom,
      severity: faultForm.severity,
      status: "open",
      related_alarm_code: faultForm.related_alarm_code || null,
      related_signals: faultForm.related_signals || null,
      resolution_verified: false,
      is_synthetic_demo: machine?.is_synthetic_demo || false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      events: [],
    };
    setIncidents((prev) => [optimistic, ...prev]);
    setSelectedId(tempId);
    setNewModal(false);
    const payload = { ...faultForm };
    try {
      const created = await apiFetch<IncidentItem>("/incidents", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setIncidents((prev) => prev.map((i) => (i.id === tempId ? created : i)));
      setSelectedId(created.id);
      setInvestigation(null);
      notify(`Reported ${created.incident_code}`, "success");
    } catch (err) {
      setIncidents((prev) => prev.filter((i) => i.id !== tempId));
      notify(err instanceof Error ? err.message : "Failed to report fault", "error");
    }
  }

  return (
    <AppShell
      title="Autonomous Troubleshooting"
      subtitle="Evidence-grounded fault investigation separating unconfirmed AI hypotheses from verified engineer resolutions."
      actions={
        <button
          onClick={() => setNewModal(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
        >
          <Plus className="h-4 w-4" /> Report Fault
        </button>
      }
    >
      <div className="grid gap-6 lg:grid-cols-[0.38fr_0.62fr]">
        {/* Left: Incident Selector */}
        <section className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
            Machine Incidents ({incidents.length})
          </div>
          <div className="space-y-2.5">
            {incidents.map((inc) => (
              <button
                key={inc.id}
                onClick={() => {
                  setSelectedId(inc.id);
                  setInvestigation(null);
                  setCheckedSteps({});
                }}
                className={`w-full rounded-xl border p-3.5 text-left transition ${
                  inc.id === selectedId
                    ? "border-amber-500/50 bg-amber-500/10"
                    : "border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--border-strong)]"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-sky-300">
                    {inc.incident_code}
                  </span>
                  <StatusBadge status={inc.status} />
                </div>
                <div className="mt-1.5 text-xs font-medium text-slate-100">{inc.title}</div>
                <div className="mt-1 flex items-center gap-2 text-[10px] text-[var(--muted)]">
                  <span>{inc.machine_code}</span>
                  {inc.resolution_verified && (
                    <span className="text-emerald-300">• Verified Memory</span>
                  )}
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Right: Active Investigation Workspace */}
        {selected ? (
          <div className="space-y-5">
            <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-sky-300">
                      {selected.incident_code}
                    </span>
                    <StatusBadge status={selected.severity} />
                    <StatusBadge status={selected.status} />
                    {selected.is_synthetic_demo && <SyntheticBadge />}
                  </div>
                  <h2 className="mt-2 text-base font-semibold text-slate-100">{selected.title}</h2>
                </div>
                <button
                  onClick={handleInvestigate}
                  disabled={investigating}
                  className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
                >
                  <Stethoscope className="h-4 w-4" />
                  {investigating ? "Investigating..." : "Run Autonomous Investigation"}
                </button>
              </div>
              <p className="mt-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3 text-xs leading-5 text-slate-200">
                {selected.reported_symptom}
              </p>
              {selected.confirmed_cause && (
                <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-emerald-100">
                  <div className="flex items-center gap-1.5 font-semibold text-emerald-300">
                    <CheckCircle2 className="h-4 w-4" />
                    CONFIRMED PERMANENT MACHINE MEMORY
                  </div>
                  <div className="mt-2">
                    <strong>Root Cause:</strong> {selected.confirmed_cause}
                  </div>
                  <div className="mt-1">
                    <strong>Corrective Action:</strong> {selected.corrective_action}
                  </div>
                </div>
              )}
            </section>

            {/* Investigation Output */}
            {investigation && (
              <section className="space-y-4 rounded-xl border border-sky-500/30 bg-[var(--surface)] p-5">
                <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
                  <span className="text-sm font-semibold text-slate-100">
                    Diagnostic Workflow & Evidence
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300">
                    <ShieldCheck className="h-3.5 w-3.5" /> Read-Only Safe Checks
                  </span>
                </div>

                {investigation.historical_memory_matches.length > 0 && (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.08] p-4">
                    <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                      <History className="h-4 w-4" />
                      Permanent Machine Memory Match Found!
                    </div>
                    {investigation.historical_memory_matches.map((past) => (
                      <div key={past.incident_id} className="mt-2 text-xs text-emerald-100">
                        <div className="font-mono font-semibold">
                          {past.incident_code}: {past.title}
                        </div>
                        <div className="mt-1">
                          <strong>Confirmed Past Cause:</strong> {past.confirmed_cause}
                        </div>
                        <div className="mt-0.5">
                          <strong>Confirmed Corrective Action:</strong> {past.corrective_action}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-3.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">
                      Verified Facts
                    </div>
                    <ul className="mt-2 space-y-1.5 text-xs text-slate-200">
                      {investigation.verified_facts.map((f, i) => (
                        <li key={i}>• {f}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-lg border border-amber-500/25 bg-amber-500/[0.06] p-3.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Possible Causes (Unconfirmed Hypotheses)
                    </div>
                    <ul className="mt-2 space-y-1.5 text-xs text-amber-100/90">
                      {investigation.possible_causes_unconfirmed.map((h, i) => (
                        <li key={i}>• {h}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Interactive Checklist */}
                <div>
                  <div className="text-xs font-semibold text-slate-200">
                    Read-Only Troubleshooting Checklist
                  </div>
                  <div className="mt-2 space-y-2">
                    {investigation.troubleshooting_checklist.map((step) => {
                      const done = !!checkedSteps[step.step];
                      return (
                        <label
                          key={step.step}
                          className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-xs transition ${
                            done
                              ? "border-emerald-500/35 bg-emerald-500/[0.06]"
                              : "border-[var(--border)] bg-[var(--bg)]"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={done}
                            onChange={() =>
                              setCheckedSteps((prev) => ({ ...prev, [step.step]: !done }))
                            }
                            className="mt-0.5 accent-emerald-500"
                          />
                          <div className="flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span
                                className={`font-semibold ${
                                  done ? "text-emerald-200 line-through" : "text-slate-100"
                                }`}
                              >
                                Step {step.step}: {step.check}
                              </span>
                              <span className="font-mono text-[10px] text-sky-300">
                                {step.target}
                              </span>
                            </div>
                            <div className="mt-1 text-[var(--muted)]">
                              Expected: {step.expected}
                            </div>
                            <div className="mt-1 text-[10px] text-emerald-300">
                              Safety: {step.safety_note}
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="text-[11px] text-[var(--muted)]">{investigation.safety_notice}</div>
              </section>
            )}

            {/* Investigation Timeline + Observation Note */}
            <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
              <h3 className="text-sm font-semibold text-slate-100">
                Investigation Timeline ({selected.events.length})
              </h3>
              <div className="mt-3 space-y-2.5">
                {selected.events.map((ev) => (
                  <div
                    key={ev.id}
                    className={`rounded-lg border p-3 text-xs ${
                      ev.is_confirmed_knowledge
                        ? "border-emerald-500/30 bg-emerald-500/[0.06]"
                        : "border-[var(--border)] bg-[var(--surface-2)]"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[10px] uppercase text-sky-300">
                        {ev.event_type} • {ev.author_name}
                      </span>
                      <span className="font-mono text-[10px] text-[var(--muted)]">
                        {new Date(ev.created_at).toLocaleString()}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-200">{ev.content}</p>
                  </div>
                ))}
              </div>

              <form onSubmit={handleAddNote} className="mt-4 flex gap-2">
                <input
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Record field observation (multimeter reading, LED state, cable check)..."
                  className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={savingNote || !noteText.trim()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/10 px-3 py-2 text-xs font-medium text-sky-200 hover:bg-sky-500/20 disabled:opacity-50"
                >
                  <MessageSquarePlus className="h-3.5 w-3.5" />
                  Add Note
                </button>
              </form>
            </section>

            {/* Confirm Findings into Permanent Memory */}
            <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
              <h3 className="text-sm font-semibold text-slate-100">
                Engineer Verification & Permanent Machine Memory
              </h3>
              <p className="mt-1 text-xs text-[var(--muted)]">
                AI hypotheses are never promoted automatically. Record what you verified on the
                machine to preserve institutional memory.
              </p>
              <form onSubmit={handleConfirm} className="mt-4 space-y-3">
                <label className="block">
                  <span className="text-xs text-slate-300">Observed Physical Finding *</span>
                  <input
                    required
                    value={confirmForm.engineer_finding}
                    onChange={(e) =>
                      setConfirmForm({ ...confirmForm, engineer_finding: e.target.value })
                    }
                    placeholder="Checked TB1-11 with multimeter; 24VDC absent when IV3 triggers OK."
                    className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-slate-300">Confirmed Root Cause *</span>
                  <input
                    required
                    value={confirmForm.confirmed_cause}
                    onChange={(e) =>
                      setConfirmForm({ ...confirmForm, confirmed_cause: e.target.value })
                    }
                    placeholder="Loose M12 Pin 4 ferrule at Junction Box JB-02."
                    className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-slate-300">Approved Corrective Action *</span>
                  <input
                    required
                    value={confirmForm.corrective_action}
                    onChange={(e) =>
                      setConfirmForm({ ...confirmForm, corrective_action: e.target.value })
                    }
                    placeholder="Re-terminated wire with insulated ferrule and verified X010 toggles over 50 cycles."
                    className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
                  />
                </label>
                <button
                  type="submit"
                  disabled={confirming}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {confirming ? "Saving..." : "Confirm & Save to Permanent Memory"}
                </button>
              </form>
            </section>
          </div>
        ) : (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-8 text-xs text-[var(--muted)]">
            Select or report an incident to begin autonomous troubleshooting.
          </div>
        )}
      </div>

      {/* Report Fault Modal */}
      <Modal open={newModal} onClose={() => setNewModal(false)} title="Report Machine Fault">
        <form onSubmit={handleCreateFault} className="space-y-4">
          <label className="block">
            <span className="text-xs text-slate-300">Machine *</span>
            <select
              required
              value={faultForm.machine_id}
              onChange={(e) => setFaultForm({ ...faultForm, machine_id: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
            >
              {machines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.machine_code} — {m.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-xs text-slate-300">Incident Title *</span>
            <input
              required
              value={faultForm.title}
              onChange={(e) => setFaultForm({ ...faultForm, title: e.target.value })}
              placeholder="Vision result missing at PLC"
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-xs text-slate-300">Reported Symptom *</span>
            <textarea
              required
              rows={3}
              value={faultForm.reported_symptom}
              onChange={(e) => setFaultForm({ ...faultForm, reported_symptom: e.target.value })}
              placeholder="Machine stopped; Keyence IV3 detects objects, but PLC is not receiving inspection result."
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="text-xs text-slate-300">Severity</span>
              <select
                value={faultForm.severity}
                onChange={(e) => setFaultForm({ ...faultForm, severity: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </label>
            <label className="block">
              <span className="text-xs text-slate-300">Alarm Code</span>
              <input
                value={faultForm.related_alarm_code}
                onChange={(e) =>
                  setFaultForm({ ...faultForm, related_alarm_code: e.target.value })
                }
                placeholder="ALM-101"
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs text-slate-300">Signals</span>
              <input
                value={faultForm.related_signals}
                onChange={(e) => setFaultForm({ ...faultForm, related_signals: e.target.value })}
                placeholder="X010, D100"
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setNewModal(false)}
              className="rounded-lg border border-[var(--border)] px-4 py-2 text-xs text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950"
            >
              Submit Incident
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
