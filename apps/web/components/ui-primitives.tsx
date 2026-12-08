import React from "react";
import { X } from "lucide-react";

export function ForgeTraceLogo({ size = 34 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0"
    >
      <rect
        x="1"
        y="1"
        width="34"
        height="34"
        rx="9"
        fill="#0E1624"
        stroke="url(#ft-border)"
        strokeWidth="1.5"
      />
      <path
        d="M10 12.5H26M10 18H21.5M10 23.5H16"
        stroke="#38BDF8"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="24.5" cy="23.5" r="3" fill="#F59E0B" />
      <circle cx="24.5" cy="23.5" r="5.5" stroke="#F59E0B" strokeOpacity="0.3" />
      <defs>
        <linearGradient id="ft-border" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop stopColor="#38BDF8" stopOpacity="0.6" />
          <stop offset="1" stopColor="#F59E0B" stopOpacity="0.6" />
        </linearGradient>
      </defs>
    </svg>
  );
}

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
    <div className="group relative overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-lg shadow-black/20 transition hover:border-[var(--border-strong)]">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
          {label}
        </span>
        {icon && (
          <span className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-1.5 text-slate-400 transition group-hover:text-sky-300">
            {icon}
          </span>
        )}
      </div>
      <div className="mt-3 font-mono text-3xl font-semibold tracking-tight text-slate-100 tabular-nums">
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
  if (["completed", "resolved", "commissioned", "verified", "high", "passed"].includes(norm)) {
    cls = "border-emerald-500/30 bg-emerald-500/10 text-emerald-300";
  } else if (
    ["completed_with_warnings", "investigating", "medium", "processing", "in_commissioning"].includes(
      norm
    )
  ) {
    cls = "border-amber-500/30 bg-amber-500/10 text-amber-300";
  } else if (["critical", "failed", "open", "unsupported"].includes(norm)) {
    cls = "border-red-500/30 bg-red-500/10 text-red-300";
  }
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wide ${cls}`}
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

export function SkeletonBlock({ className = "h-24 w-full" }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 ${className}`}
    />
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
