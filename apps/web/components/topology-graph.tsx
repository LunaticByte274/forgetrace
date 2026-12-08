"use client";

import React, { useMemo, useState } from "react";
import type { ComponentItem, ComponentRelationship } from "@/lib/types";

interface PositionedNode {
  comp: ComponentItem;
  x: number;
  y: number;
  color: string;
  layerLabel: string;
}

function getLayerIndex(category: string): { layer: number; color: string; label: string } {
  const c = category.toLowerCase();
  if (c.includes("sensor") || c.includes("vision")) {
    return { layer: 0, color: "#38bdf8", label: "Sensing & Vision" };
  }
  if (c.includes("plc")) {
    return { layer: 1, color: "#f59e0b", label: "Control Core" };
  }
  return { layer: 2, color: "#10b981", label: "Execution & HMI" };
}

export function TopologyGraph({
  components,
  relationships,
}: {
  components: ComponentItem[];
  relationships: ComponentRelationship[];
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const layout = useMemo(() => {
    const layers: Record<number, ComponentItem[]> = { 0: [], 1: [], 2: [] };
    for (const c of components) {
      const { layer } = getLayerIndex(c.category);
      layers[layer].push(c);
    }

    const width = 900;
    const colX = [130, 450, 770];
    const maxRows = Math.max(layers[0].length, layers[1].length, layers[2].length, 1);
    const height = Math.max(300, maxRows * 96 + 60);

    const nodes: PositionedNode[] = [];
    const nodeMap = new Map<string, PositionedNode>();

    ([0, 1, 2] as const).forEach((layerIdx) => {
      const items = layers[layerIdx];
      const spacing = height / (items.length + 1);
      items.forEach((comp, idx) => {
        const meta = getLayerIndex(comp.category);
        const node: PositionedNode = {
          comp,
          x: colX[layerIdx],
          y: spacing * (idx + 1),
          color: meta.color,
          layerLabel: meta.label,
        };
        nodes.push(node);
        nodeMap.set(comp.id, node);
      });
    });

    return { width, height, nodes, nodeMap };
  }, [components]);

  const selectedNode = layout.nodes.find((n) => n.comp.id === selectedId) || null;
  const connectedRels = selectedId
    ? relationships.filter(
        (r) => r.source_component_id === selectedId || r.target_component_id === selectedId
      )
    : [];

  if (components.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[var(--border)] p-6 text-center text-xs text-[var(--muted)]">
        Add components and verified relationships to visualize the machine control topology.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-xl border border-[var(--border)] bg-[#060a11] p-3">
        <svg
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          className="min-w-[680px] w-full select-none"
        >
          <defs>
            <marker
              id="arrow-cyan"
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#38bdf8" />
            </marker>
            <marker
              id="arrow-amber"
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#f59e0b" />
            </marker>
          </defs>

          {/* Layer Headers */}
          <text x="130" y="22" textAnchor="middle" fill="#64748b" fontSize="10" fontFamily="monospace">
            SENSORS & VISION
          </text>
          <text x="450" y="22" textAnchor="middle" fill="#64748b" fontSize="10" fontFamily="monospace">
            PLC CONTROL CORE
          </text>
          <text x="770" y="22" textAnchor="middle" fill="#64748b" fontSize="10" fontFamily="monospace">
            ROBOTS, DRIVES, HMI & ACTUATORS
          </text>

          {/* Edges */}
          {relationships.map((rel) => {
            const src = layout.nodeMap.get(rel.source_component_id);
            const dst = layout.nodeMap.get(rel.target_component_id);
            if (!src || !dst) return null;

            const isHighlighted =
              !selectedId ||
              rel.source_component_id === selectedId ||
              rel.target_component_id === selectedId;

            const x1 = src.x + (dst.x > src.x ? 96 : dst.x < src.x ? -96 : 0);
            const y1 = src.y;
            const x2 = dst.x + (dst.x > src.x ? -102 : dst.x < src.x ? 102 : 0);
            const y2 = dst.y;
            const cx = (x1 + x2) / 2;
            const cy = (y1 + y2) / 2 - (src.x === dst.x ? 40 : 0);

            return (
              <g key={rel.id} opacity={isHighlighted ? 1 : 0.18}>
                <path
                  d={`M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`}
                  fill="none"
                  stroke={selectedId ? "#f59e0b" : "#38bdf8"}
                  strokeWidth={selectedId && isHighlighted ? 2.2 : 1.4}
                  strokeDasharray={selectedId && isHighlighted ? undefined : "4 3"}
                  markerEnd={selectedId ? "url(#arrow-amber)" : "url(#arrow-cyan)"}
                />
              </g>
            );
          })}

          {/* Nodes */}
          {layout.nodes.map((n) => {
            const active = selectedId === n.comp.id;
            return (
              <g
                key={n.comp.id}
                transform={`translate(${n.x - 95}, ${n.y - 30})`}
                onClick={() => setSelectedId(active ? null : n.comp.id)}
                className="cursor-pointer"
              >
                <rect
                  width="190"
                  height="60"
                  rx="10"
                  fill={active ? "#162235" : "#0c1320"}
                  stroke={active ? "#f59e0b" : n.color}
                  strokeWidth={active ? 2 : 1.2}
                />
                <text
                  x="12"
                  y="20"
                  fill={n.color}
                  fontSize="10"
                  fontWeight="600"
                  fontFamily="monospace"
                >
                  {n.comp.component_code} • {n.comp.category.toUpperCase()}
                </text>
                <text x="12" y="37" fill="#f1f5f9" fontSize="11.5" fontWeight="600">
                  {n.comp.name.length > 22 ? `${n.comp.name.slice(0, 21)}…` : n.comp.name}
                </text>
                <text x="12" y="51" fill="#94a3b8" fontSize="9.5" fontFamily="monospace">
                  {n.comp.ip_address || n.comp.model || "Registered"}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Selected Node Inspector */}
      {selectedNode ? (
        <div className="rounded-xl border border-amber-500/35 bg-[var(--surface-2)] p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-mono font-semibold text-amber-300">
                {selectedNode.comp.component_code}
              </span>{" "}
              <span className="font-semibold text-slate-100">{selectedNode.comp.name}</span>
            </div>
            <button
              onClick={() => setSelectedId(null)}
              className="text-[11px] text-sky-300 hover:underline"
            >
              Clear selection
            </button>
          </div>
          <div className="mt-1.5 font-mono text-[11px] text-[var(--muted)]">
            {selectedNode.comp.manufacturer || "—"} {selectedNode.comp.model || ""} • IP:{" "}
            {selectedNode.comp.ip_address || "N/A"} • FW:{" "}
            {selectedNode.comp.firmware_version || "N/A"}
          </div>
          {connectedRels.length > 0 && (
            <div className="mt-3 space-y-1.5">
              {connectedRels.map((r) => (
                <div
                  key={r.id}
                  className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono text-[11px]"
                >
                  <span className="text-sky-300">{r.source_component_name}</span> →{" "}
                  <span className="text-emerald-300">{r.target_component_name}</span> :{" "}
                  <span className="text-amber-300">{r.protocol_or_signal}</span>{" "}
                  <span className="text-[var(--muted)]">({r.evidence_source})</span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="text-[11px] text-[var(--muted)]">
          Tip: Click any hardware node in the schematic to inspect its verified signal links and
          device metadata.
        </div>
      )}
    </div>
  );
}
