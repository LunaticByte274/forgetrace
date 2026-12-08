"use client";

import React, { useCallback, useEffect, useState } from "react";
import { FolderKanban, Plus, Trash2 } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Modal, StatusBadge } from "@/components/ui-primitives";
import { useWorkspace } from "@/components/workspace-provider";
import { apiFetch } from "@/lib/api";

interface Project {
  id: string;
  code: string;
  name: string;
  customer_name?: string | null;
  status: string;
  description?: string | null;
  machine_count: number;
}

export default function ProjectsPage() {
  const { activeOrg, notify } = useWorkspace();
  const [projects, setProjects] = useState<Project[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    code: "",
    name: "",
    customer_name: "",
    status: "active",
    description: "",
  });

  const loadProjects = useCallback(async () => {
    if (!activeOrg) return;
    try {
      const list = await apiFetch<Project[]>("/projects");
      setProjects(list);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to load projects", "error");
    }
  }, [activeOrg, notify]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const tempId = `opt-${Date.now()}`;
    const optimistic: Project = {
      id: tempId,
      code: form.code,
      name: form.name,
      customer_name: form.customer_name || null,
      status: form.status,
      description: form.description || null,
      machine_count: 0,
    };
    setProjects((prev) => [optimistic, ...prev]);
    setOpen(false);
    const payload = { ...form };
    setForm({ code: "", name: "", customer_name: "", status: "active", description: "" });
    try {
      const created = await apiFetch<Project>("/projects", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setProjects((prev) => prev.map((p) => (p.id === tempId ? created : p)));
      notify(`Created project ${created.code}`, "success");
    } catch (err) {
      setProjects((prev) => prev.filter((p) => p.id !== tempId));
      notify(err instanceof Error ? err.message : "Failed to create project", "error");
    }
  }

  async function handleDelete(projId: string) {
    const prev = projects;
    setProjects((list) => list.filter((p) => p.id !== projId));
    try {
      await apiFetch(`/projects/${projId}`, { method: "DELETE" });
      notify("Project deleted", "info");
    } catch (err) {
      setProjects(prev);
      notify(err instanceof Error ? err.message : "Failed to delete project", "error");
    }
  }

  return (
    <AppShell
      title="Engineering Projects"
      subtitle="Customer automation integration projects and commissioning scopes."
      actions={
        <button
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
        >
          <Plus className="h-4 w-4" /> New Project
        </button>
      }
    >
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {projects.map((p) => (
          <div
            key={p.id}
            className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5"
          >
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-semibold text-amber-300">{p.code}</span>
              <StatusBadge status={p.status} />
            </div>
            <h2 className="mt-2.5 text-base font-semibold text-slate-100">{p.name}</h2>
            <div className="mt-1 text-xs text-sky-300">{p.customer_name || "Internal Project"}</div>
            {p.description && (
              <p className="mt-2 text-xs leading-5 text-[var(--muted)]">{p.description}</p>
            )}
            <div className="mt-4 flex items-center justify-between border-t border-[var(--border)] pt-3 font-mono text-[11px] text-[var(--muted)]">
              <span className="flex items-center gap-2">
                <FolderKanban className="h-3.5 w-3.5" />
                {p.machine_count} machine(s) linked
              </span>
              <button
                onClick={() => handleDelete(p.id)}
                title="Delete project"
                className="rounded p-1 text-slate-500 transition hover:text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Create Engineering Project">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs text-slate-300">Project Code *</span>
              <input
                required
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                placeholder="PRJ-2026-09"
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs text-slate-300">Customer Name</span>
              <input
                value={form.customer_name}
                onChange={(e) => setForm({ ...form, customer_name: e.target.value })}
                placeholder="Precision Packaging Ltd"
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
              />
            </label>
          </div>
          <label className="block">
            <span className="text-xs text-slate-300">Project Title *</span>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Robotic Case Palletizer Cell"
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-xs text-slate-300">Description</span>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
            />
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg border border-[var(--border)] px-4 py-2 text-xs text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950"
            >
              Create Project
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
