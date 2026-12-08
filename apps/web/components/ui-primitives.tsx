import React from "react";
import { X } from "lucide-react";

export function MetricCard({
  label,
  value,
  helper,
  tone = "cyan",
  icon,
}: {
  label: string;
  value: string | number;
  helper: string;
  tone?: "cyan" | "amber" | "emerald" | "red";
  icon?: React.ReactNode;
}) {
  const toneStyles = {
    cyan: "border-sky-500/25 bg-sky-500/10 text-sky-300",
    amber: "border-amber-500/25 bg-amber-500/10 text-amber-300",
    emerald: "border-emerald-500/25 bg-emerald-500/10 text-emerald-300",
    red: "border-red-500/25 bg-red-500/10 text-red-300",
  };

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 transition hover:border-[var(--border-strong)]">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-wider text-[var(--muted)]">
          {label}
        </span>
        {icon && <span className="text-slate-400">{icon}</span>}
      </div>
      <div className="mt-3 font-mono text-3xl font-semibold tracking-tight text-slate-100">
        {value}
      </div>
      <div
        className={`mt-3 inline-flex items-center rounded-md border px-2.5 py-0.5 text-[11px] font-medium ${toneStyles[tone]}`}
      >
        {helper}
      </div>
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const norm = status.toLowerCase();
  let cls = "border-slate-600/40 bg-slate-800/60 text-slate-300";
  if (["completed", "resolved", "commissioned", "verified", "high"].includes(norm)) {
    cls = "border-emerald-500/30 bg-emerald-500/10 text-emerald-300";
  } else if (["completed_with_warnings", "investigating", "medium", "processing"].includes(norm)) {
    cls = "border-amber-500/30 bg-amber-500/10 text-amber-300";
  } else if (["critical", "failed", "open", "unsupported"].includes(norm)) {
    cls = "border-red-500/30 bg-red-500/10 text-red-300";
  }
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[11px] uppercase tracking-wide ${cls}`}
    >
      {status.replaceAll("_", " ")}
    </span>
  );
}

export function SyntheticBadge() {
  return (
    <span className="inline-flex items-center rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-amber-300">
      SYNTHETIC DEMO
    </span>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/75 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-6 shadow-2xl">
        <div className="mb-5 flex items-center justify-between border-b border-[var(--border)] pb-3">
          <h3 className="text-base font-semibold text-slate-100">{title}</h3>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/5 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
