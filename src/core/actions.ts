/**
 * Pure state transitions used by Demo Mode controls ("Add test evidence", "Complete approval", ...).
 * Each returns a NEW dataset so the risk score changes only because the underlying data changed.
 */
import type { Dataset, Finding, TestRecord } from "./types";

export type DemoAction =
  | { type: "add-test-evidence"; prId: string }
  | { type: "complete-approval"; approvalId: string }
  | { type: "approve-pr-review"; prId: string }
  | { type: "link-pr"; issueKey: string }
  | { type: "resolve-security-finding"; findingId: string }
  | { type: "complete-security-review"; issueKey: string }
  | { type: "add-rollback-doc"; service: string }
  | { type: "verify-rollback-doc"; docId: string }
  | { type: "verify-dependency"; dependencyId: string }
  | { type: "confirm-corrective-action"; incidentId: string }
  | { type: "refresh-evidence" };

export function describeAction(a: DemoAction): string {
  switch (a.type) {
    case "add-test-evidence": return `Added a passing regression test to ${a.prId}`;
    case "complete-approval": return `Recorded approval ${a.approvalId}`;
    case "approve-pr-review": return `Recorded the missing review approval on ${a.prId}`;
    case "link-pr": return `Linked a reviewed, tested pull request to ${a.issueKey}`;
    case "resolve-security-finding": return `Marked security finding ${a.findingId} resolved`;
    case "complete-security-review": return `Completed security review ${a.issueKey}`;
    case "add-rollback-doc": return `Added and verified a rollback procedure for ${a.service}`;
    case "verify-rollback-doc": return `Verified rollback document ${a.docId}`;
    case "verify-dependency": return `Verified dependency ${a.dependencyId}`;
    case "confirm-corrective-action": return `Confirmed corrective action for ${a.incidentId}`;
    case "refresh-evidence": return "Refreshed stale evidence";
  }
}

export function applyAction(d: Dataset, a: DemoAction): Dataset {
  const n = structuredClone(d);
  const now = n.now;
  switch (a.type) {
    case "add-test-evidence": {
      const pr = n.pullRequests.find((p) => p.id === a.prId);
      if (!pr) return n;
      const t: TestRecord = { id: `T-NEW-${n.tests.length + 1}`, title: `${pr.issueKeys.join("/")} regression suite`, kind: "regression", status: "passed", issueKeys: pr.issueKeys, prIds: [pr.id], finished: now };
      n.tests.push(t);
      return n;
    }
    case "complete-approval": {
      const ap = n.approvals.find((x) => x.id === a.approvalId);
      if (ap) { ap.approved = true; ap.by = `${ap.role} (demo)`; ap.updated = now; }
      return n;
    }
    case "approve-pr-review": {
      const pr = n.pullRequests.find((p) => p.id === a.prId);
      if (pr) { pr.reviewers = pr.reviewers.map((r) => ({ ...r, approved: true })); pr.updated = now; }
      return n;
    }
    case "link-pr": {
      const issue = n.issues.find((i) => i.key === a.issueKey);
      if (!issue) return n;
      const id = `PR-NEW-${n.pullRequests.length + 1}`;
      n.pullRequests.push({ id, title: `Implements ${issue.key}`, repo: "demo-repo", service: n.release.service, issueKeys: [issue.key], merged: true, requiredApprovals: 1, reviewers: [{ name: "Demo reviewer", approved: true }], filesChanged: [`src/${issue.component}/index.ts`], touchesCriticalModule: false, commitShas: [`new${n.pullRequests.length}f00d`], updated: now });
      issue.prIds.push(id);
      n.tests.push({ id: `T-NEW-${n.tests.length + 1}`, title: `${issue.key} unit suite`, kind: "unit", status: "passed", issueKeys: [issue.key], prIds: [id], finished: now });
      return n;
    }
    case "resolve-security-finding": {
      const f = n.securityFindings.find((x) => x.id === a.findingId);
      if (f) { f.status = "resolved"; f.reviewComplete = true; f.updated = now; }
      return n;
    }
    case "complete-security-review": {
      const i = n.issues.find((x) => x.key === a.issueKey);
      if (i) { i.status = "Done"; i.updated = now; }
      return n;
    }
    case "add-rollback-doc": {
      n.docs.push({ id: `DOC-RB-NEW-${n.docs.length + 1}`, title: `${a.service} rollback procedure`, kind: "rollback", service: a.service, verified: true, updated: now });
      return n;
    }
    case "verify-rollback-doc": {
      const doc = n.docs.find((x) => x.id === a.docId);
      if (doc) { doc.verified = true; doc.updated = now; }
      return n;
    }
    case "verify-dependency": {
      const dep = n.dependencies.find((x) => x.id === a.dependencyId);
      if (dep) { dep.status = "ready"; dep.updated = now; }
      return n;
    }
    case "confirm-corrective-action": {
      const inc = n.incidents.find((x) => x.id === a.incidentId);
      if (inc) inc.correctiveActionDone = true;
      return n;
    }
    case "refresh-evidence": {
      const th = 14 * 86400000;
      const stale = (ts?: string) => ts && Date.parse(now) - Date.parse(ts) > th;
      n.docs.forEach((x) => { if (stale(x.updated)) x.updated = now; });
      n.builds.forEach((x) => { if (stale(x.finished)) x.finished = now; });
      n.tests.forEach((x) => { if (stale(x.finished)) x.finished = now; });
      n.approvals.forEach((x) => { if (x.approved && stale(x.updated)) x.updated = now; });
      return n;
    }
  }
}

/** The single concrete data change that would resolve a finding, or null if it resolves indirectly (e.g. R7). */
export function actionForFinding(d: Dataset, f: Finding): DemoAction | null {
  const id = f.id.slice(f.ruleId.length + 1);
  switch (f.ruleId) {
    case "R1": return { type: "link-pr", issueKey: id };
    case "R2": return { type: "approve-pr-review", prId: id };
    case "R3": return d.tests.some((t) => t.prIds.includes(id) && t.status === "failed") ? null : { type: "add-test-evidence", prId: id };
    case "R4": return d.securityFindings.some((x) => x.id === id) ? { type: "resolve-security-finding", findingId: id } : { type: "complete-security-review", issueKey: id };
    case "R5": return { type: "verify-dependency", dependencyId: id };
    case "R6": return d.docs.some((x) => x.id === id) ? { type: "verify-rollback-doc", docId: id } : { type: "add-rollback-doc", service: id };
    case "R8": return { type: "confirm-corrective-action", incidentId: id };
    case "R9": return { type: "complete-approval", approvalId: id };
    case "R10": return { type: "refresh-evidence" };
    default: return null;
  }
}
