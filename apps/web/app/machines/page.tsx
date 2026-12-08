"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Cpu, Plus, Search } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Modal, StatusBadge, SyntheticBadge } from "@/components/ui-primitives";
import { useWorkspace } from "@/components/workspace-provider";
import { apiFetch } from "@/lib/api";
import type { Machine } from "@/lib/types";

export default function MachinesPage() {
  const { activeOrg, notify } = useWorkspace();
  const [machines, setMachines] = useState<Machine[]>([]);
  const [query, setQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    machine_code: "",
    name: "",
    manufacturer: "",
    model: "",
    site: "",
    customer: "",
    plc_manufacturer: "",
    plc_model: "",
    hmi_model: "",
    vision_system: "",
    robot_model: "",
    network_protocols: "",
    description: "",
  });

  const loadMachines = useCallback(async () => {
    if (!activeOrg) return;
    try {
      const list = await apiFetch<Machine[]>("/machines");
      setMachines(list);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to load machines", "error");
    }
  }, [activeOrg, notify]);

  useEffect(() => {
    loadMachines();
  }, [loadMachines]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const tempId = `optimistic-${Date.now()}`;
    const optimisticMachine: Machine = {
      id: tempId,
      organization_id: activeOrg?.id || "",
      machine_code: form.machine_code,
      name: form.name,
      manufacturer: form.manufacturer || null,
      model: form.model || null,
      site: form.site || null,
      customer: form.customer || null,
      commissioning_status: "commissioned",
      plc_manufacturer: form.plc_manufacturer || null,
      plc_model: form.plc_model || null,
      hmi_model: form.hmi_model || null,
      vision_system: form.vision_system || null,
      robot_model: form.robot_model || null,
      network_protocols: form.network_protocols || null,
      description: form.description || null,
      is_synthetic_demo: false,
      component_count: 0,
      document_count: 0,
      open_incident_count: 0,
      updated_at: new Date().toISOString(),
    };

    // Optimistic update
    setMachines((prev) => [optimisticMachine, ...prev]);
    setModalOpen(false);
    const payload = { ...form };
    setForm({
      machine_code: "",
      name: "",
      manufacturer: "",
      model: "",
      site: "",
      customer: "",
      plc_manufacturer: "",
      plc_model: "",
      hmi_model: "",
      vision_system: "",
      robot_model: "",
      network_protocols: "",
      description: "",
    });

    try {
      const created = await apiFetch<Machine>("/machines", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setMachines((prev) => prev.map((m) => (m.id === tempId ? created : m)));
      notify(`Registered machine ${created.machine_code}`, "success");
    } catch (err) {
      // Rollback on failure
      setMachines((prev) => prev.filter((m) => m.id !== tempId));
      notify(err instanceof Error ? err.message : "Failed to create machine", "error");
    }
  }

  const filtered = machines.filter((m) =>
    `${m.machine_code} ${m.name} ${m.plc_model || ""} ${m.vision_system || ""} ${m.site || ""}`
      .toLowerCase()
      .includes(query.toLowerCase())
  );

  return (
    <AppShell
      title="Machine Registry"
      subtitle="Permanent digital identities for industrial machines, automated lines, and robotic cells."
      actions={
        <button
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-amber-400"
        >
          <Plus className="h-4 w-4" />
          Register Machine
        </button>
      }
    >
      <div className="mb-6 flex items-center gap-3">
        <div className="relative max-w-md flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by code, PLC, vision system, or site..."
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] py-2 pl-9 pr-4 text-sm text-slate-100 outline-none focus:border-sky-400"
          />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {filtered.map((machine) => (
          <article
            key={machine.id}
            className="flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 transition hover:border-[var(--border-strong)]"
          >
            <div>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-amber-500/15 px-2 py-0.5 font-mono text-xs font-semibold text-amber-300 border border-amber-500/30">
                      {machine.machine_code}
                    </span>
                    {machine.is_synthetic_demo && <SyntheticBadge />}
                  </div>
                  <h2 className="mt-2.5 text-lg font-semibold text-slate-100">{machine.name}</h2>
                </div>
                <StatusBadge status={machine.commissioning_status} />
              </div>

              {machine.description && (
                <p className="mt-2.5 line-clamp-2 text-xs leading-5 text-[var(--muted)]">
                  {machine.description}
                </p>
              )}

              <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-3">
                  <div className="text-[10px] uppercase tracking-wider text-[var(--muted)]">PLC</div>
                  <div className="mt-1 truncate text-xs font-medium text-slate-200">
                    {machine.plc_manufacturer || "—"} {machine.plc_model || ""}
                  </div>
                </div>
                <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-3">
                  <div className="text-[10px] uppercase tracking-wider text-[var(--muted)]">
                    Vision / Robotics
                  </div>
                  <div className="mt-1 truncate text-xs font-medium text-slate-200">
                    {machine.vision_system || machine.robot_model || "Not recorded"}
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between border-t border-[var(--border)] pt-4">
              <div className="flex items-center gap-4 font-mono text-[11px] text-[var(--muted)]">
                <span>{machine.component_count} components</span>
                <span>{machine.document_count} docs</span>
                <span className={machine.open_incident_count > 0 ? "text-amber-300" : ""}>
                  {machine.open_incident_count} open incidents
                </span>
              </div>
              <Link
                href={`/machines/${machine.id}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-1.5 text-xs font-medium text-sky-300 transition hover:bg-sky-500/20"
              >
                <Cpu className="h-3.5 w-3.5" />
                Open Passport <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </article>
        ))}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Register Industrial Machine">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs text-slate-300">Machine Code *</span>
              <input
                required
                value={form.machine_code}
                onChange={(e) => setForm({ ...form, machine_code: e.target.value })}
                placeholder="LINE-02"
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-sky-400"
              />
            </label>
            <label className="block">
              <span className="text-xs text-slate-300">Machine Name *</span>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Case Erector & Vision Cell"
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-sky-400"
              />
            </label>
            <label className="block">
              <span className="text-xs text-slate-300">PLC Manufacturer</span>
              <input
                value={form.plc_manufacturer}
                onChange={(e) => setForm({ ...form, plc_manufacturer: e.target.value })}
                placeholder="Siemens / Mitsubishi"
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-sky-400"
              />
            </label>
            <label className="block">
              <span className="text-xs text-slate-300">PLC Model</span>
              <input
                value={form.plc_model}
                onChange={(e) => setForm({ ...form, plc_model: e.target.value })}
                placeholder="S7-1500 / iQ-R R04CPU"
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-sky-400"
              />
            </label>
            <label className="block">
              <span className="text-xs text-slate-300">HMI Model</span>
              <input
                value={form.hmi_model}
                onChange={(e) => setForm({ ...form, hmi_model: e.target.value })}
                placeholder="GOT2000 / TP1200"
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-sky-400"
              />
            </label>
            <label className="block">
              <span className="text-xs text-slate-300">Vision System</span>
              <input
                value={form.vision_system}
                onChange={(e) => setForm({ ...form, vision_system: e.target.value })}
                placeholder="Keyence IV3 / Cognex In-Sight"
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-sky-400"
              />
            </label>
            <label className="block">
              <span className="text-xs text-slate-300">Robot Model</span>
              <input
                value={form.robot_model}
                onChange={(e) => setForm({ ...form, robot_model: e.target.value })}
                placeholder="Epson LS6-B602S"
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-sky-400"
              />
            </label>
            <label className="block">
              <span className="text-xs text-slate-300">Site / Factory</span>
              <input
                value={form.site}
                onChange={(e) => setForm({ ...form, site: e.target.value })}
                placeholder="Plant 2 — Assembly"
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-sky-400"
              />
            </label>
          </div>
          <label className="block">
            <span className="text-xs text-slate-300">Description</span>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-sky-400"
            />
          </label>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-[var(--border)] px-4 py-2 text-xs text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
            >
              Create Machine Passport
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
