"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bot,
  ClipboardList,
  Cpu,
  FileText,
  Radio,
  Search,
  Stethoscope,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

interface SearchResults {
  machines: { id: string; machine_code: string; name: string; subtitle: string; href: string }[];
  components: { id: string; component_code: string; name: string; category: string; href: string }[];
  io_mappings: { id: string; plc_address: string; signal_name: string; device_name: string; href: string }[];
  alarms: { id: string; alarm_code: string; title: string; severity: string; href: string }[];
  incidents: { id: string; incident_code: string; title: string; status: string; href: string }[];
  documents: { id: string; title: string; doc_type: string; href: string }[];
}

export function CommandPalette({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResults | null>(null);
  const [searching, setSearching] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 30);
    } else {
      setQuery("");
      setResults(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open || !query.trim()) {
      setResults(null);
      return;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await apiFetch<SearchResults>(
          `/search?q=${encodeURIComponent(query.trim())}`
        );
        setResults(res);
      } catch {
        setResults(null);
      } finally {
        setSearching(false);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [open, query]);

  if (!open) return null;

  function go(href: string) {
    onClose();
    router.push(href);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4">
      <div className="fixed inset-0 bg-black/75 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-2xl overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] shadow-2xl">
        <div className="flex items-center gap-3 border-b border-[var(--border)] px-4 py-3.5">
          <Search className="h-4 w-4 text-sky-400" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
            }}
            placeholder="Search machines, PLC tags (X010, D100), alarms (ALM-101), incidents, docs..."
            className="flex-1 bg-transparent text-sm text-slate-100 outline-none placeholder:text-slate-500"
          />
          {searching && <span className="font-mono text-[10px] text-sky-300">SEARCHING...</span>}
          <button onClick={onClose} className="rounded p-1 text-slate-400 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[26rem] overflow-y-auto p-3">
          {!query.trim() && (
            <div className="space-y-1.5">
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                Quick Engineering Workflows
              </div>
              {[
                { label: "Open Machine Passports", href: "/machines", icon: Cpu },
                { label: "Ask Engineering Intelligence", href: "/intelligence", icon: Bot },
                { label: "Run Autonomous Troubleshooting", href: "/troubleshooting", icon: Stethoscope },
                { label: "Compare Revisions & Generate Reports", href: "/reports", icon: ClipboardList },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.href}
                    onClick={() => go(item.href)}
                    className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs text-slate-200 hover:bg-white/5"
                  >
                    <Icon className="h-4 w-4 text-amber-400" />
                    {item.label}
                  </button>
                );
              })}
            </div>
          )}

          {results && (
            <div className="space-y-4">
              {results.machines.length > 0 && (
                <div>
                  <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                    Machines
                  </div>
                  {results.machines.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => go(m.href)}
                      className="mt-1 flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs hover:bg-white/5"
                    >
                      <span className="flex items-center gap-2">
                        <Cpu className="h-3.5 w-3.5 text-amber-400" />
                        <span className="font-mono font-semibold text-amber-300">{m.machine_code}</span>
                        <span className="text-slate-100">{m.name}</span>
                      </span>
                      <span className="text-[11px] text-[var(--muted)]">{m.subtitle}</span>
                    </button>
                  ))}
                </div>
              )}

              {results.io_mappings.length > 0 && (
                <div>
                  <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                    PLC I/O Signals
                  </div>
                  {results.io_mappings.map((io) => (
                    <button
                      key={io.id}
                      onClick={() => go(io.href)}
                      className="mt-1 flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs hover:bg-white/5"
                    >
                      <span className="flex items-center gap-2">
                        <Radio className="h-3.5 w-3.5 text-sky-400" />
                        <span className="font-mono font-semibold text-sky-300">{io.plc_address}</span>
                        <span className="font-mono text-slate-200">{io.signal_name}</span>
                      </span>
                      <span className="text-[11px] text-[var(--muted)]">{io.device_name}</span>
                    </button>
                  ))}
                </div>
              )}

              {results.alarms.length > 0 && (
                <div>
                  <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                    Alarms
                  </div>
                  {results.alarms.map((a) => (
                    <button
                      key={a.id}
                      onClick={() => go(a.href)}
                      className="mt-1 flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs hover:bg-white/5"
                    >
                      <span className="flex items-center gap-2">
                        <AlertTriangle className="h-3.5 w-3.5 text-red-400" />
                        <span className="font-mono text-red-300">{a.alarm_code}</span>
                        <span className="text-slate-100">{a.title}</span>
                      </span>
                      <span className="font-mono text-[10px] uppercase text-[var(--muted)]">
                        {a.severity}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {results.incidents.length > 0 && (
                <div>
                  <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                    Incidents & Permanent Memory
                  </div>
                  {results.incidents.map((inc) => (
                    <button
                      key={inc.id}
                      onClick={() => go(inc.href)}
                      className="mt-1 flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs hover:bg-white/5"
                    >
                      <span className="flex items-center gap-2 truncate">
                        <Stethoscope className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        <span className="font-mono text-sky-300">{inc.incident_code}</span>
                        <span className="truncate text-slate-100">{inc.title}</span>
                      </span>
                      <span className="font-mono text-[10px] uppercase text-[var(--muted)]">
                        {inc.status}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {results.documents.length > 0 && (
                <div>
                  <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                    Documents
                  </div>
                  {results.documents.map((d) => (
                    <button
                      key={d.id}
                      onClick={() => go(d.href)}
                      className="mt-1 flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs hover:bg-white/5"
                    >
                      <span className="flex items-center gap-2 truncate">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span className="truncate text-slate-100">{d.title}</span>
                      </span>
                      <span className="font-mono text-[10px] text-[var(--muted)]">{d.doc_type}</span>
                    </button>
                  ))}
                </div>
              )}

              {results.machines.length === 0 &&
                results.io_mappings.length === 0 &&
                results.alarms.length === 0 &&
                results.incidents.length === 0 &&
                results.documents.length === 0 && (
                  <div className="py-8 text-center text-xs text-[var(--muted)]">
                    No matching machine records found for &ldquo;{query}&rdquo;.
                  </div>
                )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
