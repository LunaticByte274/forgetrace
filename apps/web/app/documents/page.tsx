"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Download, Eye, FileText, Trash2, Upload } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Modal, StatusBadge, SyntheticBadge } from "@/components/ui-primitives";
import { useWorkspace } from "@/components/workspace-provider";
import { apiFetch, getStoredAuth } from "@/lib/api";
import type { DocumentItem, Machine } from "@/lib/types";

interface DocumentDetailPayload {
  document: DocumentItem;
  versions: {
    id: string;
    version_number: number;
    revision_tag: string;
    file_name: string;
    sha256_hash: string;
    ingestion_status: string;
    warning_message?: string | null;
    error_message?: string | null;
    extracted_char_count: number;
  }[];
  chunks_preview: {
    id: string;
    chunk_index: number;
    page_number?: number | null;
    section_heading?: string | null;
    sheet_name?: string | null;
    cell_range?: string | null;
    content: string;
    extraction_method: string;
  }[];
}

export default function DocumentsPage() {
  const { activeOrg, notify } = useWorkspace();
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [machines, setMachines] = useState<Machine[]>([]);
  const [selectedMachineId, setSelectedMachineId] = useState("");
  const [title, setTitle] = useState("");
  const [docType, setDocType] = useState("manual");
  const [revisionTag, setRevisionTag] = useState("rev-1.1");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const [detail, setDetail] = useState<DocumentDetailPayload | null>(null);

  const loadAll = useCallback(async () => {
    if (!activeOrg) return;
    try {
      const [dList, mList] = await Promise.all([
        apiFetch<DocumentItem[]>("/documents"),
        apiFetch<Machine[]>("/machines"),
      ]);
      setDocs(dList);
      setMachines(mList);
      if (mList.length > 0 && !selectedMachineId) {
        setSelectedMachineId(mList[0].id);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to load documents", "error");
    }
  }, [activeOrg, notify, selectedMachineId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!file || !selectedMachineId) return;
    setUploading(true);
    const fd = new FormData();
    fd.append("file", file);
    fd.append("machine_id", selectedMachineId);
    fd.append("title", title.trim() || file.name);
    fd.append("doc_type", docType);
    fd.append("revision_tag", revisionTag);

    try {
      const res = await apiFetch<{
        document: DocumentItem;
        is_duplicate: boolean;
        warnings: string[];
      }>("/documents/upload", { method: "POST", body: fd });
      if (res.is_duplicate) {
        notify("Duplicate content detected via SHA-256; reused existing version", "info");
      } else {
        notify(`Ingested ${res.document.title} (${res.document.chunk_count} chunks)`, "success");
      }
      setFile(null);
      setTitle("");
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Upload failed", "error");
    } finally {
      setUploading(false);
    }
  }

  async function handleInspect(docId: string) {
    try {
      const payload = await apiFetch<DocumentDetailPayload>(`/documents/${docId}`);
      setDetail(payload);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to inspect document", "error");
    }
  }

  async function handleDelete(docId: string) {
    const prev = docs;
    setDocs((d) => d.filter((item) => item.id !== docId));
    try {
      await apiFetch(`/documents/${docId}`, { method: "DELETE" });
      notify("Document removed", "info");
    } catch (err) {
      setDocs(prev);
      notify(err instanceof Error ? err.message : "Delete failed", "error");
    }
  }

  async function handleDownload(docId: string, filename: string) {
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
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Download failed", "error");
    }
  }

  return (
    <AppShell
      title="Document Intelligence & Ingestion"
      subtitle="Validated upload, SHA-256 hashing, structural I/O & alarm extraction, and page/sheet/section provenance."
    >
      <div className="grid gap-6 xl:grid-cols-[0.42fr_0.58fr]">
        {/* Upload Form */}
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 className="text-sm font-semibold text-slate-100">Upload Technical Document</h2>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Supported: PDF, CSV, XLSX, MD, TXT, JSON, YAML, PNG, JPG (max 25 MB).
          </p>
          <form onSubmit={handleUpload} className="mt-4 space-y-3.5">
            <label className="block">
              <span className="text-xs text-slate-300">Target Machine *</span>
              <select
                required
                value={selectedMachineId}
                onChange={(e) => setSelectedMachineId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
              >
                {machines.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.machine_code} — {m.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs text-slate-300">Document Title</span>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Defaults to filename"
                className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs text-slate-300">Document Type</span>
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
                >
                  <option value="manual">OEM / Machine Manual</option>
                  <option value="io_list">PLC I/O List (CSV/XLSX)</option>
                  <option value="alarm_list">Alarm Matrix</option>
                  <option value="electrical_drawing">Electrical Schematic</option>
                  <option value="integration_spec">Integration Spec</option>
                  <option value="commissioning">Commissioning Notes</option>
                </select>
              </label>
              <label className="block">
                <span className="text-xs text-slate-300">Revision Tag</span>
                <input
                  value={revisionTag}
                  onChange={(e) => setRevisionTag(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm font-mono"
                />
              </label>
            </div>
            <label className="block">
              <span className="text-xs text-slate-300">File *</span>
              <input
                required
                type="file"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="mt-1 block w-full rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg)] p-3 text-xs text-slate-300"
              />
            </label>
            <button
              type="submit"
              disabled={uploading || !file}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
            >
              <Upload className="h-4 w-4" />
              {uploading ? "Processing & Indexing..." : "Upload & Ingest Document"}
            </button>
          </form>
        </section>

        {/* Document List */}
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 className="mb-4 text-sm font-semibold text-slate-100">
            Indexed Engineering Knowledge ({docs.length})
          </h2>
          <div className="space-y-3">
            {docs.map((doc) => (
              <div
                key={doc.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-4 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <FileText className="h-4 w-4 text-sky-400" />
                    <span className="truncate text-sm font-medium text-slate-100">{doc.title}</span>
                    {doc.is_synthetic_demo && <SyntheticBadge />}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-3 font-mono text-[11px] text-[var(--muted)]">
                    <span>{doc.machine_code}</span>
                    <span>{doc.doc_type}</span>
                    <span>v{doc.current_version}</span>
                    <span>{doc.chunk_count} chunks</span>
                  </div>
                  {doc.latest_version?.warning_message && (
                    <div className="mt-1.5 text-[11px] text-amber-300">
                      Warning: {doc.latest_version.warning_message}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <StatusBadge status={doc.ingestion_status} />
                  <button
                    onClick={() => handleInspect(doc.id)}
                    className="rounded-lg border border-[var(--border)] p-2 text-slate-300 hover:bg-white/5"
                    title="Inspect chunks & provenance"
                  >
                    <Eye className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() =>
                      handleDownload(doc.id, doc.latest_version?.file_name || doc.title)
                    }
                    className="rounded-lg border border-[var(--border)] p-2 text-slate-300 hover:bg-white/5"
                    title="Download original file"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => handleDelete(doc.id)}
                    className="rounded-lg border border-[var(--border)] p-2 text-slate-400 hover:border-red-500/40 hover:text-red-300"
                    title="Delete document"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Document Chunks & Provenance Modal */}
      <Modal
        open={!!detail}
        onClose={() => setDetail(null)}
        title={detail ? `Provenance & Chunks — ${detail.document.title}` : "Document"}
      >
        {detail && (
          <div className="space-y-4 text-xs">
            {detail.versions[0] && (
              <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-[11px] text-slate-300">
                <div>File: {detail.versions[0].file_name}</div>
                <div>SHA-256: {detail.versions[0].sha256_hash}</div>
                <div>Extracted Chars: {detail.versions[0].extracted_char_count}</div>
              </div>
            )}
            <div className="space-y-2.5">
              {detail.chunks_preview.map((ch) => (
                <div
                  key={ch.id}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-3"
                >
                  <div className="flex flex-wrap gap-2 font-mono text-[10px] text-amber-300">
                    <span>Chunk #{ch.chunk_index + 1}</span>
                    {ch.page_number && <span>Page {ch.page_number}</span>}
                    {ch.section_heading && <span>{ch.section_heading}</span>}
                    {ch.sheet_name && <span>Sheet: {ch.sheet_name}</span>}
                    {ch.cell_range && <span>{ch.cell_range}</span>}
                  </div>
                  <pre className="mt-2 whitespace-pre-wrap text-[11px] leading-5 text-slate-200">
                    {ch.content}
                  </pre>
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
