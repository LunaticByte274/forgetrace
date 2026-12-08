"use client";

import React, { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ClipboardList,
  Cpu,
  Download,
  Edit3,
  FileText,
  GitBranch,
  History,
  Layers,
  Plus,
  Search,
  Send,
  Trash2,
  Upload,
  Wrench,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { GroundedAnswerCard } from "@/components/grounded-answer-card";
import { TopologyGraph } from "@/components/topology-graph";
import { Modal, StatusBadge, SyntheticBadge } from "@/components/ui-primitives";
import { useWorkspace } from "@/components/workspace-provider";
import { apiFetch, getStoredAuth } from "@/lib/api";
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
  const router = useRouter();
  const { activeOrg, notify } = useWorkspace();
  const [tab, setTab] = useState<TabId>("overview");
  const [passport, setPassport] = useState<PassportPayload | null>(null);

  // Modals
  const [editModal, setEditModal] = useState(false);
  const [deleteModal, setDeleteModal] = useState(false);
  const [deleteConfirmCode, setDeleteConfirmCode] = useState("");
  const [compModal, setCompModal] = useState(false);
  const [relModal, setRelModal] = useState(false);
  const [sigModal, setSigModal] = useState(false);
  const [alarmModal, setAlarmModal] = useState(false);
  const [maintModal, setMaintModal] = useState(false);
  const [qualModal, setQualModal] = useState(false);

  const [editForm, setEditForm] = useState({
    name: "",
    commissioning_status: "commissioned",
    plc_manufacturer: "",
    plc_model: "",
    hmi_model: "",
    vision_system: "",
    robot_model: "",
    network_protocols: "",
    site: "",
    description: "",
  });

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

  const [relForm, setRelForm] = useState({
    source_component_id: "",
    target_component_id: "",
    relationship_type: "reports_signal",
    protocol_or_signal: "",
    evidence_source: "",
  });

  const [sigForm, setSigForm] = useState({
    tag_name: "",
    address: "",
    data_type: "BOOL",
    direction: "input",
    description: "",
    revision_tag: "rev-1.1",
  });

  const [alarmForm, setAlarmForm] = useState({
    alarm_code: "",
    severity: "high",
    title: "",
    description: "",
    probable_causes: "",
    recommended_checks: "",
  });

  const [maintForm, setMaintForm] = useState({
    record_type: "preventive",
    title: "",
    performed_by: "",
    parts_replaced: "",
    notes: "",
  });

  const [qualForm, setQualForm] = useState({
    batch_code: "",
    defect_category: "",
    inspection_station: "",
    defect_count: 0,
    sample_size: 500,
    notes: "",
  });

  // Intelligence Q&A state
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [answers, setAnswers] = useState<AskResponse[]>([]);
  const [uploading, setUploading] = useState(false);

  // I/O Filters
  const [ioFilter, setIoFilter] = useState("");
  const [ioRevFilter, setIoRevFilter] = useState("all");

  const loadPassport = useCallback(async () => {
    if (!activeOrg) return;
    try {
      const data = await apiFetch<PassportPayload>(`/machines/${id}`);
      setPassport(data);
      setEditForm({
        name: data.machine.name,
        commissioning_status: data.machine.commissioning_status,
        plc_manufacturer: data.machine.plc_manufacturer || "",
        plc_model: data.machine.plc_model || "",
        hmi_model: data.machine.hmi_model || "",
        vision_system: data.machine.vision_system || "",
        robot_model: data.machine.robot_model || "",
        network_protocols: data.machine.network_protocols || "",
        site: data.machine.site || "",
        description: data.machine.description || "",
      });
      if (data.components.length >= 2) {
        setRelForm((prev) => ({
          ...prev,
          source_component_id: prev.source_component_id || data.components[0].id,
          target_component_id: prev.target_component_id || data.components[1].id,
        }));
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to load machine passport", "error");
    }
  }, [activeOrg, id, notify]);

  useEffect(() => {
    loadPassport();
  }, [loadPassport]);

  async function handleUpdateMachine(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch(`/machines/${id}`, {
        method: "PATCH",
        body: JSON.stringify(editForm),
      });
      setEditModal(false);
      notify("Machine Passport updated", "success");
      await loadPassport();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Update failed", "error");
    }
  }

  async function handleDeleteMachine(e: React.FormEvent) {
    e.preventDefault();
    if (!passport || deleteConfirmCode !== passport.machine.machine_code) {
      notify("Machine code confirmation does not match", "error");
      return;
    }
    try {
      await apiFetch(`/machines/${id}`, { method: "DELETE" });
      notify(`Deleted machine ${passport.machine.machine_code}`, "info");
      router.push("/machines");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Delete failed", "error");
    }
  }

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

  async function handleAddRelationship(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch(`/machines/${id}/relationships`, {
        method: "POST",
        body: JSON.stringify(relForm),
      });
      setRelModal(false);
      notify("Verified component relationship recorded", "success");
      await loadPassport();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to add relationship", "error");
    }
  }

  async function handleAddSignal(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch(`/machines/${id}/signals`, {
        method: "POST",
        body: JSON.stringify(sigForm),
      });
      setSigModal(false);
      setSigForm({
        tag_name: "",
        address: "",
        data_type: "BOOL",
        direction: "input",
        description: "",
        revision_tag: "rev-1.1",
      });
      notify("PLC signal added to I/O Registry", "success");
      await loadPassport();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to add signal", "error");
    }
  }

  async function handleAddAlarm(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch(`/machines/${id}/alarms`, {
        method: "POST",
        body: JSON.stringify(alarmForm),
      });
      setAlarmModal(false);
      setAlarmForm({
        alarm_code: "",
        severity: "high",
        title: "",
        description: "",
        probable_causes: "",
        recommended_checks: "",
      });
      notify("Alarm definition added", "success");
      await loadPassport();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to add alarm", "error");
    }
  }

  async function handleAddMaintenance(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch(`/machines/${id}/maintenance`, {
        method: "POST",
        body: JSON.stringify(maintForm),
      });
      setMaintModal(false);
      setMaintForm({
        record_type: "preventive",
        title: "",
        performed_by: "",
        parts_replaced: "",
        notes: "",
      });
      notify("Maintenance activity recorded", "success");
      await loadPassport();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to record maintenance", "error");
    }
  }

  async function handleAddQuality(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch(`/machines/${id}/quality`, {
        method: "POST",
        body: JSON.stringify(qualForm),
      });
      setQualModal(false);
      setQualForm({
        batch_code: "",
        defect_category: "",
        inspection_station: "",
        defect_count: 0,
        sample_size: 500,
        notes: "",
      });
      notify("Quality inspection record saved", "success");
      await loadPassport();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to save quality record", "error");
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

  async function handleDownloadDoc(docId: string, docTitle: string) {
    const { token, orgId } = getStoredAuth();
    try {
      const res = await fetch(`/api-proxy/documents/${docId}/download`, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(orgId ? { "X-Organization-Id": orgId } : {}),
        },
      });
      if (!res.ok) throw new Error("Download failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = docTitle;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Download failed", "error");
    }
  }

  async function handleQuickHandoverReport() {
    try {
      await apiFetch("/reports/generate", {
        method: "POST",
        body: JSON.stringify({ machine_id: id, report_type: "handover_report" }),
      });
      notify("Handover report generated — opening Reports studio", "success");
      router.push("/reports");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to generate report", "error");
    }
  }

  async function handleDeleteIo(ioId: string) {
    try {
      await apiFetch(`/machines/${id}/io/${ioId}`, { method: "DELETE" });
      notify("Removed I/O mapping", "info");
      await loadPassport();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to delete I/O mapping", "error");
    }
  }

  async function handleDeleteAlarm(alarmId: string) {
    try {
      await apiFetch(`/machines/${id}/alarms/${alarmId}`, { method: "DELETE" });
      notify("Removed alarm definition", "info");
      await loadPassport();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to delete alarm", "error");
    }
  }

  async function handleDeleteComponent(compId: string) {
    try {
      await apiFetch(`/machines/${id}/components/${compId}`, { method: "DELETE" });
      notify("Removed component", "info");
      await loadPassport();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to delete component", "error");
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
  const completenessChecks = [
    { label: "Identity & PLC", ok: Boolean(m.plc_model && m.machine_code) },
    { label: "Components", ok: passport.components.length > 0 },
    { label: "I/O Registry", ok: passport.io_mappings.length > 0 },
    { label: "Documents", ok: passport.documents.length > 0 },
    { label: "Verified Memory", ok: passport.incidents.some((i) => i.resolution_verified) },
  ];
  const completenessScore = completenessChecks.filter((c) => c.ok).length;
  const ioRevisions = Array.from(new Set(passport.io_mappings.map((i) => i.revision_tag)));
  const filteredIo = passport.io_mappings.filter((io) => {
    const revMatch = ioRevFilter === "all" || io.revision_tag === ioRevFilter;
    const textMatch = `${io.plc_address} ${io.signal_name} ${io.device_name} ${io.description}`
      .toLowerCase()
      .includes(ioFilter.toLowerCase());
    return revMatch && textMatch;
  });

  return (
    <AppShell
      title={`${m.machine_code} — ${m.name}`}
      subtitle={`Permanent Machine Passport • ${m.site || "Unassigned Site"}`}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {m.is_synthetic_demo && <SyntheticBadge />}
          <StatusBadge status={m.commissioning_status} />
          <button
            onClick={handleQuickHandoverReport}
            className="inline-flex items-center gap-1 rounded-lg border border-sky-500/35 bg-sky-500/10 px-2.5 py-1 text-xs font-medium text-sky-200 hover:bg-sky-500/20"
          >
            <ClipboardList className="h-3.5 w-3.5" /> Handover Report
          </button>
          <button
            onClick={() => setEditModal(true)}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs text-slate-200 hover:bg-white/5"
          >
            <Edit3 className="h-3.5 w-3.5" /> Edit
          </button>
          <button
            onClick={() => setDeleteModal(true)}
            className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 px-2.5 py-1 text-xs text-red-300 hover:bg-red-500/10"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      }
    >
      {/* Passport Knowledge Completeness Ribbon */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] font-semibold text-amber-300">
            PASSPORT READINESS: {completenessScore}/5
          </span>
          <span className="text-[var(--muted)]">Derived from live passport records</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {completenessChecks.map((chk) => (
            <span
              key={chk.label}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px] ${
                chk.ok
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                  : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)]"
              }`}
            >
              <CheckCircle2 className="h-3 w-3" />
              {chk.label}
            </span>
          ))}
        </div>
      </div>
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
                  ? "border border-amber-500/30 bg-amber-500/15 text-amber-300"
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
                <div
                  key={k}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-3"
                >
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
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-100">
                  Interactive Control & Signal Topology ({passport.relationships.length} verified links)
                </h2>
                <p className="text-xs text-[var(--muted)]">
                  Every connection preserves its engineering source document—no unverified links invented.
                </p>
              </div>
              {passport.components.length >= 2 && (
                <button
                  onClick={() => setRelModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/10 px-3 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-500/20"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Verified Link
                </button>
              )}
            </div>
            <TopologyGraph
              components={passport.components}
              relationships={passport.relationships}
            />
          </section>

          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-slate-100">
                Indexed PLC I/O Mappings ({filteredIo.length} / {passport.io_mappings.length})
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    value={ioFilter}
                    onChange={(e) => setIoFilter(e.target.value)}
                    placeholder="Filter tag/address..."
                    className="rounded-lg border border-[var(--border)] bg-[var(--bg)] py-1.5 pl-8 pr-2.5 text-xs outline-none focus:border-sky-400"
                  />
                </div>
                <select
                  value={ioRevFilter}
                  onChange={(e) => setIoRevFilter(e.target.value)}
                  className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 font-mono text-xs"
                >
                  <option value="all">All Revisions</option>
                  {ioRevisions.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <button
                  onClick={() => setSigModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400"
                >
                  <Plus className="h-3.5 w-3.5" /> Add PLC Signal
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border)] text-[10px] uppercase tracking-wider text-[var(--muted)]">
                    <th className="py-2 pr-3">Rev</th>
                    <th className="py-2 pr-3">Address</th>
                    <th className="py-2 pr-3">Signal Name</th>
                    <th className="py-2 pr-3">Dir</th>
                    <th className="py-2 pr-3">Device</th>
                    <th className="py-2 pr-3">Description</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredIo.map((io) => (
                    <tr key={io.id} className="border-b border-[var(--border)]/60">
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-amber-300">
                        {io.revision_tag}
                      </td>
                      <td className="py-2.5 pr-3 font-mono font-semibold text-sky-300">
                        {io.plc_address}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-slate-200">{io.signal_name}</td>
                      <td className="py-2.5 pr-3 text-[10px] uppercase text-[var(--muted)]">
                        {io.direction}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-300">{io.device_name}</td>
                      <td className="py-2.5 pr-3 text-[var(--muted)]">{io.description}</td>
                      <td className="py-2.5 text-right">
                        <button
                          onClick={() => handleDeleteIo(io.id)}
                          className="rounded p-1 text-slate-500 hover:text-red-300"
                          title="Delete I/O row"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-100">
                Alarm Definitions ({passport.alarms.length})
              </h2>
              <button
                onClick={() => setAlarmModal(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/20"
              >
                <Plus className="h-3.5 w-3.5" /> Add Alarm
              </button>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {passport.alarms.map((a) => (
                <div
                  key={a.id}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold text-amber-300">
                      {a.alarm_code}
                    </span>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={a.severity} />
                      <button
                        onClick={() => handleDeleteAlarm(a.id)}
                        className="rounded p-1 text-slate-500 hover:text-red-300"
                        title="Delete alarm"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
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
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-100">
              Registered Subsystems & Hardware ({passport.components.length})
            </h2>
            <div className="flex gap-2">
              {passport.components.length >= 2 && (
                <button
                  onClick={() => setRelModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/10 px-3 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-500/20"
                >
                  <GitBranch className="h-3.5 w-3.5" /> Link Components
                </button>
              )}
              <button
                onClick={() => setCompModal(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400"
              >
                <Plus className="h-3.5 w-3.5" /> Add Component
              </button>
            </div>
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
                  <div className="flex items-center gap-2">
                    <span className="rounded border border-[var(--border)] px-2 py-0.5 text-[10px] uppercase text-[var(--muted)]">
                      {c.category}
                    </span>
                    <button
                      onClick={() => handleDeleteComponent(c.id)}
                      className="rounded p-1 text-slate-500 hover:text-red-300"
                      title="Delete component"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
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
                <div className="flex items-center gap-2">
                  <StatusBadge status={d.ingestion_status} />
                  <button
                    onClick={() => handleDownloadDoc(d.id, d.title)}
                    className="rounded-lg border border-[var(--border)] p-2 text-slate-300 hover:bg-white/5"
                    title="Download original document"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                </div>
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
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-100">
                Maintenance Records ({passport.maintenance_records.length})
              </h2>
              <button
                onClick={() => setMaintModal(true)}
                className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950"
              >
                <Plus className="h-3.5 w-3.5" /> Log Maintenance
              </button>
            </div>
            <div className="space-y-3">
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
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-100">
                Quality Inspection History ({passport.quality_records.length})
              </h2>
              <button
                onClick={() => setQualModal(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-sky-500/35 bg-sky-500/10 px-3 py-1.5 text-xs font-medium text-sky-200"
              >
                <Plus className="h-3.5 w-3.5" /> Log Batch
              </button>
            </div>
            <div className="space-y-3">
              {passport.quality_records.map((q) => {
                const rate = ((q.defect_count / Math.max(q.sample_size, 1)) * 100).toFixed(2);
                return (
                  <div
                    key={q.id}
                    className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-4 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-amber-300">{q.batch_code}</span>
                      <span className="font-mono text-slate-200">
                        {q.defect_count} / {q.sample_size} ({rate}%)
                      </span>
                    </div>
                    <div className="mt-1 font-medium text-slate-100">
                      {q.defect_category} @ {q.inspection_station}
                    </div>
                    {q.notes && <p className="mt-1 text-[var(--muted)]">{q.notes}</p>}
                  </div>
                );
              })}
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

      {/* Edit Machine Modal */}
      <Modal open={editModal} onClose={() => setEditModal(false)} title="Edit Machine Passport">
        <form onSubmit={handleUpdateMachine} className="space-y-3 text-xs">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-slate-300">Name</span>
              <input
                required
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-slate-300">Commissioning Status</span>
              <select
                value={editForm.commissioning_status}
                onChange={(e) =>
                  setEditForm({ ...editForm, commissioning_status: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
              >
                <option value="commissioned">commissioned</option>
                <option value="in_commissioning">in_commissioning</option>
                <option value="maintenance">maintenance</option>
                <option value="decommissioned">decommissioned</option>
              </select>
            </label>
            <label className="block">
              <span className="text-slate-300">PLC Model</span>
              <input
                value={editForm.plc_model}
                onChange={(e) => setEditForm({ ...editForm, plc_model: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-slate-300">Vision System</span>
              <input
                value={editForm.vision_system}
                onChange={(e) => setEditForm({ ...editForm, vision_system: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditModal(false)}
              className="rounded-lg border border-[var(--border)] px-4 py-2 text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-amber-500 px-4 py-2 font-semibold text-slate-950"
            >
              Save Changes
            </button>
          </div>
        </form>
      </Modal>

      {/* Safe Delete Confirmation Modal */}
      <Modal open={deleteModal} onClose={() => setDeleteModal(false)} title="Delete Machine Passport">
        <form onSubmit={handleDeleteMachine} className="space-y-4 text-xs">
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-red-200">
            This permanently deletes <strong>{m.machine_code}</strong> and all linked components,
            documents, signals, and incident memory. Type{" "}
            <code className="font-mono font-bold">{m.machine_code}</code> to confirm.
          </div>
          <input
            required
            value={deleteConfirmCode}
            onChange={(e) => setDeleteConfirmCode(e.target.value)}
            placeholder={m.machine_code}
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteModal(false)}
              className="rounded-lg border border-[var(--border)] px-4 py-2 text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-red-500 px-4 py-2 font-semibold text-white"
            >
              Permanently Delete
            </button>
          </div>
        </form>
      </Modal>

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
              <span className="text-xs text-slate-300">Model</span>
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

      {/* Add Relationship Modal */}
      <Modal open={relModal} onClose={() => setRelModal(false)} title="Link Verified Components">
        <form onSubmit={handleAddRelationship} className="space-y-3 text-xs">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-slate-300">Source Component</span>
              <select
                value={relForm.source_component_id}
                onChange={(e) => setRelForm({ ...relForm, source_component_id: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
              >
                {passport.components.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.component_code} — {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-slate-300">Target Component</span>
              <select
                value={relForm.target_component_id}
                onChange={(e) => setRelForm({ ...relForm, target_component_id: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
              >
                {passport.components.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.component_code} — {c.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="block">
            <span className="text-slate-300">Relationship Type *</span>
            <input
              required
              value={relForm.relationship_type}
              onChange={(e) => setRelForm({ ...relForm, relationship_type: e.target.value })}
              placeholder="triggers_input / reports_result / actuates"
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-slate-300">Protocol or Signal</span>
            <input
              value={relForm.protocol_or_signal}
              onChange={(e) => setRelForm({ ...relForm, protocol_or_signal: e.target.value })}
              placeholder="X015 (24VDC PNP)"
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm font-mono"
            />
          </label>
          <label className="block">
            <span className="text-slate-300">Evidence Source *</span>
            <input
              required
              value={relForm.evidence_source}
              onChange={(e) => setRelForm({ ...relForm, evidence_source: e.target.value })}
              placeholder="Electrical Schematic Sheet 4 / I/O List Rev 1.1"
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setRelModal(false)}
              className="rounded-lg border border-[var(--border)] px-4 py-2 text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-sky-500 px-4 py-2 font-semibold text-slate-950"
            >
              Save Verified Link
            </button>
          </div>
        </form>
      </Modal>

      {/* Add PLC Signal Modal */}
      <Modal open={sigModal} onClose={() => setSigModal(false)} title="Add PLC Signal / I/O Mapping">
        <form onSubmit={handleAddSignal} className="space-y-3 text-xs">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-slate-300">PLC Address *</span>
              <input
                required
                value={sigForm.address}
                onChange={(e) => setSigForm({ ...sigForm, address: e.target.value })}
                placeholder="X030"
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono text-sm"
              />
            </label>
            <label className="block">
              <span className="text-slate-300">Signal Tag Name *</span>
              <input
                required
                value={sigForm.tag_name}
                onChange={(e) => setSigForm({ ...sigForm, tag_name: e.target.value })}
                placeholder="Safety_Gate_Closed"
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono text-sm"
              />
            </label>
            <label className="block">
              <span className="text-slate-300">Direction</span>
              <select
                value={sigForm.direction}
                onChange={(e) => setSigForm({ ...sigForm, direction: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
              >
                <option value="input">input</option>
                <option value="output">output</option>
                <option value="register">register</option>
              </select>
            </label>
            <label className="block">
              <span className="text-slate-300">Revision Tag</span>
              <input
                value={sigForm.revision_tag}
                onChange={(e) => setSigForm({ ...sigForm, revision_tag: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono text-sm"
              />
            </label>
          </div>
          <label className="block">
            <span className="text-slate-300">Description *</span>
            <input
              required
              value={sigForm.description}
              onChange={(e) => setSigForm({ ...sigForm, description: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSigModal(false)}
              className="rounded-lg border border-[var(--border)] px-4 py-2 text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-amber-500 px-4 py-2 font-semibold text-slate-950"
            >
              Save Signal
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Alarm Modal */}
      <Modal open={alarmModal} onClose={() => setAlarmModal(false)} title="Add Alarm Definition">
        <form onSubmit={handleAddAlarm} className="space-y-3 text-xs">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-slate-300">Alarm Code *</span>
              <input
                required
                value={alarmForm.alarm_code}
                onChange={(e) => setAlarmForm({ ...alarmForm, alarm_code: e.target.value })}
                placeholder="ALM-410"
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono text-sm"
              />
            </label>
            <label className="block">
              <span className="text-slate-300">Severity</span>
              <select
                value={alarmForm.severity}
                onChange={(e) => setAlarmForm({ ...alarmForm, severity: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
              >
                <option value="critical">critical</option>
                <option value="high">high</option>
                <option value="warning">warning</option>
                <option value="low">low</option>
              </select>
            </label>
          </div>
          <label className="block">
            <span className="text-slate-300">Title *</span>
            <input
              required
              value={alarmForm.title}
              onChange={(e) => setAlarmForm({ ...alarmForm, title: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-slate-300">Description *</span>
            <textarea
              required
              rows={2}
              value={alarmForm.description}
              onChange={(e) => setAlarmForm({ ...alarmForm, description: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-slate-300">Recommended Checks</span>
            <input
              value={alarmForm.recommended_checks}
              onChange={(e) => setAlarmForm({ ...alarmForm, recommended_checks: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAlarmModal(false)}
              className="rounded-lg border border-[var(--border)] px-4 py-2 text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-amber-500 px-4 py-2 font-semibold text-slate-950"
            >
              Save Alarm
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Maintenance Modal */}
      <Modal open={maintModal} onClose={() => setMaintModal(false)} title="Log Maintenance Activity">
        <form onSubmit={handleAddMaintenance} className="space-y-3 text-xs">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-slate-300">Type</span>
              <select
                value={maintForm.record_type}
                onChange={(e) => setMaintForm({ ...maintForm, record_type: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
              >
                <option value="preventive">preventive</option>
                <option value="corrective">corrective</option>
                <option value="calibration">calibration</option>
              </select>
            </label>
            <label className="block">
              <span className="text-slate-300">Performed By *</span>
              <input
                required
                value={maintForm.performed_by}
                onChange={(e) => setMaintForm({ ...maintForm, performed_by: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
              />
            </label>
          </div>
          <label className="block">
            <span className="text-slate-300">Title *</span>
            <input
              required
              value={maintForm.title}
              onChange={(e) => setMaintForm({ ...maintForm, title: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-slate-300">Parts Replaced</span>
            <input
              value={maintForm.parts_replaced}
              onChange={(e) => setMaintForm({ ...maintForm, parts_replaced: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-slate-300">Notes</span>
            <textarea
              rows={2}
              value={maintForm.notes}
              onChange={(e) => setMaintForm({ ...maintForm, notes: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setMaintModal(false)}
              className="rounded-lg border border-[var(--border)] px-4 py-2 text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-amber-500 px-4 py-2 font-semibold text-slate-950"
            >
              Save Maintenance
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Quality Record Modal */}
      <Modal open={qualModal} onClose={() => setQualModal(false)} title="Log Quality Inspection Batch">
        <form onSubmit={handleAddQuality} className="space-y-3 text-xs">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-slate-300">Batch Code *</span>
              <input
                required
                value={qualForm.batch_code}
                onChange={(e) => setQualForm({ ...qualForm, batch_code: e.target.value })}
                placeholder="BATCH-2026-1208"
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono text-sm"
              />
            </label>
            <label className="block">
              <span className="text-slate-300">Inspection Station *</span>
              <input
                required
                value={qualForm.inspection_station}
                onChange={(e) => setQualForm({ ...qualForm, inspection_station: e.target.value })}
                placeholder="Keyence IV3"
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-slate-300">Defect Category *</span>
              <input
                required
                value={qualForm.defect_category}
                onChange={(e) => setQualForm({ ...qualForm, defect_category: e.target.value })}
                placeholder="Skewed Label"
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="text-slate-300">Defects</span>
                <input
                  type="number"
                  min={0}
                  value={qualForm.defect_count}
                  onChange={(e) =>
                    setQualForm({ ...qualForm, defect_count: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
                />
              </label>
              <label className="block">
                <span className="text-slate-300">Sample Size</span>
                <input
                  type="number"
                  min={1}
                  value={qualForm.sample_size}
                  onChange={(e) =>
                    setQualForm({ ...qualForm, sample_size: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
                />
              </label>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setQualModal(false)}
              className="rounded-lg border border-[var(--border)] px-4 py-2 text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-sky-500 px-4 py-2 font-semibold text-slate-950"
            >
              Save Batch
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
