/** Deterministic layered layout for the evidence graph. Pure, no randomness: same graph => same picture. */
import type { EvidenceGraph, GraphEdge, GraphNode, GraphNodeKind } from "../../core";

export const NODE_W = 160;
export const NODE_H = 46;
const COL_GAP = 84;
const ROW_GAP = 18;

export interface LaidNode { n: GraphNode; x: number; y: number; col: number; gap: boolean }
export interface LaidEdge { e: GraphEdge; from: LaidNode; to: LaidNode }
export interface Layout { nodes: LaidNode[]; edges: LaidEdge[]; width: number; height: number; byId: Map<string, LaidNode> }

export const DETAIL_KINDS: GraphNodeKind[] = ["commit", "test"];
export const KIND_LABEL: Record<GraphNodeKind, string> = {
  release: "Release", issue: "Issue", epic: "Epic", "pull-request": "Pull request", commit: "Commit", build: "Build", test: "Test",
  "security-finding": "Security", service: "Service", dependency: "Dependency", incident: "Incident", team: "Team", documentation: "Docs", approval: "Approval",
};
const KIND_ORDER: Record<string, number> = { issue: 0, epic: 1, dependency: 2, documentation: 3, approval: 4, incident: 5 };

function column(n: GraphNode, gapFrom: Map<string, string>, colOf: (id: string) => number): number {
  if (n.id.startsWith("gap:")) return colOf(gapFrom.get(n.id) ?? "") + 1;
  switch (n.kind) {
    case "release": case "service": case "team": return 0;
    case "issue": case "epic": case "dependency": case "documentation": case "incident": return 1;
    case "approval": return n.id.startsWith("review:") ? 3 : 1;
    case "pull-request": case "security-finding": return 2;
    case "build": return 3;
    case "commit": case "test": return 4;
  }
}

export function layoutGraph(g: EvidenceGraph, opts: { showDetails: boolean; hiddenKinds: Set<GraphNodeKind> }): Layout {
  const gapFrom = new Map(g.missing.map((m) => [m.id, m.from]));
  const visible = g.nodes.filter((n) => {
    if (n.kind === "release") return true;
    if (n.id.startsWith("gap:")) return true;
    if (!opts.showDetails && DETAIL_KINDS.includes(n.kind)) return false;
    return !opts.hiddenKinds.has(n.kind);
  });
  const ids = new Set(visible.map((n) => n.id));
  // gaps whose anchor is hidden are hidden too
  const shown = visible.filter((n) => !n.id.startsWith("gap:") || ids.has(gapFrom.get(n.id) ?? ""));
  const shownIds = new Set(shown.map((n) => n.id));
  const nodeById = new Map(g.nodes.map((n) => [n.id, n]));
  const colMemo = new Map<string, number>();
  const colOf = (id: string): number => {
    if (colMemo.has(id)) return colMemo.get(id)!;
    const n = nodeById.get(id);
    const c = n ? column(n, gapFrom, colOf) : 0;
    colMemo.set(id, c);
    return c;
  };

  const edges = g.edges.filter((e) => shownIds.has(e.from) && shownIds.has(e.to));
  const cols = new Map<number, GraphNode[]>();
  shown.forEach((n) => { const c = colOf(n.id); cols.set(c, [...(cols.get(c) ?? []), n]); });

  const pos = new Map<string, { y: number }>();
  const rowH = NODE_H + ROW_GAP;
  const maxCol = Math.max(0, ...cols.keys());
  const colRows = new Map<number, GraphNode[]>();
  for (let c = 1; c <= maxCol; c++) {
    const list = cols.get(c) ?? [];
    const key = (n: GraphNode) => {
      if (c === 1) return (KIND_ORDER[n.id.startsWith("approval:") ? "approval" : n.id.startsWith("gap:") ? "documentation" : n.kind] ?? 9) * 1000;
      const nb = edges.filter((e) => (e.to === n.id && colOf(e.from) < c) || (e.from === n.id && colOf(e.to) < c)).map((e) => (e.to === n.id ? e.from : e.to));
      const ys = nb.map((id) => pos.get(id)?.y).filter((y): y is number => y !== undefined);
      return ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : 1e6;
    };
    const ordered = [...list].sort((a, b) => key(a) - key(b) || a.id.localeCompare(b.id));
    ordered.forEach((n, i) => pos.set(n.id, { y: i * rowH }));
    colRows.set(c, ordered);
  }
  const tallest = Math.max(rowH, ...[...colRows.values()].map((l) => l.length * rowH));
  const height = tallest - ROW_GAP;
  colRows.forEach((list) => {
    const off = (tallest - list.length * rowH) / 2;
    list.forEach((n) => { pos.set(n.id, { y: pos.get(n.id)!.y + off }); });
  });

  // column 0 stack: team above release, service below, centred
  const c0 = cols.get(0) ?? [];
  const rel = c0.find((n) => n.kind === "release");
  const team = c0.filter((n) => n.kind === "team");
  const svc = c0.filter((n) => n.kind === "service");
  const mid = height / 2 - NODE_H / 2;
  if (rel) pos.set(rel.id, { y: mid });
  team.forEach((n, i) => pos.set(n.id, { y: mid - (i + 1) * rowH * 1.4 }));
  svc.forEach((n, i) => pos.set(n.id, { y: mid + (i + 1) * rowH * 1.4 }));
  c0.filter((n) => !rel || (n !== rel && !team.includes(n) && !svc.includes(n))).forEach((n, i) => { if (!pos.has(n.id)) pos.set(n.id, { y: mid + (i + 3) * rowH }); });

  const laid: LaidNode[] = shown.map((n) => ({ n, x: colOf(n.id) * (NODE_W + COL_GAP), y: pos.get(n.id)?.y ?? 0, col: colOf(n.id), gap: n.id.startsWith("gap:") }));
  const minY = Math.min(0, ...laid.map((l) => l.y));
  laid.forEach((l) => { l.y -= minY; });
  const byId = new Map(laid.map((l) => [l.n.id, l]));
  const laidEdges: LaidEdge[] = edges.map((e) => ({ e, from: byId.get(e.from)!, to: byId.get(e.to)! }));
  return {
    nodes: laid, edges: laidEdges, byId,
    width: (maxCol + 1) * (NODE_W + COL_GAP) - COL_GAP,
    height: Math.max(0, ...laid.map((l) => l.y + NODE_H)),
  };
}

export function edgePath(a: LaidNode, b: LaidNode): string {
  if (a.col === b.col) {
    const xr = a.x + NODE_W, y1 = a.y + NODE_H / 2, y2 = b.y + NODE_H / 2;
    return `M${xr} ${y1} C${xr + 48} ${y1} ${xr + 48} ${y2} ${xr} ${y2}`;
  }
  const [l, r] = a.x <= b.x ? [a, b] : [b, a];
  const x1 = l.x + NODE_W, y1 = l.y + NODE_H / 2, x2 = r.x, y2 = r.y + NODE_H / 2;
  const dx = Math.max(30, (x2 - x1) / 2);
  return `M${x1} ${y1} C${x1 + dx} ${y1} ${x2 - dx} ${y2} ${x2} ${y2}`;
}
