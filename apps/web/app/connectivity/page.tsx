"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, Lock, Plus, Radio, RefreshCw, ShieldAlert, ShieldCheck, Trash2 } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Modal, StatusBadge, SyntheticBadge } from "@/components/ui-primitives";
import { useWorkspace } from "@/components/workspace-provider";
import { apiFetch } from "@/lib/api";
import type { Machine } from "@/lib/types";

interface Connector {
  id: string;
  machine_id: string;
  machine_code: string;
  name: string;
  protocol: string;
  endpoint_url: string;
  access_mode: string;
  polling_interval_sec: number;
  subscribed_nodes: string[];
  status: string;
  last_polled_at?: string | null;
  is_synthetic_demo: boolean;
}

interface TelemetryRow {
  id: string;
  machine_id: string;
  machine_code: string;
  metric_name: string;
  metric_value: number;
  unit: string;
  event_severity: string;
  source_protocol: string;
  recorded_at: string;
  is_synthetic_demo: boolean;
}

export default function ConnectivityPage() {
  const { activeOrg, notify } = useWorkspace();
  const [connectors, setConnectors] = useState<Connector[]>([]);
  const [machines, setMachines] = useState<Machine[]>([]);
  const [events, setEvents] = useState<TelemetryRow[]>([]);
  const [metricsAvailable, setMetricsAvailable] = useState<string[]>([]);
  const [selectedMetric, setSelectedMetric] = useState("motor_current_a");
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    machine_id: "",
    name: "",
    protocol: "opc_ua",
    endpoint_url: "opc.tcp://192.168.10.10:4840/readonly",
    polling_interval_sec: 15,
    nodes_text: "ns=2;s=PLC.Input_X010, ns=2;s=PLC.Result_D100",
  });

  const loadAll = useCallback(async () => {
    if (!activeOrg) return;
    try {
      const [cList, mList, tr] = await Promise.all([
        apiFetch<Connector[]>("/connectivity/connectors"),
        apiFetch<Machine[]>("/machines"),
        apiFetch<{ metrics_available: string[]; events: TelemetryRow[] }>("/connectivity/trends"),
      ]);
      setConnectors(cList);
      setMachines(mList);
      setEvents(tr.events);
      setMetricsAvailable(tr.metrics_available);
      if (tr.metrics_available.length > 0 && !tr.metrics_available.includes(selectedMetric)) {
        setSelectedMetric(tr.metrics_available[0]);
      }
      if (mList.length > 0 && !form.machine_id) {
        setForm((prev) => ({ ...prev, machine_id: mList[0].id }));
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to load connectivity", "error");
    }
  }, [activeOrg, notify, selectedMetric, form.machine_id]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleCreateConnector(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch("/connectivity/connectors", {
        method: "POST",
        body: JSON.stringify({
          machine_id: form.machine_id,
          name: form.name,
          protocol: form.protocol,
          endpoint_url: form.endpoint_url,
          access_mode: "read_only",
          polling_interval_sec: form.polling_interval_sec,
          subscribed_nodes: form.nodes_text
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
        }),
      });
      setModalOpen(false);
      notify("Registered read-only industrial connector", "success");
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to add connector", "error");
    }
  }

  async function handlePollSynthetic(id: string) {
    try {
      const res = await apiFetch<{ notice: string }>(`/connectivity/connectors/${id}/poll-synthetic`, {
        method: "POST",
      });
      notify(res.notice, "success");
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Poll failed", "error");
    }
  }

  async function handleDelete(id: string) {
    try {
      await apiFetch(`/connectivity/connectors/${id}`, { method: "DELETE" });
      notify("Connector removed", "info");
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Delete failed", "error");
    }
  }

  async function handleTestWriteBlock() {
    try {
      await apiFetch("/connectivity/write-attempt", { method: "POST" });
    } catch (err) {
      notify(err instanceof Error ? err.message : "Write blocked as expected", "info");
    }
  }

  const metricPoints = useMemo(
    () => events.filter((e) => e.metric_name === selectedMetric),
    [events, selectedMetric]
  );

  const svgPolyline = useMemo(() => {
    if (metricPoints.length === 0) return null;
    const vals = metricPoints.map((p) => p.metric_value);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = max - min || 1;
    const width = 640;
    const height = 160;
    const pts = metricPoints.map((p, idx) => {
      const x = metricPoints.length === 1 ? width / 2 : (idx / (metricPoints.length - 1)) * (width - 40) + 20;
      const y = height - 22 - ((p.metric_value - min) / span) * (height - 44);
      return { x, y, val: p.metric_value, time: p.recorded_at, sev: p.event_severity };
    });
    return {
      pointsAttr: pts.map((pt) => `${pt.x},${pt.y}`).join(" "),
      pts,
      min,
      max,
      unit: metricPoints[0].unit,
    };
  }, [metricPoints]);

  return (
    <AppShell
      title="Industrial Connectivity (Read-Only)"
      subtitle="Phase 4: Read-only OPC UA, MQTT, and vision telemetry ingestion with strict OT write protection."
      actions={
        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleTestWriteBlock}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/35 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-200 hover:bg-red-500/20"
          >
            <ShieldAlert className="h-3.5 w-3.5" /> Test OT Write Block
          </button>
          <button
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400"
          >
            <Plus className="h-3.5 w-3.5" /> Add Read-Only Connector
          </button>
        </div>
      }
    >
      {/* Safety Banner */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.08] px-4 py-3 text-xs text-emerald-100">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-300" />
          <span>
            <strong>Mandatory Read-Only Boundary:</strong> All connectors enforce{" "}
            <code className="font-mono text-emerald-300">access_mode=read_only</code>. Simulated
            polls generate explicitly labelled <code className="font-mono">[SYNTHETIC DEMO]</code>{" "}
            samples when no physical OT network is attached.
          </span>
        </div>
        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-300">
          <Lock className="h-3 w-3" /> PLC WRITES DISABLED
        </span>
      </div>

      {/* Connectors */}
      <div className="grid gap-4 lg:grid-cols-2">
        {connectors.map((c) => (
          <div
            key={c.id}
            className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Radio className="h-4 w-4 text-sky-400" />
                  <span className="font-mono text-xs font-semibold text-amber-300">
                    {c.machine_code}
                  </span>
                  <span className="rounded border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-mono text-[10px] uppercase text-sky-300">
                    {c.protocol}
                  </span>
                  <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] uppercase text-emerald-300">
                    {c.access_mode}
                  </span>
                  {c.is_synthetic_demo && <SyntheticBadge />}
                </div>
                <h2 className="mt-2 text-sm font-semibold text-slate-100">{c.name}</h2>
              </div>
              <StatusBadge status={c.status} />
            </div>

            <div className="mt-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono text-[11px] text-slate-300">
              {c.endpoint_url}
            </div>

            {c.subscribed_nodes.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {c.subscribed_nodes.map((node) => (
                  <span
                    key={node}
                    className="rounded border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 font-mono text-[10px] text-slate-300"
                  >
                    {node}
                  </span>
                ))}
              </div>
            )}

            <div className="mt-4 flex items-center justify-between border-t border-[var(--border)] pt-3">
              <span className="font-mono text-[10px] text-[var(--muted)]">
                Interval: {c.polling_interval_sec}s
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handlePollSynthetic(c.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/10 px-3 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-500/20"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Emit Synthetic Sample
                </button>
                <button
                  onClick={() => handleDelete(c.id)}
                  className="rounded-lg border border-[var(--border)] p-1.5 text-slate-400 hover:text-red-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Historical Trend Analysis */}
      <section className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-sky-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              Historical Signal Trend Analysis
            </h2>
          </div>
          <select
            value={selectedMetric}
            onChange={(e) => setSelectedMetric(e.target.value)}
            className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 font-mono text-xs"
          >
            {metricsAvailable.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        {svgPolyline ? (
          <div className="rounded-xl border border-[var(--border)] bg-[#060a11] p-4">
            <svg viewBox="0 0 640 160" className="h-44 w-full">
              <polyline
                fill="none"
                stroke="#38bdf8"
                strokeWidth="2.2"
                points={svgPolyline.pointsAttr}
              />
              {svgPolyline.pts.map((pt, i) => (
                <circle
                  key={i}
                  cx={pt.x}
                  cy={pt.y}
                  r="4"
                  fill={pt.sev === "warning" ? "#f59e0b" : "#38bdf8"}
                />
              ))}
            </svg>
            <div className="mt-2 flex justify-between font-mono text-[11px] text-[var(--muted)]">
              <span>
                Min: {svgPolyline.min} {svgPolyline.unit}
              </span>
              <span>{metricPoints.length} sample(s)</span>
              <span>
                Max: {svgPolyline.max} {svgPolyline.unit}
              </span>
            </div>
          </div>
        ) : (
          <div className="text-xs text-[var(--muted)]">No telemetry samples recorded yet.</div>
        )}

        {/* Recent Event Table */}
        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border)] text-[10px] uppercase tracking-wider text-[var(--muted)]">
                <th className="py-2 pr-3">Timestamp</th>
                <th className="py-2 pr-3">Machine</th>
                <th className="py-2 pr-3">Metric</th>
                <th className="py-2 pr-3">Value</th>
                <th className="py-2 pr-3">Protocol</th>
                <th className="py-2 pr-3">Severity</th>
              </tr>
            </thead>
            <tbody>
              {events
                .slice()
                .reverse()
                .slice(0, 12)
                .map((ev) => (
                  <tr key={ev.id} className="border-b border-[var(--border)]/60">
                    <td className="py-2 pr-3 font-mono text-[11px] text-[var(--muted)]">
                      {new Date(ev.recorded_at).toLocaleTimeString()}
                    </td>
                    <td className="py-2 pr-3 font-mono text-amber-300">{ev.machine_code}</td>
                    <td className="py-2 pr-3 font-mono text-slate-200">{ev.metric_name}</td>
                    <td className="py-2 pr-3 font-mono font-semibold text-sky-300">
                      {ev.metric_value} {ev.unit}
                    </td>
                    <td className="py-2 pr-3 font-mono text-[11px] text-[var(--muted)]">
                      {ev.source_protocol}
                    </td>
                    <td className="py-2 pr-3">
                      <StatusBadge status={ev.event_severity} />
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </section>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Register Read-Only Industrial Connector"
      >
        <form onSubmit={handleCreateConnector} className="space-y-3 text-xs">
          <label className="block">
            <span className="text-slate-300">Machine *</span>
            <select
              value={form.machine_id}
              onChange={(e) => setForm({ ...form, machine_id: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
            >
              {machines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.machine_code} — {m.name}
                </option>
              ))}
            </select>
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-slate-300">Connector Name *</span>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Line 1 OPC UA Read-Only"
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-slate-300">Protocol</span>
              <select
                value={form.protocol}
                onChange={(e) => setForm({ ...form, protocol: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
              >
                <option value="opc_ua">OPC UA (Read-Only)</option>
                <option value="mqtt">MQTT Broker (Subscribe Only)</option>
                <option value="vision_http">Vision HTTP Telemetry</option>
              </select>
            </label>
          </div>
          <label className="block">
            <span className="text-slate-300">Endpoint URL *</span>
            <input
              required
              value={form.endpoint_url}
              onChange={(e) => setForm({ ...form, endpoint_url: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono text-sm"
            />
          </label>
          <label className="block">
            <span className="text-slate-300">Subscribed Read-Only Nodes (comma separated)</span>
            <input
              value={form.nodes_text}
              onChange={(e) => setForm({ ...form, nodes_text: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono text-xs"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-[var(--border)] px-4 py-2 text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-amber-500 px-4 py-2 font-semibold text-slate-950"
            >
              Save Read-Only Connector
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
