/** Evidence graph: Jira Issue -> PR -> Commit -> Build -> Tests -> Security -> Release, plus gaps. */
import { EV } from "./engine";
import type { Assessment, Dataset, EvidenceGraph, EvidenceStatus, GraphEdge, GraphNode, GraphRelation, MissingLink, Severity } from "./types";

const SEV_RANK: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3 };

export function buildGraph(d: Dataset, a: Assessment): EvidenceGraph {
  const nodes = new Map<string, GraphNode>();
  const edges: GraphEdge[] = [];
  const missing: MissingLink[] = [];
  const evStatus = (id: string, fallback: EvidenceStatus = "VERIFIED"): EvidenceStatus => a.evidence.find((e) => e.id === id)?.status ?? fallback;
  const node = (n: Omit<GraphNode, "findingIds" | "risk">) => { if (!nodes.has(n.id)) nodes.set(n.id, { ...n, findingIds: [] }); return n.id; };
  const edge = (from: string, to: string, relation: GraphRelation) => { edges.push({ id: `${from}>${relation}>${to}`, from, to, relation }); };
  const gap = (from: string, expected: GraphRelation, kind: GraphNode["kind"], label: string, message: string) => {
    const id = `gap:${from}:${expected}`;
    node({ id, kind, label, status: "MISSING", detail: message });
    edge(from, id, expected);
    missing.push({ id, from, expected, expectedKind: kind, message });
  };

  const rel = `release:${d.release.id}`;
  node({ id: rel, kind: "release", label: d.release.name, status: "INFERRED", detail: d.release.summary });
  const svc = `service:${d.release.service}`;
  node({ id: svc, kind: "service", label: d.release.service, status: "VERIFIED", detail: `Service owned by ${d.teamwork?.ownerTeam ?? "unknown team"}` });
  edge(rel, svc, "ASSOCIATED_WITH");

  for (const i of d.issues) {
    const id = `issue:${i.key}`;
    node({ id, kind: i.type === "Epic" ? "epic" : "issue", label: i.key, status: evStatus(EV.issue(i.key)), detail: `${i.summary} (${i.status})` });
    edge(rel, id, "CONTAINS");
    if (!i.isSecurity && i.type !== "Epic" && i.prIds.length === 0) gap(id, "IMPLEMENTED_BY", "pull-request", "No PR linked", `${i.key} has no linked pull request`);
    i.blockedBy.forEach((b) => { if (d.issues.some((x) => x.key === b)) edge(id, `issue:${b}`, "BLOCKED_BY"); });
  }
  for (const p of d.pullRequests) {
    const id = `pr:${p.id}`;
    node({ id, kind: "pull-request", label: p.id, status: evStatus(EV.pr(p.id)), detail: p.title });
    p.issueKeys.forEach((k) => { if (nodes.has(`issue:${k}`)) edge(`issue:${k}`, id, "IMPLEMENTED_BY"); });
    p.commitShas.forEach((sha) => { const c = `commit:${sha}`; node({ id: c, kind: "commit", label: sha.slice(0, 7), status: "VERIFIED", detail: `Commit in ${p.id}` }); edge(id, c, "MODIFIED_BY"); });
    if (p.merged) {
      const rv = `review:${p.id}`;
      node({ id: rv, kind: "approval", label: `Review ${p.id}`, status: evStatus(EV.review(p.id)), detail: `${p.reviewers.filter((r) => r.approved).length}/${p.requiredApprovals} approvals` });
      edge(id, rv, "REVIEWED_BY");
      const tests = d.tests.filter((t) => t.prIds.includes(p.id));
      const regEv = a.evidence.find((e) => e.id === EV.regression(p.id));
      tests.forEach((t) => { const tn = `test:${t.id}`; node({ id: tn, kind: "test", label: t.kind, status: evStatus(EV.test(t.id)), detail: t.title }); edge(id, tn, "TESTED_BY"); });
      if (regEv && regEv.status === "MISSING") gap(id, "TESTED_BY", "test", "No regression test", regEv.summary);
    }
  }
  for (const b of d.builds) {
    const id = `build:${b.id}`;
    node({ id, kind: "build", label: b.id, status: evStatus(EV.build(b.id)), detail: b.pipeline });
    b.prIds.forEach((p) => { if (nodes.has(`pr:${p}`)) edge(id, `pr:${p}`, "ASSOCIATED_WITH"); });
    edge(rel, id, "ASSOCIATED_WITH");
  }
  for (const f of d.securityFindings) {
    const id = `sec:${f.id}`;
    node({ id, kind: "security-finding", label: f.id, status: evStatus(EV.sec(f.id)), detail: `${f.title} (${f.status})` });
    if (nodes.has(`issue:${f.issueKey}`)) edge(`issue:${f.issueKey}`, id, "AFFECTED_BY");
  }
  for (const dep of d.dependencies) {
    const id = `dep:${dep.id}`;
    node({ id, kind: "dependency", label: dep.name, status: evStatus(EV.dep(dep.id)), detail: `Owner ${dep.ownerTeam}, ${dep.status}` });
    edge(rel, id, "DEPENDS_ON");
    if (dep.issueKey && nodes.has(`issue:${dep.issueKey}`)) edge(id, `issue:${dep.issueKey}`, "ASSOCIATED_WITH");
  }
  for (const inc of d.incidents) {
    const id = `incident:${inc.id}`;
    node({ id, kind: "incident", label: inc.id, status: evStatus(EV.incident(inc.id)), detail: inc.title });
    edge(svc, id, "AFFECTED_BY");
    a.evidence.find((e) => e.id === EV.incident(inc.id))?.related.forEach((r) => { const pid = `pr:${r.replace("ev:pr:", "")}`; if (nodes.has(pid)) edge(id, pid, "ASSOCIATED_WITH"); });
  }
  const relDocs = d.docs.filter((x) => x.service === d.release.service);
  for (const doc of relDocs) { const id = `doc:${doc.id}`; node({ id, kind: "documentation", label: doc.kind, status: evStatus(EV.doc(doc.id)), detail: doc.title }); edge(rel, id, "DOCUMENTED_BY"); }
  if (!relDocs.some((x) => x.kind === "rollback")) gap(rel, "DOCUMENTED_BY", "documentation", "No rollback doc", `No rollback procedure for ${d.release.service}`);
  for (const ap of d.approvals) { const id = `approval:${ap.id}`; node({ id, kind: "approval", label: ap.role, status: evStatus(EV.approval(ap.id)), detail: ap.approved ? `Approved by ${ap.by}` : "Not approved" }); edge(rel, id, "APPROVED_BY"); }
  if (d.teamwork) { const id = `team:${d.teamwork.ownerTeam}`; node({ id, kind: "team", label: d.teamwork.ownerTeam, status: "INFERRED", detail: `${d.teamwork.dataSource} data. Owns ${d.teamwork.project}` }); edge(id, rel, "ASSOCIATED_WITH"); }

  // annotate risk + findings on nodes
  for (const f of a.activeFindings) {
    for (const aff of f.affected) {
      const candidates = [`issue:${aff.id}`, `pr:${aff.id}`, `dep:${aff.id}`, `service:${aff.id}`, `release:${aff.id}`];
      const nid = candidates.find((c) => nodes.has(c));
      const n = nid ? nodes.get(nid) : undefined;
      if (n) { n.findingIds.push(f.id); if (!n.risk || SEV_RANK[f.severity] < SEV_RANK[n.risk]) n.risk = f.severity; }
    }
    // approval / incident / security / review nodes
    const idPart = f.id.slice(f.ruleId.length + 1);
    for (const c of [`approval:${idPart}`, `incident:${idPart}`, `sec:${idPart}`, `review:${idPart}`]) {
      const n = nodes.get(c);
      if (n) { n.findingIds.push(f.id); if (!n.risk || SEV_RANK[f.severity] < SEV_RANK[n.risk]) n.risk = f.severity; }
    }
  }
  const touched = new Set<string>(); edges.forEach((e) => { touched.add(e.from); touched.add(e.to); });
  const disconnected = [...nodes.keys()].filter((k) => !touched.has(k));
  return { nodes: [...nodes.values()], edges, missing, disconnected };
}

/** Shortest path (undirected) between a node and the release node, for "how does this connect to the release". */
export function pathToRelease(g: EvidenceGraph, fromId: string): { nodeIds: string[]; edgeIds: string[] } {
  const target = g.nodes.find((n) => n.kind === "release")?.id;
  if (!target || !g.nodes.some((n) => n.id === fromId)) return { nodeIds: [], edgeIds: [] };
  const prev = new Map<string, { id: string; edge: string } | null>([[fromId, null]]);
  const q = [fromId];
  while (q.length) {
    const cur = q.shift()!;
    if (cur === target) break;
    for (const e of g.edges) {
      const next = e.from === cur ? e.to : e.to === cur ? e.from : null;
      if (next && !prev.has(next)) { prev.set(next, { id: cur, edge: e.id }); q.push(next); }
    }
  }
  if (!prev.has(target)) return { nodeIds: [], edgeIds: [] };
  const nodeIds: string[] = [], edgeIds: string[] = [];
  for (let c: string | undefined = target; c; ) { nodeIds.unshift(c); const p = prev.get(c); if (!p) break; edgeIds.unshift(p.edge); c = p.id; }
  return { nodeIds, edgeIds };
}
