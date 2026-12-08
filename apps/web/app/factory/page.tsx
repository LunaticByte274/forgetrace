"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Factory, Gauge, Plus, Sliders, Zap } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { MetricCard, Modal, StatusBadge } from "@/components/ui-primitives";
import { useWorkspace } from "@/components/workspace-provider";
import { apiFetch } from "@/lib/api";
import type { Machine } from "@/lib/types";

interface FactoryIntelligence {
  fleet_kpis: {
    fleet_oee_pct: number;
    total_planned_min: number;
    total_downtime_min: number;
    total_units_produced: number;
    total_defect_units: number;
    total_energy_kwh: number;
    kwh_per_unit: number;
  };
  machine_summaries: {
    machine_id: string;
    machine_code: string;
    name: string;
    run_count: number;
    avg_oee_pct: number;
    avg_availability_pct: number;
    downtime_min: number;
    units_produced: number;
    energy_kwh: number;
    kwh_per_unit: number;
    predictive_risk_score: number;
    predictive_risk_level: string;
    telemetry_sample_count: number;
    is_synthetic_demo: boolean;
  }[];
  downtime_reasons: { reason: string; minutes: number }[];
  statistical_limitation_note: string;
}

interface WhatIfResult {
  machine_code: string;
  baseline: {
    runs_sampled: number;
    downtime_min: number;
    units_produced: number;
    energy_kwh: number;
    oee_pct: number;
  };
  projected: {
    downtime_min: number;
    units_produced: number;
    additional_units: number;
    energy_kwh: number;
    energy_saved_kwh: number;
    estimated_oee_pct: number;
  };
  assumptions: string[];
}

export default function FactoryIntelligencePage() {
  const { activeOrg, notify } = useWorkspace();
  const [intel, setIntel] = useState<FactoryIntelligence | null>(null);
  const [machines, setMachines] = useState<Machine[]>([]);
  const [simMachineId, setSimMachineId] = useState("");
  const [cycleRed, setCycleRed] = useState(10);
  const [downRed, setDownRed] = useState(25);
  const [energyRed, setEnergyRed] = useState(12);
  const [simResult, setSimResult] = useState<WhatIfResult | null>(null);
  const [runModal, setRunModal] = useState(false);
  const [runForm, setRunForm] = useState({
    machine_id: "",
    shift_code: "",
    planned_runtime_min: 480,
    downtime_min: 20,
    downtime_reason: "Sensor calibration",
    actual_units: 1000,
    defect_units: 5,
    ideal_cycle_sec: 2.5,
    energy_kwh: 85,
  });

  const loadData = useCallback(async () => {
    if (!activeOrg) return;
    try {
      const [fi, mList] = await Promise.all([
        apiFetch<FactoryIntelligence>("/factory/intelligence"),
        apiFetch<Machine[]>("/machines"),
      ]);
      setIntel(fi);
      setMachines(mList);
      if (mList.length > 0 && !simMachineId) {
        setSimMachineId(mList[0].id);
        setRunForm((prev) => ({ ...prev, machine_id: mList[0].id }));
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to load factory intelligence", "error");
    }
  }, [activeOrg, notify, simMachineId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function runWhatIf() {
    if (!simMachineId) return;
    try {
      const res = await apiFetch<WhatIfResult>("/factory/what-if", {
        method: "POST",
        body: JSON.stringify({
          machine_id: simMachineId,
          cycle_time_reduction_pct: cycleRed,
          downtime_reduction_pct: downRed,
          energy_reduction_pct: energyRed,
        }),
      });
      setSimResult(res);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Simulation failed", "error");
    }
  }

  async function handleLogRun(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch("/factory/runs", {
        method: "POST",
        body: JSON.stringify(runForm),
      });
      setRunModal(false);
      notify("Production shift run logged", "success");
      await loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to log shift run", "error");
    }
  }

  return (
    <AppShell
      title="Factory Optimization & Predictive Intelligence"
      subtitle="Phase 5: OEE analytics, downtime bottlenecks, energy intensity, statistical risk scoring, and Digital-Twin What-If simulator."
      actions={
        <button
          onClick={() => setRunModal(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400"
        >
          <Plus className="h-3.5 w-3.5" /> Log Shift Run
        </button>
      }
    >
      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Fleet OEE"
          value={`${intel?.fleet_kpis.fleet_oee_pct ?? 0}%`}
          helper="Availability × Performance × Quality"
          tone="emerald"
          icon={<Gauge className="h-4 w-4" />}
        />
        <MetricCard
          label="Total Downtime"
          value={`${intel?.fleet_kpis.total_downtime_min ?? 0} min`}
          helper={`Across ${intel?.fleet_kpis.total_planned_min ?? 0} planned min`}
          tone="amber"
          icon={<AlertTriangle className="h-4 w-4" />}
        />
        <MetricCard
          label="Units Produced"
          value={intel?.fleet_kpis.total_units_produced ?? 0}
          helper={`${intel?.fleet_kpis.total_defect_units ?? 0} recorded defects`}
          tone="cyan"
          icon={<Factory className="h-4 w-4" />}
        />
        <MetricCard
          label="Energy Intensity"
          value={`${intel?.fleet_kpis.kwh_per_unit ?? 0}`}
          helper={`kWh/unit (${intel?.fleet_kpis.total_energy_kwh ?? 0} kWh total)`}
          tone="cyan"
          icon={<Zap className="h-4 w-4" />}
        />
      </div>

      {/* Limitation Disclaimer */}
      {intel && (
        <div className="mt-5 rounded-xl border border-amber-500/25 bg-amber-500/[0.07] px-4 py-3 text-xs text-amber-100/90">
          {intel.statistical_limitation_note}
        </div>
      )}

      {/* Machine Performance + Predictive Risk */}
      <section className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="mb-4 text-sm font-semibold text-slate-100">
          Line Bottlenecks, Energy & Predictive Risk Matrix
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border)] text-[10px] uppercase tracking-wider text-[var(--muted)]">
                <th className="py-2 pr-3">Machine</th>
                <th className="py-2 pr-3">Runs</th>
                <th className="py-2 pr-3">OEE</th>
                <th className="py-2 pr-3">Availability</th>
                <th className="py-2 pr-3">Downtime</th>
                <th className="py-2 pr-3">Energy (kWh)</th>
                <th className="py-2 pr-3">Statistical Risk</th>
              </tr>
            </thead>
            <tbody>
              {intel?.machine_summaries.map((m) => (
                <tr key={m.machine_id} className="border-b border-[var(--border)]/60">
                  <td className="py-3 pr-3">
                    <span className="font-mono font-semibold text-amber-300">
                      {m.machine_code}
                    </span>{" "}
                    <span className="text-slate-200">{m.name}</span>
                  </td>
                  <td className="py-3 pr-3 font-mono">{m.run_count}</td>
                  <td className="py-3 pr-3 font-mono font-semibold text-emerald-300">
                    {m.avg_oee_pct}%
                  </td>
                  <td className="py-3 pr-3 font-mono text-sky-300">{m.avg_availability_pct}%</td>
                  <td className="py-3 pr-3 font-mono text-amber-300">{m.downtime_min} min</td>
                  <td className="py-3 pr-3 font-mono">{m.energy_kwh}</td>
                  <td className="py-3 pr-3">
                    <StatusBadge
                      status={`${m.predictive_risk_level} (${m.predictive_risk_score})`}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {/* Downtime Pareto */}
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 className="mb-4 text-sm font-semibold text-slate-100">
            Downtime Drivers (Pareto)
          </h2>
          <div className="space-y-3 text-xs">
            {intel?.downtime_reasons.map((d) => {
              const maxMin = Math.max(...(intel?.downtime_reasons.map((x) => x.minutes) || [1]), 1);
              const pct = Math.round((d.minutes / maxMin) * 100);
              return (
                <div key={d.reason}>
                  <div className="flex justify-between">
                    <span className="text-slate-200">{d.reason}</span>
                    <span className="font-mono text-amber-300">{d.minutes} min</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-[var(--bg)]">
                    <div className="h-full bg-amber-500" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Digital-Twin What-If Simulator */}
        <section className="rounded-xl border border-sky-500/30 bg-[var(--surface)] p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Sliders className="h-4 w-4 text-sky-400" />
            Digital-Twin What-If Simulator
          </div>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Simulate throughput, OEE, and energy gains strictly against recorded shift baselines.
          </p>

          <div className="mt-4 space-y-3 text-xs">
            <select
              value={simMachineId}
              onChange={(e) => setSimMachineId(e.target.value)}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
            >
              {machines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.machine_code} — {m.name}
                </option>
              ))}
            </select>

            <div>
              <div className="flex justify-between">
                <span>Cycle Time Reduction</span>
                <span className="font-mono text-sky-300">{cycleRed}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={35}
                value={cycleRed}
                onChange={(e) => setCycleRed(Number(e.target.value))}
                className="w-full accent-sky-400"
              />
            </div>

            <div>
              <div className="flex justify-between">
                <span>Unplanned Downtime Reduction</span>
                <span className="font-mono text-emerald-300">{downRed}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={80}
                value={downRed}
                onChange={(e) => setDownRed(Number(e.target.value))}
                className="w-full accent-emerald-400"
              />
            </div>

            <div>
              <div className="flex justify-between">
                <span>VFD / Idle Energy Reduction</span>
                <span className="font-mono text-amber-300">{energyRed}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={40}
                value={energyRed}
                onChange={(e) => setEnergyRed(Number(e.target.value))}
                className="w-full accent-amber-400"
              />
            </div>

            <button
              onClick={runWhatIf}
              className="w-full rounded-xl bg-sky-500 py-2.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
            >
              Run What-If Projection
            </button>
          </div>

          {simResult && (
            <div className="mt-4 space-y-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4 text-xs">
              <div className="flex justify-between font-mono">
                <span className="text-[var(--muted)]">Projected OEE:</span>
                <span className="text-emerald-300">
                  {simResult.baseline.oee_pct}% → {simResult.projected.estimated_oee_pct}%
                </span>
              </div>
              <div className="flex justify-between font-mono">
                <span className="text-[var(--muted)]">Throughput Gain:</span>
                <span className="text-sky-300">+{simResult.projected.additional_units} units</span>
              </div>
              <div className="flex justify-between font-mono">
                <span className="text-[var(--muted)]">Energy Saved:</span>
                <span className="text-amber-300">{simResult.projected.energy_saved_kwh} kWh</span>
              </div>
              <ul className="mt-2 space-y-1 border-t border-[var(--border)] pt-2 text-[11px] text-[var(--muted)]">
                {simResult.assumptions.map((a, i) => (
                  <li key={i}>• {a}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>

      <Modal open={runModal} onClose={() => setRunModal(false)} title="Log Production Shift Run">
        <form onSubmit={handleLogRun} className="space-y-3 text-xs">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-slate-300">Machine</span>
              <select
                value={runForm.machine_id}
                onChange={(e) => setRunForm({ ...runForm, machine_id: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
              >
                {machines.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.machine_code}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-slate-300">Shift Code *</span>
              <input
                required
                value={runForm.shift_code}
                onChange={(e) => setRunForm({ ...runForm, shift_code: e.target.value })}
                placeholder="SHIFT-C-01"
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono"
              />
            </label>
            <label className="block">
              <span className="text-slate-300">Planned Runtime (min)</span>
              <input
                type="number"
                value={runForm.planned_runtime_min}
                onChange={(e) =>
                  setRunForm({ ...runForm, planned_runtime_min: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
              />
            </label>
            <label className="block">
              <span className="text-slate-300">Downtime (min)</span>
              <input
                type="number"
                value={runForm.downtime_min}
                onChange={(e) => setRunForm({ ...runForm, downtime_min: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
              />
            </label>
            <label className="block">
              <span className="text-slate-300">Actual Units</span>
              <input
                type="number"
                value={runForm.actual_units}
                onChange={(e) => setRunForm({ ...runForm, actual_units: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
              />
            </label>
            <label className="block">
              <span className="text-slate-300">Energy (kWh)</span>
              <input
                type="number"
                value={runForm.energy_kwh}
                onChange={(e) => setRunForm({ ...runForm, energy_kwh: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
              />
            </label>
          </div>
          <label className="block">
            <span className="text-slate-300">Downtime Reason</span>
            <input
              value={runForm.downtime_reason}
              onChange={(e) => setRunForm({ ...runForm, downtime_reason: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setRunModal(false)}
              className="rounded-lg border border-[var(--border)] px-4 py-2 text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-amber-500 px-4 py-2 font-semibold text-slate-950"
            >
              Save Shift Run
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
