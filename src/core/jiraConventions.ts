/**
 * Jira-native evidence conventions (LIVE mode). Pure functions, no I/O.
 *
 * TrustLens has no Bitbucket, CI or security-scanner connector. Instead of treating that as "unknown
 * forever", teams record the same facts in Jira with a few labels, issue types and links. Everything
 * derived here is INFERRED: it says what Jira claims, not what a CI system or scanner proved.
 * Documented for users in docs/setup/JIRA_CONVENTIONS.md.
 */
import type { Approval, Issue, SecurityFinding, Severity } from "./types";

export const CONVENTION_LABELS = {
  tested: "tested",
  approved: "approved",
  noCodeChange: "no-code-change",
  releaseApproval: "release-approval",
  securityReview: "security-review",
  security: "security",
} as const;

export const CONVENTION_NOTE = "Inferred from Jira labels, issue types and links; no CI, scanner or review system was read.";

/** Priority High or Highest, or label `critical`: these changes must show test evidence. */
export function needsTestEvidence(i: Issue): boolean {
  return i.convention?.kind === "change" && !i.isSecurity && i.type !== "Epic" && (i.critical || i.priority === "High" || i.priority === "Highest");
}

const SEVERITY_BY_PRIORITY: Record<Issue["priority"], Severity> = { Highest: "critical", High: "high", Medium: "medium", Low: "low" };

/** Security-labelled issues become findings: not Done = open (FAILED), Done = resolved (INFERRED). */
export function deriveSecurityFindings(issues: Issue[]): SecurityFinding[] {
  return issues.filter((i) => i.isSecurity).map((i) => ({
    id: i.key, title: i.summary, severity: SEVERITY_BY_PRIORITY[i.priority], status: i.status === "Done" ? "resolved" : "open",
    issueKey: i.key, reviewComplete: i.convention?.approved === true, updated: i.updated,
  }));
}

/**
 * Release approvals come from issues of type Approval or labelled `release-approval` / `security-review`.
 * Approved = label `approved`, or status Done on such an issue. If the release has no approval issue at all,
 * a "Release manager" approval is reported MISSING (absence of evidence is never treated as approval).
 */
export function deriveApprovals(issues: Issue[]): Approval[] {
  if (!issues.length) return [];
  const out: Approval[] = issues.filter((i) => i.convention?.kind === "approval").map((i) => ({
    id: i.key, role: i.convention?.securityReview ? "Security reviewer" : "Release manager",
    approved: i.convention?.approved === true, by: i.assignee ?? "a Jira user (inferred from label or status)", updated: i.updated,
  }));
  if (!out.some((a) => a.role === "Release manager")) out.push({ id: "release-approval", role: "Release manager", approved: false });
  return out;
}
