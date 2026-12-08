"use client";

import React, { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bot,
  Cpu,
  FileText,
  GitBranch,
  History,
  Layers,
  Plus,
  Send,
  Upload,
  Wrench,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { GroundedAnswerCard } from "@/components/grounded-answer-card";
import { Modal, StatusBadge, SyntheticBadge } from "@/components/ui-primitives";
import { useWorkspace } from "@/components/workspace-provider";
import { apiFetch } from "@/lib/api";
import type {
  AlarmItem,
  AskResponse,
  ComponentItem,
  ComponentRelationship,
  IOMappingItem,
  Machine,
} from "@/lib/types";

type TabId =
  | "overview"
  | "architecture"
  | "components"
  | "documentation"
  | "intelligence"
  | "incidents"
  | "maintenance"
  | "history";

interface PassportPayload {
  machine: Machine;
  components: ComponentItem[];
  relationships: ComponentRelationship[];
  io_mappings: IOMappingItem[];
  alarms: AlarmItem[];
  documents: {
    id: string;
    title: string;
    doc_type: string;
    current_version: number;
    ingestion_status: string;
    is_synthetic_demo: boolean;
    updated_at: string;
  }[];
  incidents: {
    id: string;
    incident_code: string;
    title: string;
    reported_symptom: string;
    severity: string;
    status: string;
    confirmed_cause?: string | null;
    corrective_action?: string | null;
    resolution_verified: boolean;
    created_at: string;
  }[];
  maintenance_records: {
    id: string;
    record_type: string;
    title: string;
    performed_by: string;
    performed_at: string;
    parts_replaced?: string | null;
    notes?: string | null;
    status: string;
  }[];
  engineering_changes: {
    id: string;
    change_code: string;
    title: string;
    base_revision: string;
    target_revision: string;
    summary: string;
    created_at: string;
  }[];
  quality_records: {
    id: string;
    batch_code: string;
    defect_category: string;
    inspection_station: string;
    defect_count: number;
    sample_size: number;
    notes?: string | null;
  }[];
  history: {
    id: string;
    action: string;
    metadata: Record<string, unknown>;
    created_at: string;
  }[];
}

const TABS: { id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "overview", label: "Overview", icon: Cpu },
  { id: "architecture", label: "Technical Architecture", icon: Layers },
  { id: "components", label: "Components", icon: GitBranch },
  { id: "documentation", label: "Documentation", icon: FileText },
  { id: "intelligence", label: "Engineering Intelligence", icon: Bot },
  { id: "incidents", label: "Incidents", icon: AlertTriangle },
  { id: "maintenance", label: "Maintenance & Quality", icon: Wrench },
  { id: "history", label: "History", icon: History },
];

export default function MachinePassportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { activeOrg, notify } = useWorkspace();
  const [tab, setTab] = useState<TabId>("overview");
  const [passport, setPassport] = useState<PassportPayload | null>(null);
  const [compModal, setCompModal] = useState(false);
  const [compForm, setCompForm] = useState({
    component_code: "",
    name: "",
    category: "Sensor",
    manufacturer: "",
    model: "",
    ip_address: "",
    firmware_version: "",
    notes: "",
  });

  // Intelligence Q&A state
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [answers, setAnswers] = useState<AskResponse[]>([]);

  // Quick Upload state
  const [uploading, setUploading] = useState(false);

  const loadPassport = useCallback(async () => {
    if (!activeOrg) return;
    try {
      const data = await apiFetch<PassportPayload>(`/machines/${id}`);
      setPassport(data);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to load machine passport", "error");
    }
  }, [activeOrg, id, notify]);

  useEffect(() => {
    loadPassport();
  }, [loadPassport]);

  async function handleAddComponent(e: React.FormEvent) {
    e.preventDefault();
    if (!passport) return;
    const tempId = `opt-${Date.now()}`;
    const optimistic: ComponentItem = {
      id: tempId,
      machine_id: passport.machine.id,
      ...compForm,
      is_synthetic_demo: passport.machine.is_synthetic_demo,
    };
    setPassport({ ...passport, components: [...passport.components, optimistic] });
    setCompModal(false);
    const payload = { ...compForm };
    setCompForm({
      component_code: "",
      name: "",
      category: "Sensor",
      manufacturer: "",
      model: "",
      ip_address: "",
      firmware_version: "",
      notes: "",
    });
    try {
      const created = await apiFetch<ComponentItem>(`/machines/${id}/components`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setPassport((prev) =>
        prev
          ? { ...prev, components: prev.components.map((c) => (c.id === tempId ? created : c)) }
          : prev
      );
      notify(`Added component ${created.component_code}`, "success");
    } catch (err) {
      setPassport((prev) =>
        prev ? { ...prev, components: prev.components.filter((c) => c.id !== tempId) } : prev
      );
      notify(err instanceof Error ? err.message : "Failed to add component", "error");
    }
  }

  async function handleAsk(promptOverride?: string) {
    const q = (promptOverride ?? question).trim();
    if (!q) return;
    setAsking(true);
    try {
      const res = await apiFetch<AskResponse>("/intelligence/ask", {
        method: "POST",
        body: JSON.stringify({ machine_id: id, question: q }),
      });
      setAnswers((prev) => [res, ...prev]);
      if (!promptOverride) setQuestion("");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Query failed", "error");
    } finally {
      setAsking(false);
    }
  }

  async function handleQuickUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    const fd = new FormData();
    fd.append("file", file);
    fd.append("machine_id", id);
    fd.append("title", file.name);
    fd.append("doc_type", file.name.toLowerCase().endsWith(".csv") ? "io_list" : "manual");
    fd.append("revision_tag", "rev-1.1");
    try {
      await apiFetch("/documents/upload", { method: "POST", body: fd });
      notify(`Ingested ${file.name}`, "success");
      await loadPassport();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Upload failed", "error");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  if (!passport) {
    return (
      <AppShell title="Machine Passport" subtitle="Loading machine telemetry & knowledge...">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-8 text-xs text-[var(--muted)]">
          Loading Machine Passport...
        </div>
      </AppShell>
    );
  }

  const m = passport.machine;

  return (
    <AppShell
      title={`${m.machine_code} — ${m.name}`}
      subtitle={`Permanent Machine Passport • ${m.site || "Unassigned Site"}`}
      actions={
        <div className="flex items-center gap-2">
          {m.is_synthetic_demo && <SyntheticBadge />}
          <StatusBadge status={m.commissioning_status} />
        </div>
      }
    >
      {/* 8-Tab Workspace Ribbon */}
      <div className="mb-6 flex flex-wrap gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1.5">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition ${
                active
                  ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                  : "text-slate-300 hover:bg-white/5"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW */}
      {tab === "overview" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <h2 className="text-sm font-semibold text-slate-100">Technical Identity</h2>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
              {[
                ["Machine Code", m.machine_code],
                ["Manufacturer", m.manufacturer || "—"],
                ["Model", m.model || "—"],
                ["Serial Number", m.serial_number || "—"],
                ["Category", m.machine_category || "—"],
                ["Customer", m.customer || "—"],
                ["Installation Date", m.installation_date || "—"],
                ["Site", m.site || "—"],
              ].map(([k, v]) => (
                <div key={k} className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-3">
                  <dt className="text-[10px] uppercase tracking-wider text-[var(--muted)]">{k}</dt>
                  <dd className="mt-1 font-medium text-slate-200">{v}</dd>
                </div>
              ))}
            </dl>
            {m.description && (
              <p className="mt-4 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3 text-xs leading-5 text-slate-300">
                {m.description}
              </p>
            )}
          </section>

          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <h2 className="text-sm font-semibold text-slate-100">Automation Stack Summary</h2>
            <div className="mt-4 space-y-3 text-xs">
              {[
                ["PLC Controller", `${m.plc_manufacturer || "—"} ${m.plc_model || ""}`],
                ["HMI Interface", m.hmi_model || "—"],
                ["Vision Systems", m.vision_system || "—"],
                ["Robotics", m.robot_model || "—"],
                ["Industrial Protocols", m.network_protocols || "—"],
              ].map(([k, v]) => (
                <div
                  key={k}
                  className="flex items-center justify-between gap-4 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2.5"
                >
                  <span className="text-[var(--muted)]">{k}</span>
                  <span className="text-right font-mono text-slate-200">{v}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: TECHNICAL ARCHITECTURE */}
      {tab === "architecture" && (
        <div className="space-y-6">
          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <h2 className="text-sm font-semibold text-slate-100">
              Verified Component Signal & Dependency Graph ({passport.relationships.length})
            </h2>
            <p className="mt-1 text-xs text-[var(--muted)]">
              Every relationship retains its engineering source document—no unverified links invented.
            </p>
            <div className="mt-4 space-y-2.5">
              {passport.relationships.map((rel) => (
                <div
                  key={rel.id}
                  className="flex flex-col justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-4 sm:flex-row sm:items-center"
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded bg-sky-500/15 px-2 py-1 font-medium text-sky-200">
                      {rel.source_component_name}
                    </span>
                    <span className="font-mono text-amber-300">--[{rel.relationship_type}]--&gt;</span>
                    <span className="rounded bg-emerald-500/15 px-2 py-1 font-medium text-emerald-200">
                      {rel.target_component_name}
                    </span>
                  </div>
                  <div className="text-right">
                    <div className="font-mono text-[11px] text-slate-200">
                      {rel.protocol_or_signal || "—"}
                    </div>
                    <div className="text-[10px] text-[var(--muted)]">
                      Source: {rel.evidence_source}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <h2 className="text-sm font-semibold text-slate-100">
              Indexed PLC I/O Mappings ({passport.io_mappings.length})
            </h2>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border)] text-[10px] uppercase tracking-wider text-[var(--muted)]">
                    <th className="py-2 pr-3">Rev</th>
                    <th className="py-2 pr-3">Address</th>
                    <th className="py-2 pr-3">Signal Name</th>
                    <th className="py-2 pr-3">Dir</th>
                    <th className="py-2 pr-3">Device</th>
                    <th className="py-2 pr-3">Description</th>
                  </tr>
                </thead>
                <tbody>
                  {passport.io_mappings.map((io) => (
                    <tr key={io.id} className="border-b border-[var(--border)]/60">
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-amber-300">
                        {io.revision_tag}
                      </td>
                      <td className="py-2.5 pr-3 font-mono font-semibold text-sky-300">
                        {io.plc_address}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-slate-200">{io.signal_name}</td>
                      <td className="py-2.5 pr-3 uppercase text-[10px] text-[var(--muted)]">
                        {io.direction}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-300">{io.device_name}</td>
                      <td className="py-2.5 pr-3 text-[var(--muted)]">{io.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <h2 className="text-sm font-semibold text-slate-100">
              Alarm Definitions ({passport.alarms.length})
            </h2>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {passport.alarms.map((a) => (
                <div
                  key={a.id}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold text-amber-300">
                      {a.alarm_code}
                    </span>
                    <StatusBadge status={a.severity} />
                  </div>
                  <div className="mt-1.5 text-sm font-medium text-slate-100">{a.title}</div>
                  <p className="mt-1 text-xs text-[var(--muted)]">{a.description}</p>
                  {a.recommended_checks && (
                    <div className="mt-2 rounded bg-[var(--bg)] p-2 text-[11px] text-emerald-300">
                      Checks: {a.recommended_checks}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: COMPONENTS */}
      {tab === "components" && (
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-100">
              Registered Subsystems & Hardware ({passport.components.length})
            </h2>
            <button
              onClick={() => setCompModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400"
            >
              <Plus className="h-3.5 w-3.5" /> Add Component
            </button>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {passport.components.map((c) => (
              <div
                key={c.id}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-sky-300">
                    {c.component_code}
                  </span>
                  <span className="rounded border border-[var(--border)] px-2 py-0.5 text-[10px] uppercase text-[var(--muted)]">
                    {c.category}
                  </span>
                </div>
                <div className="mt-1.5 text-sm font-medium text-slate-100">{c.name}</div>
                <div className="mt-1 text-xs text-[var(--muted)]">
                  {c.manufacturer || "—"} {c.model || ""}
                </div>
                <div className="mt-2 flex flex-wrap gap-3 font-mono text-[10px] text-slate-400">
                  {c.ip_address && <span>IP: {c.ip_address}</span>}
                  {c.firmware_version && <span>FW: {c.firmware_version}</span>}
                </div>
                {c.notes && <p className="mt-2 text-xs text-slate-400">{c.notes}</p>}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* TAB 4: DOCUMENTATION */}
      {tab === "documentation" && (
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Machine Engineering Documentation ({passport.documents.length})
              </h2>
              <p className="text-xs text-[var(--muted)]">
                Supports PDF, CSV, XLSX, Markdown, TXT, JSON, YAML, PNG, JPG.
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-sky-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400">
              <Upload className="h-3.5 w-3.5" />
              {uploading ? "Ingesting..." : "Upload Document"}
              <input type="file" className="hidden" onChange={handleQuickUpload} />
            </label>
          </div>
          <div className="space-y-2.5">
            {passport.documents.map((d) => (
              <div
                key={d.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-4"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-slate-100">{d.title}</span>
                    {d.is_synthetic_demo && <SyntheticBadge />}
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-[var(--muted)]">
                    Type: {d.doc_type} • Version: v{d.current_version}
                  </div>
                </div>
                <StatusBadge status={d.ingestion_status} />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* TAB 5: ENGINEERING INTELLIGENCE */}
      {tab === "intelligence" && (
        <div className="space-y-5">
          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <h2 className="text-sm font-semibold text-slate-100">
              Machine-Scoped Engineering Assistant ({m.machine_code})
            </h2>
            <p className="mt-1 text-xs text-[var(--muted)]">
              Answers strictly from indexed documents, I/O mappings, alarms, and verified incidents.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  handleAsk(
                    "Which PLC signal receives the inspection result from the Keyence vision system?"
                  )
                }
                className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-1.5 text-xs text-sky-200 hover:bg-sky-500/20"
              >
                Demo Scenario B: Keyence IV3 PLC Signal
              </button>
              <button
                type="button"
                onClick={() =>
                  handleAsk("What is the torque setting for the third-axis stepper motor?")
                }
                className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-200 hover:bg-amber-500/20"
              >
                Test Refusal: Undocumented Spec
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAsk();
              }}
              className="mt-4 flex gap-3"
            >
              <input
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder={`Ask an engineering question about ${m.machine_code}...`}
                className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-2.5 text-sm text-slate-100 outline-none focus:border-sky-400"
              />
              <button
                type="submit"
                disabled={asking}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {asking ? "Retrieving..." : "Ask"}
              </button>
            </form>
          </section>

          {answers.map((ans, idx) => (
            <GroundedAnswerCard key={idx} answer={ans} />
          ))}
        </div>
      )}

      {/* TAB 6: INCIDENTS */}
      {tab === "incidents" && (
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-100">
              Incident History & Permanent Memory ({passport.incidents.length})
            </h2>
            <Link
              href="/troubleshooting"
              className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400"
            >
              Open Troubleshooting Console
            </Link>
          </div>
          <div className="space-y-3">
            {passport.incidents.map((inc) => (
              <div
                key={inc.id}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-sky-300">{inc.incident_code}</span>
                    <StatusBadge status={inc.severity} />
                    <StatusBadge status={inc.status} />
                  </div>
                  {inc.resolution_verified && (
                    <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                      CONFIRMED PERMANENT MEMORY
                    </span>
                  )}
                </div>
                <div className="mt-2 text-sm font-medium text-slate-100">{inc.title}</div>
                <p className="mt-1 text-xs text-[var(--muted)]">{inc.reported_symptom}</p>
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
              </div>
            ))}
          </div>
        </section>
      )}

      {/* TAB 7: MAINTENANCE & QUALITY */}
      {tab === "maintenance" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <h2 className="text-sm font-semibold text-slate-100">
              Maintenance Records ({passport.maintenance_records.length})
            </h2>
            <div className="mt-4 space-y-3">
              {passport.maintenance_records.map((rec) => (
                <div
                  key={rec.id}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-4 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-100">{rec.title}</span>
                    <StatusBadge status={rec.status} />
                  </div>
                  <div className="mt-1 text-[var(--muted)]">
                    By {rec.performed_by} • {rec.record_type}
                  </div>
                  {rec.parts_replaced && (
                    <div className="mt-2 text-sky-300">Parts: {rec.parts_replaced}</div>
                  )}
                  {rec.notes && <p className="mt-1 text-slate-300">{rec.notes}</p>}
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <h2 className="text-sm font-semibold text-slate-100">
              Quality Inspection History ({passport.quality_records.length})
            </h2>
            <div className="mt-4 space-y-3">
              {passport.quality_records.map((q) => (
                <div
                  key={q.id}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-4 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-amber-300">{q.batch_code}</span>
                    <span className="font-mono text-slate-200">
                      {q.defect_count} / {q.sample_size} defects
                    </span>
                  </div>
                  <div className="mt-1 font-medium text-slate-100">
                    {q.defect_category} @ {q.inspection_station}
                  </div>
                  {q.notes && <p className="mt-1 text-[var(--muted)]">{q.notes}</p>}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 8: HISTORY */}
      {tab === "history" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <h2 className="text-sm font-semibold text-slate-100">
              Engineering Change Records ({passport.engineering_changes.length})
            </h2>
            <div className="mt-4 space-y-3">
              {passport.engineering_changes.map((ch) => (
                <div
                  key={ch.id}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-4 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-amber-300">{ch.change_code}</span>
                    <span className="font-mono text-sky-300">
                      {ch.base_revision} → {ch.target_revision}
                    </span>
                  </div>
                  <div className="mt-1 font-medium text-slate-100">{ch.title}</div>
                  <p className="mt-1 text-[var(--muted)]">{ch.summary}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <h2 className="text-sm font-semibold text-slate-100">Audit Timeline</h2>
            <div className="mt-4 space-y-2.5">
              {passport.history.map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs"
                >
                  <span className="font-mono text-slate-200">{h.action}</span>
                  <span className="font-mono text-[10px] text-[var(--muted)]">
                    {new Date(h.created_at).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Add Component Modal */}
      <Modal open={compModal} onClose={() => setCompModal(false)} title="Add Machine Component">
        <form onSubmit={handleAddComponent} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs text-slate-300">Component Code *</span>
              <input
                required
                value={compForm.component_code}
                onChange={(e) => setCompForm({ ...compForm, component_code: e.target.value })}
                placeholder="SNS-04"
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs text-slate-300">Name *</span>
              <input
                required
                value={compForm.name}
                onChange={(e) => setCompForm({ ...compForm, name: e.target.value })}
                placeholder="Safety Light Curtain"
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs text-slate-300">Category</span>
              <select
                value={compForm.category}
                onChange={(e) => setCompForm({ ...compForm, category: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
              >
                <option>PLC</option>
                <option>Vision System</option>
                <option>Industrial Robot</option>
                <option>HMI</option>
                <option>Sensor</option>
                <option>Actuator</option>
                <option>Motor Drive</option>
              </select>
            </label>
            <label className="block">
              <span className="text-xs text-slate-300">Manufacturer / Model</span>
              <input
                value={compForm.model}
                onChange={(e) => setCompForm({ ...compForm, model: e.target.value })}
                placeholder="Keyence GL-R"
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCompModal(false)}
              className="rounded-lg border border-[var(--border)] px-4 py-2 text-xs text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950"
            >
              Add Component
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
