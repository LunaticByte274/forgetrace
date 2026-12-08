"use client";

import React from "react";
import { AlertCircle, BookOpen, CheckCircle2, FileSearch, ShieldAlert } from "lucide-react";
import type { AskResponse } from "@/lib/types";
import { StatusBadge, SyntheticBadge } from "@/components/ui-primitives";

export function GroundedAnswerCard({ answer }: { answer: AskResponse }) {
  return (
    <div className="space-y-4 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-2)] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
        <div className="flex items-center gap-2">
          {answer.injection_blocked ? (
            <ShieldAlert className="h-4 w-4 text-red-400" />
          ) : answer.refused_due_to_missing_evidence ? (
            <AlertCircle className="h-4 w-4 text-amber-400" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          )}
          <span className="text-xs font-semibold text-slate-100">
            Evidence-Grounded Engineering Response
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-mono text-[10px] text-sky-300">
            {answer.runtime_mode}
          </span>
          <StatusBadge status={`Confidence: ${answer.confidence}`} />
        </div>
      </div>

      {/* Understanding */}
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
          Understanding
        </div>
        <p className="mt-1 text-xs leading-5 text-slate-200">{answer.understanding}</p>
      </div>

      {/* Machine Info */}
      {answer.relevant_machine_information.length > 0 && (
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
            Relevant Machine Information
          </div>
          <ul className="mt-1.5 space-y-1 text-xs text-slate-300">
            {answer.relevant_machine_information.map((line, idx) => (
              <li key={idx} className="font-mono text-[11px]">
                • {line}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Analysis */}
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
          Analysis
        </div>
        <div className="mt-1.5 whitespace-pre-line rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3.5 text-xs leading-6 text-slate-100">
          {answer.analysis}
        </div>
      </div>

      {/* Verified Citations */}
      <div>
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-300">
          <BookOpen className="h-3.5 w-3.5" />
          Verified Source Evidence ({answer.evidence.length})
        </div>
        {answer.evidence.length > 0 ? (
          <div className="mt-2 grid gap-2.5 md:grid-cols-2">
            {answer.evidence.map((c) => (
              <div
                key={`${c.source_id}-${c.location}`}
                className="rounded-lg border border-sky-500/20 bg-sky-500/[0.04] p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="text-xs font-medium text-sky-200">{c.document_name}</span>
                  {c.is_synthetic && <SyntheticBadge />}
                </div>
                <div className="mt-1 font-mono text-[10px] text-amber-300">
                  {c.source_type} • {c.location}
                  {c.document_version ? ` • ${c.document_version}` : ""}
                </div>
                <p className="mt-1.5 line-clamp-3 text-[11px] leading-4 text-slate-300">
                  {c.excerpt}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-2 flex items-center gap-2 rounded-lg border border-amber-500/25 bg-amber-500/10 p-3 text-xs text-amber-200">
            <FileSearch className="h-4 w-4 shrink-0" />
            No supporting citations found in machine documents, I/O tables, or verified history.
          </div>
        )}
      </div>

      {/* Hypotheses / Missing Info / Next Steps */}
      <div className="grid gap-3 md:grid-cols-3">
        <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">
            Possible Explanations (Hypotheses)
          </div>
          <ul className="mt-1.5 space-y-1 text-[11px] leading-4 text-slate-300">
            {answer.possible_explanations.map((item, i) => (
              <li key={i}>• {item}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-red-300">
            Missing Information
          </div>
          <ul className="mt-1.5 space-y-1 text-[11px] leading-4 text-slate-300">
            {answer.missing_information.map((item, i) => (
              <li key={i}>• {item}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
            Safe Read-Only Next Steps
          </div>
          <ul className="mt-1.5 space-y-1 text-[11px] leading-4 text-slate-300">
            {answer.suggested_next_steps.map((item, i) => (
              <li key={i}>• {item}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
