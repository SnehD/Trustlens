import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { STATUS_HELP, pathToRelease } from "../../core";
import type { EvidenceGraph, EvidenceStatus, GraphNode, GraphNodeKind, Severity } from "../../core";
import { NODE_H, NODE_W, KIND_LABEL, DETAIL_KINDS, edgePath, layoutGraph, type LaidNode } from "../components/graphLayout";
import { useActions, useSelected } from "../store/store";
import { EmptyState, EvidenceBadge, Icon, Loading, SeverityBadge, evidenceIcon } from "../components/ui";

const STATUS_STROKE: Record<EvidenceStatus, string> = { VERIFIED: "var(--teal)", INFERRED: "var(--violet)", MISSING: "var(--amber)", STALE: "var(--amber)", FAILED: "var(--red)", UNAVAILABLE: "var(--muted)" };
const STATUS_DASH: Record<EvidenceStatus, string | undefined> = { VERIFIED: undefined, INFERRED: "2 3", MISSING: "6 4", STALE: "9 3 2 3", FAILED: undefined, UNAVAILABLE: "6 4" };
const SEV_LETTER: Record<Severity, string> = { critical: "C", high: "H", medium: "M", low: "L" };
const SEV_FILL: Record<Severity, string> = { critical: "var(--red)", high: "var(--orange)", medium: "var(--amber)", low: "var(--cyan)" };
type RiskFilter = "all" | "risk" | "high" | "clean";

const trunc = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}...` : s);

function isGap(n: GraphNode) { return n.id.startsWith("gap:"); }

export function GraphView() {
  const { bundle } = useSelected();
  const act = useActions();
  const [selected, setSelected] = useState<string | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [hidden, setHidden] = useState<Set<GraphNodeKind>>(new Set());
  const [risk, setRisk] = useState<RiskFilter>("all");
  const [fallback, setFallback] = useState(false);
  const [highlight, setHighlight] = useState(false);
  const [tf, setTf] = useState({ x: 20, y: 20, k: 1 });
  const wrap = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  const g: EvidenceGraph | undefined = bundle?.graph;
  const layout = useMemo(() => (g ? layoutGraph(g, { showDetails, hiddenKinds: hidden }) : null), [g, showDetails, hidden]);
  const kinds = useMemo(() => [...new Set((g?.nodes ?? []).filter((n) => !isGap(n)).map((n) => n.kind))].sort(), [g]);
  const path = useMemo(() => (g && selected && highlight ? pathToRelease(g, selected) : null), [g, selected, highlight]);
  const pathNodes = useMemo(() => new Set(path?.nodeIds ?? []), [path]);
  const pathEdges = useMemo(() => new Set(path?.edgeIds ?? []), [path]);
  const selNode = g?.nodes.find((n) => n.id === selected);

  // reset selection when the release changes
  const gKey = bundle?.dataset.release.id;
  useEffect(() => { setSelected(null); setHighlight(false); }, [gKey]);

  const fit = useCallback(() => {
    if (!layout) return;
    const w = wrap.current?.clientWidth || 980, h = wrap.current?.clientHeight || 560;
    const k = Math.min(1, (w - 40) / Math.max(1, layout.width), Math.max(0.78, (h - 40) / Math.max(1, layout.height)));
    setTf({ k, x: (w - layout.width * k) / 2, y: Math.max(16, (h - layout.height * k) / 2) });
  }, [layout]);
  useEffect(() => { fit(); }, [fit]);

  const zoomAt = useCallback((factor: number, cx?: number, cy?: number) => {
    setTf((t) => {
      const w = wrap.current?.clientWidth || 980, h = wrap.current?.clientHeight || 560;
      const px = cx ?? w / 2, py = cy ?? h / 2;
      const k = Math.max(0.25, Math.min(2.5, t.k * factor));
      const r = k / t.k;
      return { k, x: px - (px - t.x) * r, y: py - (py - t.y) * r };
    });
  }, []);

  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      zoomAt(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - rect.left, e.clientY - rect.top);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt, fallback, layout]);

  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as Element).closest("[data-node]")) return;
    drag.current = { x: e.clientX, y: e.clientY, ox: tf.x, oy: tf.y };
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (d) setTf((t) => ({ ...t, x: d.ox + e.clientX - d.x, y: d.oy + e.clientY - d.y }));
  };
  const endDrag = () => { drag.current = null; };

  const matchesRisk = (n: GraphNode) => risk === "all" || (risk === "risk" ? !!n.risk || isGap(n) : risk === "high" ? n.risk === "critical" || n.risk === "high" : !n.risk && !isGap(n));
  const toggleKind = (k: GraphNodeKind) => setHidden((h) => { const n = new Set(h); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const select = (id: string) => { setSelected(id); };

  if (!bundle || !g || !layout) return <Loading label="Loading evidence graph" />;
  if (g.nodes.length <= 1) return <EmptyState title="No evidence graph" icon="graph">There are no related entities to draw for this release.</EmptyState>;

  const neighbours = selected ? g.edges.filter((e) => e.from === selected || e.to === selected).map((e) => ({ e, other: g.nodes.find((n) => n.id === (e.from === selected ? e.to : e.from)), dir: e.from === selected ? "out" : "in" })) : [];
  const nodeLabel = (n: GraphNode) => `${KIND_LABEL[n.kind]} ${n.label}, status ${n.status}${n.risk ? `, ${n.risk} risk` : ""}${isGap(n) ? ", missing relationship" : ""}`;

  const renderNode = (l: LaidNode) => {
    const n = l.n;
    const gap = l.gap;
    const stroke = gap ? (n.id.includes("IMPLEMENTED_BY") || n.id.includes("DOCUMENTED_BY") ? "var(--red)" : "var(--amber)") : n.risk ? SEV_FILL[n.risk] : STATUS_STROKE[n.status];
    const isSel = selected === n.id;
    const dim = (path && !pathNodes.has(n.id)) || !matchesRisk(n);
    return (
      <g key={n.id} data-node data-testid={`graph-node-${n.id}`} data-kind={n.kind} data-status={n.status} transform={`translate(${l.x},${l.y})`} className={`gnode ${gap ? "gap" : ""} ${isSel ? "sel" : ""} ${dim ? "dim" : ""}`}
        role="button" tabIndex={0} aria-pressed={isSel} aria-label={nodeLabel(n)}
        onClick={() => select(n.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(n.id); } }}>
        <title>{`${KIND_LABEL[n.kind]} ${n.label}: ${n.status}. ${n.detail}`}</title>
        <rect width={NODE_W} height={NODE_H} rx={gap ? 12 : 8} fill={gap ? "transparent" : "var(--panel2)"} stroke={stroke} strokeWidth={isSel ? 3 : n.status === "FAILED" ? 2.5 : 1.5} strokeDasharray={gap ? "5 4" : STATUS_DASH[n.status]} />
        {isSel && <rect x={-4} y={-4} width={NODE_W + 8} height={NODE_H + 8} rx={12} fill="none" stroke="var(--cyan)" strokeWidth="1.5" />}
        <text x={10} y={15} className="gk">{gap ? "MISSING" : KIND_LABEL[n.kind].toUpperCase()}</text>
        <text x={10} y={33} className="gl">{trunc(gap ? n.label : n.label, 21)}</text>
        <g transform={`translate(${NODE_W - 22},${NODE_H / 2 - 7})`} color={stroke}><Icon name={gap ? "help" : evidenceIcon(n.status)} size={14} /></g>
        {n.risk && !gap && (
          <g transform={`translate(${NODE_W - 12},-7)`}><circle r="9" fill={SEV_FILL[n.risk]} /><text className="gs" y="3.5" textAnchor="middle">{SEV_LETTER[n.risk]}</text></g>
        )}
      </g>
    );
  };

  // ---------- list / tree fallback ----------
  const treeData = (() => {
    const byId = new Map(g.nodes.map((n) => [n.id, n]));
    const kids = new Map<string, { to: string; rel: string }[]>();
    g.edges.forEach((e) => kids.set(e.from, [...(kids.get(e.from) ?? []), { to: e.to, rel: e.relation }]));
    const seen = new Set<string>();
    const vis = (n: GraphNode) => (showDetails || !DETAIL_KINDS.includes(n.kind)) && (isGap(n) || !hidden.has(n.kind) || n.kind === "release");
    const used = new Set<string>();
    const build = (id: string, rel: string | null, depth: number): React.ReactNode => {
      const n = byId.get(id);
      if (!n || !vis(n)) return null;
      const repeated = seen.has(id);
      seen.add(id);
      const children = repeated ? [] : (kids.get(id) ?? []).map((c) => build(c.to, c.rel, depth + 1)).filter(Boolean);
      const first = !used.has(id);
      used.add(id);
      const row = (
        <>
          {rel && <span className="rel">{rel.replace(/_/g, " ").toLowerCase()}</span>}
          <button className={`link node-btn ${selected === id ? "on" : ""}`} data-testid={first ? `graph-node-${id}` : undefined} aria-pressed={selected === id} onClick={() => select(id)}>
            <span className="muted small">{KIND_LABEL[n.kind]}</span> <strong>{n.label}</strong>
          </button>
          <span className={`mini-ev ev-${n.status}`}><Icon name={isGap(n) ? "help" : evidenceIcon(n.status)} size={11} /> {isGap(n) ? "MISSING LINK" : n.status}</span>
          {n.risk && <SeverityBadge severity={n.risk} />}
          {repeated && <span className="muted small">(shown above)</span>}
        </>
      );
      return children.length ? (
        <li key={`${id}-${depth}-${rel}`}><details open={depth < 2}><summary>{row}</summary><ul>{children}</ul></details></li>
      ) : <li key={`${id}-${depth}-${rel}`} className="leaf">{row}</li>;
    };
    const relId = g.nodes.find((n) => n.kind === "release")?.id;
    const roots = [relId, ...g.nodes.filter((n) => n.id !== relId && !g.edges.some((e) => e.to === n.id && e.from !== n.id) && (kids.get(n.id)?.length ?? 0) > 0).map((n) => n.id)].filter((x): x is string => !!x);
    return roots.map((r) => build(r, null, 0));
  })();

  return (
    <div className="page graph-page">
      <header className="page-head">
        <div><h1>Evidence Graph</h1><p className="muted">How {bundle.dataset.release.name} connects to issues, code, tests, security, dependencies and approvals. Dashed ghost nodes are relationships that should exist but do not.</p></div>
      </header>

      <div className="panel toolbar" role="toolbar" aria-label="Graph controls">
        <div className="row gap wrap">
          <button className={`btn sm ${fallback ? "primary" : ""}`} data-testid="graph-fallback-toggle" aria-pressed={fallback} onClick={() => setFallback((v) => !v)}><Icon name={fallback ? "graph" : "list"} size={13} /> {fallback ? "Show graph view" : "Show list view"}</button>
          <button className={`btn sm ${showDetails ? "primary" : ""}`} data-testid="graph-details-toggle" aria-pressed={showDetails} onClick={() => setShowDetails((v) => !v)}>{showDetails ? "Hide" : "Show"} details (commits, tests)</button>
          <button className={`btn sm ${highlight ? "primary" : ""}`} data-testid="graph-highlight-path" disabled={!selected} aria-pressed={highlight} title={selected ? "Highlight the shortest path from the selected node to the release" : "Select a node first"} onClick={() => setHighlight((v) => !v)}>Highlight path to release</button>
          <label className="field inline"><span className="sr-only">Filter by risk</span>
            <select data-testid="graph-risk-filter" value={risk} onChange={(e) => setRisk(e.target.value as RiskFilter)}>
              <option value="all">All risk levels</option><option value="risk">At risk or missing</option><option value="high">Critical and high only</option><option value="clean">No findings</option>
            </select>
          </label>
          {!fallback && (
            <span className="row gap zoom" role="group" aria-label="Zoom">
              <button className="icon-btn" aria-label="Zoom out" data-testid="graph-zoom-out" onClick={() => zoomAt(1 / 1.2)}><Icon name="minus" /></button>
              <span className="muted small num" aria-live="polite">{Math.round(tf.k * 100)}%</span>
              <button className="icon-btn" aria-label="Zoom in" data-testid="graph-zoom-in" onClick={() => zoomAt(1.2)}><Icon name="plus" /></button>
              <button className="icon-btn" aria-label="Fit graph to view" data-testid="graph-fit" onClick={fit}><Icon name="fit" /></button>
            </span>
          )}
        </div>
        <div className="row gap wrap kinds" role="group" aria-label="Filter by entity type">
          <span className="muted small">Entity types</span>
          {kinds.filter((k) => k !== "release").map((k) => (
            <label key={k} className={`kind-chip ${hidden.has(k) ? "off" : ""}`}>
              <input type="checkbox" checked={!hidden.has(k)} onChange={() => toggleKind(k)} data-testid={`graph-kind-${k}`} /> {KIND_LABEL[k]}
            </label>
          ))}
        </div>
      </div>

      <div className="graph-grid">
        <section className="panel graph-canvas-panel" aria-label={fallback ? "Evidence tree" : "Evidence graph diagram"}>
          {fallback ? (
            <div className="tree" data-testid="graph-fallback">
              <p className="muted small">Keyboard friendly list of the same graph. Each entry shows its relationship, status and risk.</p>
              <ul className="treelist" aria-label="Evidence tree">{treeData}</ul>
            </div>
          ) : (
            <div className="canvas" ref={wrap} data-testid="graph-canvas">
              <svg ref={svgRef} role="group" aria-label="Evidence graph. Use the list view for a text alternative." className="gsvg" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={endDrag} onPointerLeave={endDrag} onPointerCancel={endDrag}>
                <rect width="100%" height="100%" fill="transparent" />
                <g transform={`translate(${tf.x},${tf.y}) scale(${tf.k})`}>
                  {layout.edges.map(({ e, from, to }) => {
                    const onPath = pathEdges.has(e.id);
                    const gapEdge = from.gap || to.gap;
                    return <path key={e.id} d={edgePath(from, to)} fill="none" className={`gedge ${onPath ? "path" : ""} ${gapEdge ? "gapedge" : ""} ${path && !onPath ? "dim" : ""}`} strokeDasharray={gapEdge ? "4 4" : undefined} />;
                  })}
                  {layout.nodes.map(renderNode)}
                </g>
              </svg>
              <div className="legend" aria-label="Legend" data-testid="graph-legend">
                {(["VERIFIED", "INFERRED", "MISSING", "STALE", "FAILED", "UNAVAILABLE"] as EvidenceStatus[]).map((s) => (
                  <span key={s} className="lg" title={STATUS_HELP[s]}>
                    <svg width="26" height="12" aria-hidden="true"><line x1="1" y1="6" x2="25" y2="6" stroke={STATUS_STROKE[s]} strokeWidth="2.5" strokeDasharray={STATUS_DASH[s]} /></svg>
                    <Icon name={evidenceIcon(s)} size={11} /> {s}
                  </span>
                ))}
                <span className="lg"><svg width="26" height="12" aria-hidden="true"><rect x="1" y="1" width="24" height="10" rx="4" fill="none" stroke="var(--red)" strokeDasharray="4 3" /></svg> Missing relationship (ghost)</span>
                <span className="lg"><svg width="16" height="16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="var(--red)" /><text x="8" y="11.5" textAnchor="middle" className="gs">C</text></svg> Severity C/H/M/L</span>
              </div>
            </div>
          )}
        </section>

        <aside className="panel detail-panel" aria-label="Selected node" data-testid="graph-detail">
          {!selNode ? (
            <EmptyState title="Select a node" icon="graph">Click or press Enter on a node to see its evidence, findings and relationships.</EmptyState>
          ) : (
            <div>
              <div className="row between wrap"><span className="chip">{isGap(selNode) ? "Missing relationship" : KIND_LABEL[selNode.kind]}</span>{selNode.risk && <SeverityBadge severity={selNode.risk} />}</div>
              <h2 className="mono node-title">{selNode.label}</h2>
              <p>{selNode.detail}</p>
              <div className="row gap wrap"><EvidenceBadge status={selNode.status} /></div>
              <p className="muted small">{STATUS_HELP[selNode.status]}</p>
              {selNode.findingIds.length > 0 && (
                <>
                  <h3>Findings</h3>
                  <ul className="plain">{selNode.findingIds.map((id) => { const f = bundle.assessment.findings.find((x) => x.id === id); return f ? <li key={id}><button className="link left" onClick={() => act.openFinding(id)}>{f.title}</button></li> : null; })}</ul>
                </>
              )}
              <h3>Relationships</h3>
              {neighbours.length === 0 ? <p className="muted">No relationships. This entity is disconnected.</p> : (
                <ul className="plain rels">{neighbours.map(({ e, other, dir }) => other && (
                  <li key={e.id}><span className="rel">{dir === "out" ? "" : "from "}{e.relation.replace(/_/g, " ").toLowerCase()}{dir === "out" ? "" : ""}</span> <button className="link" onClick={() => select(other.id)}>{other.label}</button></li>
                ))}</ul>
              )}
              {highlight && path && (path.nodeIds.length ? (
                <div className="pathbox" data-testid="graph-path">
                  <h3>Path to release</h3>
                  <ol>{path.nodeIds.map((id) => <li key={id}>{g.nodes.find((n) => n.id === id)?.label}</li>)}</ol>
                </div>
              ) : <p className="note">No path to the release exists from this node.</p>)}
            </div>
          )}
        </aside>
      </div>

      <div className="cols2">
        <section className="panel" data-testid="graph-gaps" aria-labelledby="gaps-h">
          <div className="panel-head"><h2 id="gaps-h">Missing relationships ({g.missing.length})</h2></div>
          {g.missing.length === 0 ? <EmptyState title="No missing relationships" icon="check">Every expected link is present.</EmptyState> : (
            <ul className="plain list">
              {g.missing.map((m) => (
                <li key={m.id}>
                  <button className="list-btn" onClick={() => { setFallback(false); select(m.id); }}>
                    <span className="mini-ev ev-MISSING"><Icon name="dash" size={11} /> MISSING</span>
                    <span className="grow left">{m.message}</span>
                    <span className="muted small">expects {m.expected.replace(/_/g, " ").toLowerCase()} {KIND_LABEL[m.expectedKind].toLowerCase()}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="panel" data-testid="graph-disconnected" aria-labelledby="dis-h">
          <div className="panel-head"><h2 id="dis-h">Disconnected entities ({g.disconnected.length})</h2></div>
          {g.disconnected.length === 0 ? <EmptyState title="Nothing is disconnected" icon="check">Every entity is linked to at least one other.</EmptyState> : (
            <ul className="plain list">{g.disconnected.map((id) => <li key={id}><button className="list-btn" onClick={() => select(id)}><span className="mono">{id}</span></button></li>)}</ul>
          )}
        </section>
      </div>
    </div>
  );
}
