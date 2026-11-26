/** Remediation planning, idempotent ticket creation, confidence ledger. */
import { sortFindings } from "./engine";
import type { Assessment, AuditEntry, Evidence, EvidenceStatus, Finding, LedgerSummary, RemediationItem } from "./types";

const priorityOf = (f: Finding): RemediationItem["priority"] =>
  f.severity === "critical" || f.ruleId === "R4" ? "P0" : f.severity === "high" ? "P1" : f.severity === "medium" ? "P2" : "P3";

export const remediationKey = (releaseId: string, f: Finding) => `trustlens:${releaseId}:${f.id}`;

export function generateRemediationPlan(a: Assessment, tickets: Record<string, string> = {}, dispositions: Record<string, { state: string }> = {}): RemediationItem[] {
  return sortFindings(a.findings).map((f) => {
    const key = remediationKey(a.releaseId, f);
    const disp = dispositions[f.id]?.state;
    const status: RemediationItem["status"] = tickets[key] ? "ticketed" : disp === "dismissed" ? "dismissed" : disp === "reviewed" ? "reviewed" : "open";
    return {
      id: `rem:${f.id}`, priority: priorityOf(f), title: f.recommendedAction, whyItMatters: f.whyItMatters, action: f.recommendedAction,
      owner: f.owner, source: f.sources, evidenceIds: f.evidenceIds, findingId: f.id, key, status, relatedIssue: tickets[key],
    };
  }).sort((x, y) => x.priority.localeCompare(y.priority));
}

export interface TicketStore { tickets: Record<string, string>; audit: AuditEntry[] }
export const emptyTicketStore = (): TicketStore => ({ tickets: {}, audit: [] });

export interface CreateResult { created: boolean; issueKey: string; message: string }

/**
 * Idempotent: retrying with the same key returns the existing issue and never creates a duplicate.
 * `confirmed` MUST be true: no write happens without explicit human confirmation.
 * `create` performs the real Jira call (live) or generates a demo key (demo).
 */
export async function createRemediationIssue(
  item: RemediationItem, store: TicketStore, opts: { confirmed: boolean; actor: string; now: string; create: (item: RemediationItem) => Promise<string> },
): Promise<CreateResult> {
  if (!opts.confirmed) return { created: false, issueKey: "", message: "Confirmation required before creating a Jira issue." };
  const existing = store.tickets[item.key];
  if (existing) return { created: false, issueKey: existing, message: `Already created as ${existing}. No duplicate was made.` };
  const issueKey = await opts.create(item);
  store.tickets[item.key] = issueKey;
  store.audit.push({ at: opts.now, actor: opts.actor, action: "create-remediation-issue", target: issueKey, detail: `${item.priority} ${item.title} (finding ${item.findingId})` });
  return { created: true, issueKey, message: `Created ${issueKey}.` };
}

export function ledger(a: Assessment, sourcesLastRefresh: string): LedgerSummary {
  const counts: Record<EvidenceStatus, number> = { VERIFIED: 0, INFERRED: 0, MISSING: 0, STALE: 0, FAILED: 0, UNAVAILABLE: 0 };
  a.evidence.forEach((e) => { counts[e.status]++; });
  const bySource = new Map<string, number>();
  a.evidence.forEach((e: Evidence) => bySource.set(e.source, (bySource.get(e.source) ?? 0) + 1));
  return { counts, total: a.evidence.length, coveragePercent: a.coverage.percent, sources: [...bySource].map(([source, count]) => ({ source: source as Evidence["source"], count })), lastRefresh: sourcesLastRefresh };
}

export const STATUS_HELP: Record<EvidenceStatus, string> = {
  VERIFIED: "Confirmed directly by a connected source system.",
  INFERRED: "TrustLens connected several pieces of information. Treat as a lead, not a fact.",
  MISSING: "Evidence the release needs, but none was found.",
  STALE: "Evidence exists but is older than the freshness threshold.",
  FAILED: "A check ran and failed (build, test, scan).",
  UNAVAILABLE: "The source could not be read or has not been verified. Never treated as safe.",
};
