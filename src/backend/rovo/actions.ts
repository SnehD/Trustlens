/**
 * Rovo action handlers for the Release Detective agent. Each is a thin wrapper over the SAME service
 * functions the Jira UI resolvers use. They return concise JSON that always carries evidence ids and
 * the data source label, and they never throw to the agent: failures become `{ok:false,error}`.
 *
 * HONESTY NOTE: the Rovo agent works only on sites where Rovo is enabled. The agent and these actions
 * are DEFINED in manifest.yml and unit-tested with mocks; they have NOT been verified live in Rovo.
 * `create_remediation_issue` is the only write: it requires `confirmed: true` AND is idempotent.
 */
import type { Evidence } from "../../core";
import { logError, toSafeError, type SafeError } from "../security/errors";
import { asObject } from "../security/validate";
import { createRemediationIssue, getAssessment, resolveReleaseInput, type Ctx } from "../service";

interface ActionContext { accountId?: string; [k: string]: unknown }
const ctxOf = (c: ActionContext | undefined): Ctx => ({ accountId: typeof c?.accountId === "string" ? c.accountId : undefined });

async function run<T>(fn: () => Promise<T>): Promise<T | SafeError> {
  try { return await fn(); } catch (e) { const s = toSafeError(e); if (s.error.code === "INTERNAL") logError("rovo-action", e); return s; }
}

const bundle = async (payload: unknown, c: Ctx) => {
  const p = asObject(payload);
  const id = await resolveReleaseInput(p.release ?? p.releaseId, c);
  return getAssessment(id, c);
};

const evRef = (e: Evidence) => ({ id: e.id, type: e.type, title: e.title, source: e.source, status: e.status, ...(e.url ? { url: e.url } : {}) });
const MAX = 50;

export const inspectRelease = (payload: unknown, context?: ActionContext) => run(async () => {
  const b = await bundle(payload, ctxOf(context));
  const { dataset: d, assessment: a } = b;
  return {
    dataSource: d.dataSource, release: { id: d.release.id, name: d.release.name, service: d.release.service, project: d.release.project, plannedDate: d.release.plannedDate || undefined },
    status: a.status, statusReasons: a.statusReasons, riskScore: a.riskScore, riskBand: a.riskBand, coverage: a.coverage,
    unavailableSources: d.unavailable ?? [], notConfiguredSources: d.notConfigured ?? [],
    evidenceMode: d.jiraNative ? "Jira-native: tests, security and approvals are INFERRED from Jira labels, issue types and links (no CI, scanner or Bitbucket read)." : undefined,
    note: "A passing pipeline alone does not make a release safe. UNKNOWN means required data could not be read.",
  };
});

export const analyzeReleaseRisk = (payload: unknown, context?: ActionContext) => run(async () => {
  const { dataset: d, assessment: a } = await bundle(payload, ctxOf(context));
  return {
    dataSource: d.dataSource, status: a.status, riskScore: a.riskScore, riskBand: a.riskBand,
    findings: a.activeFindings.slice(0, MAX).map((f) => ({ id: f.id, severity: f.severity, title: f.title, verification: f.verification, evidenceIds: f.evidenceIds, whyItMatters: f.whyItMatters })),
    decisionNote: "TrustLens informs the decision; a human decides whether to deploy.",
  };
});

export const getReleaseEvidence = (payload: unknown, context?: ActionContext) => run(async () => {
  const { dataset: d, assessment: a, ledger } = await bundle(payload, ctxOf(context));
  return { dataSource: d.dataSource, counts: ledger.counts, coveragePercent: ledger.coveragePercent, evidence: a.evidence.slice(0, MAX).map(evRef), truncated: a.evidence.length > MAX };
});

export const inspectLinkedJiraIssues = (payload: unknown, context?: ActionContext) => run(async () => {
  const { dataset: d } = await bundle(payload, ctxOf(context));
  return {
    dataSource: d.dataSource, unavailableSources: d.unavailable ?? [],
    issues: d.issues.slice(0, MAX).map((i) => ({ key: i.key, summary: i.summary, status: i.status, priority: i.priority, critical: i.critical, assignee: i.assignee, blockedBy: i.blockedBy, linkedPullRequests: i.prIds.length, evidenceId: `ev:issue:${i.key}` })),
    truncated: d.issues.length > MAX,
  };
});

export const inspectPullRequests = (payload: unknown, context?: ActionContext) => run(async () => {
  const { dataset: d, assessment: a } = await bundle(payload, ctxOf(context));
  const bbUnavailable = (d.unavailable ?? []).includes("bitbucket") || (d.notConfigured ?? []).includes("bitbucket");
  return {
    dataSource: d.dataSource,
    pullRequests: d.pullRequests.slice(0, MAX).map((p) => ({ id: p.id, title: p.title, merged: p.merged, approvals: `${p.reviewers.filter((r) => r.approved).length}/${p.requiredApprovals}`, touchesCriticalModule: p.touchesCriticalModule, evidenceId: `ev:pr:${p.id}` })),
    issuesWithoutPullRequest: d.issues.filter((i) => !i.isSecurity && i.type !== "Epic" && i.prIds.length === 0 && (!i.convention || (i.convention.kind === "change" && !i.convention.noCodeChange))).map((i) => i.key),
    relatedFindings: a.activeFindings.filter((f) => f.ruleId === "R1" || f.ruleId === "R2").map((f) => ({ id: f.id, evidenceIds: f.evidenceIds })),
    limitation: bbUnavailable ? "Pull request details (reviews, merge state) are UNAVAILABLE: Bitbucket is not connected. Only Jira remote links are read." : undefined,
  };
});

export const findMissingEvidence = (payload: unknown, context?: ActionContext) => run(async () => {
  const { dataset: d, assessment: a, graph } = await bundle(payload, ctxOf(context));
  return {
    dataSource: d.dataSource,
    missing: a.evidence.filter((e) => e.status !== "VERIFIED" && e.status !== "INFERRED").slice(0, MAX).map(evRef),
    missingLinks: graph.missing.slice(0, MAX).map((m) => ({ id: m.id, from: m.from, expected: m.expected, message: m.message })),
    unreadableSources: d.unavailable ?? [],
  };
});

export const investigateRelatedIncidents = (payload: unknown, context?: ActionContext) => run(async () => {
  const { dataset: d, assessment: a } = await bundle(payload, ctxOf(context));
  return {
    dataSource: d.dataSource,
    incidents: d.incidents.slice(0, MAX).map((i) => ({ id: i.id, title: i.title, module: i.module, occurred: i.occurred, correctiveActionDone: i.correctiveActionDone, evidenceId: `ev:incident:${i.id}` })),
    relatedFindings: a.activeFindings.filter((f) => f.evidenceIds.some((e) => e.startsWith("ev:incident:"))).map((f) => ({ id: f.id, title: f.title, evidenceIds: f.evidenceIds })),
    convention: d.dataSource === "LIVE" ? "Live incidents are Jira issues labelled `incident` created in the last 90 days." : undefined,
  };
});

export const generateRemediationPlan = (payload: unknown, context?: ActionContext) => run(async () => {
  const { dataset: d, plan } = await bundle(payload, ctxOf(context));
  return {
    dataSource: d.dataSource,
    plan: plan.slice(0, MAX).map((p) => ({ findingId: p.findingId, priority: p.priority, action: p.action, owner: p.owner, status: p.status, existingIssue: p.relatedIssue, evidenceIds: p.evidenceIds })),
    note: "Nothing has been created. Ask the user to confirm before calling create_remediation_issue.",
  };
});

/** Requires `confirmed: true`. Idempotent per release+finding. */
export const createRemediationIssueAction = (payload: unknown, context?: ActionContext) => run(async () => {
  const p = asObject(payload);
  const c = ctxOf(context);
  if (p.confirmed !== true) {
    // No lookups, no writes: the agent must first show the plan and obtain explicit user confirmation.
    return { created: false, issueKey: "", confirmationRequired: true, message: "Confirmation required. Ask the user to confirm creating this Jira issue, then call again with confirmed=true. Nothing was created." };
  }
  const releaseId = await resolveReleaseInput(p.release ?? p.releaseId, c);
  return createRemediationIssue({ releaseId, findingId: p.findingId, confirmed: p.confirmed }, c);
});
