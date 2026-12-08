"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Download, Eye, FileText, Search, Trash2, UploadCloud } from "lucide-react";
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
  const [files, setFiles] = useState<File[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [docFilter, setDocFilter] = useState("");

  const [detail, setDetail] = useState<DocumentDetailPayload | null>(null);
  const [chunkSearch, setChunkSearch] = useState("");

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
    if (files.length === 0 || !selectedMachineId) return;
    setUploading(true);
    let successCount = 0;

    for (const f of files) {
      const fd = new FormData();
      fd.append("file", f);
      fd.append("machine_id", selectedMachineId);
      fd.append("title", files.length === 1 && title.trim() ? title.trim() : f.name);
      fd.append("doc_type", docType);
      fd.append("revision_tag", revisionTag);
      try {
        const res = await apiFetch<{
          document: DocumentItem;
          is_duplicate: boolean;
        }>("/documents/upload", { method: "POST", body: fd });
        successCount += 1;
        if (res.is_duplicate) {
          notify(`${f.name}: SHA-256 matched existing version`, "info");
        }
      } catch (err) {
        notify(`${f.name}: ${err instanceof Error ? err.message : "Upload failed"}`, "error");
      }
    }

    if (successCount > 0) {
      notify(`Ingested ${successCount} file(s)`, "success");
      setFiles([]);
      setTitle("");
      await loadAll();
    }
    setUploading(false);
  }

  async function handleInspect(docId: string) {
    try {
      const payload = await apiFetch<DocumentDetailPayload>(`/documents/${docId}`);
      setChunkSearch("");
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

  const filteredDocs = docs.filter((d) =>
    `${d.title} ${d.machine_code || ""} ${d.doc_type}`
      .toLowerCase()
      .includes(docFilter.toLowerCase())
  );

  const filteredChunks =
    detail?.chunks_preview.filter((c) =>
      !chunkSearch.trim()
        ? true
        : `${c.section_heading || ""} ${c.sheet_name || ""} ${c.content}`
            .toLowerCase()
            .includes(chunkSearch.toLowerCase())
    ) || [];

  return (
    <AppShell
      title="Document Intelligence & Ingestion"
      subtitle="Drag-and-drop validated upload, SHA-256 hashing, structural I/O & alarm extraction, and page/sheet/section provenance."
    >
      <div className="grid gap-6 xl:grid-cols-[0.42fr_0.58fr]">
        {/* Upload Form */}
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 className="text-sm font-semibold text-slate-100">Upload Technical Documents</h2>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Supported: PDF, CSV, XLSX, MD, TXT, JSON, YAML, PNG, JPG (max 25 MB each).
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
              <span className="text-xs text-slate-300">Document Title (single file)</span>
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
                  className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono text-sm"
                />
              </label>
            </div>

            {/* Drag and Drop Zone */}
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                const dropped = Array.from(e.dataTransfer.files || []);
                if (dropped.length) setFiles(dropped);
              }}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition ${
                dragActive
                  ? "border-sky-400 bg-sky-500/10"
                  : "border-[var(--border-strong)] bg-[var(--bg)] hover:border-amber-500/50"
              }`}
            >
              <UploadCloud className="h-7 w-7 text-sky-400" />
              <span className="mt-2 text-xs font-medium text-slate-200">
                {files.length > 0
                  ? `${files.length} file(s) queued: ${files.map((f) => f.name).join(", ")}`
                  : "Drag & drop engineering files here, or click to browse"}
              </span>
              <span className="mt-1 text-[11px] text-[var(--muted)]">
                Auto-extracts PLC I/O tables, alarm matrices, and section provenance
              </span>
              <input
                type="file"
                multiple
                className="hidden"
                onChange={(e) => setFiles(Array.from(e.target.files || []))}
              />
            </label>

            <button
              type="submit"
              disabled={uploading || files.length === 0}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
            >
              <UploadCloud className="h-4 w-4" />
              {uploading ? "Processing & Indexing..." : `Ingest ${files.length || ""} Document(s)`}
            </button>
          </form>
        </section>

        {/* Document List */}
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-100">
              Indexed Engineering Knowledge ({filteredDocs.length})
            </h2>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                value={docFilter}
                onChange={(e) => setDocFilter(e.target.value)}
                placeholder="Filter documents..."
                className="rounded-lg border border-[var(--border)] bg-[var(--bg)] py-1.5 pl-8 pr-3 text-xs outline-none focus:border-sky-400"
              />
            </div>
          </div>

          <div className="space-y-3">
            {filteredDocs.map((doc) => (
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
                <div className="truncate">SHA-256: {detail.versions[0].sha256_hash}</div>
                <div>Extracted Chars: {detail.versions[0].extracted_char_count}</div>
              </div>
            )}
            <input
              value={chunkSearch}
              onChange={(e) => setChunkSearch(e.target.value)}
              placeholder="Search inside extracted chunks..."
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs outline-none focus:border-sky-400"
            />
            <div className="space-y-2.5">
              {filteredChunks.map((ch) => (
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
