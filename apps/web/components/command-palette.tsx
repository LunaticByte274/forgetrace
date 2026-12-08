"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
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

interface FlatItem {
  key: string;
  href: string;
  group: string;
  primary: string;
  secondary: string;
  tag?: string;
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
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 30);
      setActiveIndex(0);
    } else {
      setQuery("");
      setResults(null);
      setActiveIndex(0);
    }
  }, [open]);

  useEffect(() => {
    if (!open || !query.trim()) {
      setResults(null);
      setActiveIndex(0);
      return;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await apiFetch<SearchResults>(
          `/search?q=${encodeURIComponent(query.trim())}`
        );
        setResults(res);
        setActiveIndex(0);
      } catch {
        setResults(null);
      } finally {
        setSearching(false);
      }
    }, 160);
    return () => clearTimeout(timer);
  }, [open, query]);

  const flatItems = useMemo<FlatItem[]>(() => {
    if (!query.trim()) {
      return [
        { key: "q1", href: "/machines", group: "Workflow", primary: "Open Machine Passports", secondary: "Fleet Registry & Topologies" },
        { key: "q2", href: "/intelligence", group: "Workflow", primary: "Ask Engineering Intelligence", secondary: "Evidence-Grounded Q&A" },
        { key: "q3", href: "/troubleshooting", group: "Workflow", primary: "Run Autonomous Troubleshooting", secondary: "Permanent Machine Memory" },
        { key: "q4", href: "/reports", group: "Workflow", primary: "Compare Revisions & Generate Reports", secondary: "FAT/SAT & Handover Export" },
      ];
    }
    if (!results) return [];
    const items: FlatItem[] = [];
    for (const m of results.machines) {
      items.push({ key: `m-${m.id}`, href: m.href, group: "Machines", tag: m.machine_code, primary: m.name, secondary: m.subtitle });
    }
    for (const io of results.io_mappings) {
      items.push({ key: `io-${io.id}`, href: io.href, group: "PLC I/O Signals", tag: io.plc_address, primary: io.signal_name, secondary: io.device_name });
    }
    for (const a of results.alarms) {
      items.push({ key: `a-${a.id}`, href: a.href, group: "Alarms", tag: a.alarm_code, primary: a.title, secondary: a.severity });
    }
    for (const inc of results.incidents) {
      items.push({ key: `i-${inc.id}`, href: inc.href, group: "Incidents", tag: inc.incident_code, primary: inc.title, secondary: inc.status });
    }
    for (const d of results.documents) {
      items.push({ key: `d-${d.id}`, href: d.href, group: "Documents", primary: d.title, secondary: d.doc_type });
    }
    return items;
  }, [query, results]);

  if (!open) return null;

  function go(href: string) {
    onClose();
    router.push(href);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      onClose();
    } else if (e.key === "ArrowDown" && flatItems.length > 0) {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % flatItems.length);
    } else if (e.key === "ArrowUp" && flatItems.length > 0) {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + flatItems.length) % flatItems.length);
    } else if (e.key === "Enter" && flatItems[activeIndex]) {
      e.preventDefault();
      go(flatItems[activeIndex].href);
    }
  }

  function groupIcon(group: string) {
    if (group === "Machines") return <Cpu className="h-3.5 w-3.5 text-amber-400" />;
    if (group === "PLC I/O Signals") return <Radio className="h-3.5 w-3.5 text-sky-400" />;
    if (group === "Alarms") return <AlertTriangle className="h-3.5 w-3.5 text-red-400" />;
    if (group === "Incidents") return <Stethoscope className="h-3.5 w-3.5 text-emerald-400" />;
    if (group === "Documents") return <FileText className="h-3.5 w-3.5 text-slate-400" />;
    if (group === "Workflow") return <Bot className="h-3.5 w-3.5 text-amber-400" />;
    return <ClipboardList className="h-3.5 w-3.5 text-sky-400" />;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-20">
      <div className="fixed inset-0 bg-black/75 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-2xl overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] shadow-2xl">
        <div className="flex items-center gap-3 border-b border-[var(--border)] px-4 py-3.5">
          <Search className="h-4 w-4 text-sky-400" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search machines, PLC tags (X010, D100), alarms (ALM-101), incidents..."
            className="flex-1 bg-transparent text-sm text-slate-100 outline-none placeholder:text-slate-500"
          />
          {searching && <span className="font-mono text-[10px] text-sky-300">SEARCHING...</span>}
          <button onClick={onClose} className="rounded p-1 text-slate-400 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[26rem] overflow-y-auto p-3">
          {flatItems.length > 0 ? (
            <div className="space-y-1">
              {flatItems.map((item, idx) => {
                const selected = idx === activeIndex;
                return (
                  <button
                    key={item.key}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => go(item.href)}
                    className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-xs transition ${
                      selected
                        ? "border border-sky-500/40 bg-sky-500/10"
                        : "border border-transparent hover:bg-white/5"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      {groupIcon(item.group)}
                      {item.tag && (
                        <span className="shrink-0 rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-300">
                          {item.tag}
                        </span>
                      )}
                      <span className="truncate font-medium text-slate-100">{item.primary}</span>
                    </span>
                    <span className="shrink-0 text-[11px] text-[var(--muted)]">
                      {item.secondary}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : query.trim() && !searching ? (
            <div className="py-8 text-center text-xs text-[var(--muted)]">
              No matching machine records found for &ldquo;{query}&rdquo;.
            </div>
          ) : null}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--border)] bg-[var(--bg)] px-4 py-2 font-mono text-[10px] text-[var(--muted)]">
          <span>↑↓ Navigate • ↵ Open • Esc Close</span>
          <span>Org-Scoped Search</span>
        </div>
      </div>
    </div>
  );
}
