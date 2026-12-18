/**
 * Deterministic evidence + risk engine. No LLM is involved in detection or scoring.
 * Aggregation: risk = 100 * (1 - exp(-sum(weights) / K)). It is monotonic, bounded below 100,
 * has diminishing returns (no score inflation from many small findings) and is easy to explain.
 */
import type {
  Assessment, Confidence, Dataset, Evidence, EvidenceStatus, Finding, FindingDisposition, Issue, ReleaseStatus,
  RiskBand, RuleConfig, RuleDefinition, Severity,
} from "./types";
import { CONVENTION_NOTE, needsTestEvidence } from "./jiraConventions";

export const SCORE_SCALE_K = 150;

export const DEFAULT_CONFIG: RuleConfig = {
  freshnessThresholdDays: 14,
  severityWeights: { critical: 30, high: 20, medium: 10, low: 5 },
  enabled: {},
};

const MS_DAY = 86400000;
export const ageDays = (now: string, ts?: string) => (ts ? Math.floor((Date.parse(now) - Date.parse(ts)) / MS_DAY) : undefined);
const isStale = (d: Dataset, cfg: RuleConfig, ts?: string) => {
  const a = ageDays(d.now, ts);
  return a !== undefined && a > cfg.freshnessThresholdDays;
};

/* ---------- stable evidence ids (findings reference these) ---------- */
export const EV = {
  issue: (k: string) => `ev:issue:${k}`,
  link: (k: string) => `ev:link:${k}`,
  pr: (id: string) => `ev:pr:${id}`,
  review: (id: string) => `ev:review:${id}`,
  commit: (sha: string) => `ev:commit:${sha}`,
  build: (id: string) => `ev:build:${id}`,
  test: (id: string) => `ev:test:${id}`,
  regression: (id: string) => `ev:regression:${id}`,
  sec: (id: string) => `ev:sec:${id}`,
  secReview: (id: string) => `ev:secreview:${id}`,
  incident: (id: string) => `ev:incident:${id}`,
  doc: (id: string) => `ev:doc:${id}`,
  rollback: (service: string) => `ev:rollback:${service}`,
  dep: (id: string) => `ev:dep:${id}`,
  approval: (id: string) => `ev:approval:${id}`,
  teamwork: (project: string) => `ev:tg:${project}`,
};

const REGRESSION_KINDS = new Set(["regression", "integration", "e2e"]);

function prNeedsRegression(d: Dataset, prId: string) {
  const pr = d.pullRequests.find((p) => p.id === prId);
  if (!pr) return false;
  const issues = d.issues.filter((i) => pr.issueKeys.includes(i.key));
  return pr.touchesCriticalModule || issues.some((i) => i.critical);
}
function prHasRegression(d: Dataset, prId: string) {
  return d.tests.some((t) => t.prIds.includes(prId) && REGRESSION_KINDS.has(t.kind) && t.status === "passed");
}
function reviewGap(pr: Dataset["pullRequests"][number]) {
  return pr.reviewers.filter((r) => r.approved).length < pr.requiredApprovals;
}
const mergedPrs = (d: Dataset) => d.pullRequests.filter((p) => p.merged);
/** Jira-native mode: test, approval and "declared no code change" issues are not expected to have a pull request. */
const expectsPullRequest = (i: Issue) => !i.isSecurity && i.type !== "Epic" && (!i.convention || (i.convention.kind === "change" && !i.convention.noCodeChange));
const sev = (cond: boolean, a: Severity, b: Severity): Severity => (cond ? a : b);

function mk(f: Omit<Finding, "id"> & { affectedId: string }): Finding {
  const { affectedId, ...rest } = f;
  return { id: `${f.ruleId}:${affectedId}`, ...rest };
}

/* ---------- the 10 rules ---------- */
export const RULES: RuleDefinition[] = [
  {
    id: "R1", name: "Unlinked work", severity: "medium",
    description: "A release issue has no pull request linked to it, so the work cannot be traced to code.",
    detection: "Issue is not a security review/epic, and has no linked PR.",
    requiredEvidence: ["Jira dev-panel / issue link to a pull request"],
    remediation: "Link the implementing pull request to the Jira issue or confirm no code change was needed.",
    sources: ["jira", "bitbucket"],
    evaluate: (d) => d.issues.filter((i) => expectsPullRequest(i) && i.prIds.length === 0).map((i) => mk({
      ruleId: "R1", ruleName: "Unlinked work", affectedId: i.key,
      title: `${i.key} is marked ${i.status} but has no linked code change`,
      severity: sev(i.critical, "high", "medium"), verification: "MISSING", confidence: "high",
      explanation: `${i.key} ("${i.summary}") is part of this release, but Jira shows no pull request linked to it.`,
      whyItMatters: "Work that cannot be traced to a change may be missing from the build, or shipped without review.",
      evidenceIds: [EV.link(i.key), EV.issue(i.key)], affected: [{ kind: "issue", id: i.key }],
      recommendedAction: `Link the pull request that implements ${i.key}, or document why no code change exists.`,
      owner: i.assignee ?? "Issue assignee", sources: ["jira"], trigger: `${i.key}.prIds = []`,
    })),
  },
  {
    id: "R2", name: "Review gaps", severity: "medium",
    description: "A merged pull request lacks the required approvals.",
    detection: "Merged PR has fewer approving reviewers than requiredApprovals.",
    requiredEvidence: ["Bitbucket pull request approval state"],
    remediation: "Obtain the missing review approval and record it on the pull request.",
    sources: ["bitbucket"],
    evaluate: (d) => mergedPrs(d).filter(reviewGap).map((p) => {
      const got = p.reviewers.filter((r) => r.approved).length;
      const pending = p.reviewers.filter((r) => !r.approved).map((r) => r.name).join(", ") || "a reviewer";
      return mk({
        ruleId: "R2", ruleName: "Review gaps", affectedId: p.id,
        title: `${p.id} merged with ${got} of ${p.requiredApprovals} required approvals`,
        severity: sev(p.touchesCriticalModule, "high", "medium"), verification: "MISSING", confidence: "high",
        explanation: `${p.id} ("${p.title}") has ${got} approving review(s) but ${p.requiredApprovals} are required. Pending: ${pending}.`,
        whyItMatters: p.touchesCriticalModule ? "This pull request changes a critical module, so the missing review is high impact." : "Unreviewed changes are a common source of production defects.",
        evidenceIds: [EV.review(p.id), EV.pr(p.id)], affected: [{ kind: "pull-request", id: p.id }],
        recommendedAction: `Get approval from ${pending} on ${p.id}.`, owner: "Reviewer", sources: ["bitbucket"],
        trigger: `${p.id}.approvals ${got}/${p.requiredApprovals}`,
      });
    }),
  },
  {
    id: "R3", name: "Testing gaps", severity: "medium",
    description: "Testing evidence is missing, incomplete or failed for a change.",
    detection: "Merged PR has failed tests, no tests, or (for critical changes) no passing regression/integration test.",
    requiredEvidence: ["CI test report linked to the pull request"],
    remediation: "Add or run the missing regression test and link its result.",
    sources: ["ci", "bitbucket"],
    evaluate: (d) => {
      const out: Finding[] = [];
      for (const p of mergedPrs(d)) {
        const tests = d.tests.filter((t) => t.prIds.includes(p.id));
        const failed = tests.filter((t) => t.status === "failed");
        const issueLabel = p.issueKeys.join(", ");
        if (failed.length) {
          out.push(mk({
            ruleId: "R3", ruleName: "Testing gaps", affectedId: p.id, title: `${failed.length} failing test(s) on ${p.id}`,
            severity: "critical", verification: "FAILED", confidence: "high",
            explanation: `Failing: ${failed.map((t) => t.title).join(", ")}.`, whyItMatters: "A merged change has failing tests.",
            evidenceIds: failed.map((t) => EV.test(t.id)), affected: [{ kind: "pull-request", id: p.id }],
            recommendedAction: "Fix or revert the failing tests before release.", owner: "Developer", sources: ["ci"], trigger: `tests failed: ${failed.length}`,
          }));
        } else if (prNeedsRegression(d, p.id) && !prHasRegression(d, p.id)) {
          out.push(mk({
            ruleId: "R3", ruleName: "Testing gaps", affectedId: p.id,
            title: `No regression test evidence for ${issueLabel} (${p.id})`,
            severity: "high", verification: "MISSING", confidence: "high",
            explanation: `${p.id} changes ${p.touchesCriticalModule ? "a critical module" : "a critical issue"}, but only ${tests.length ? tests.map((t) => t.kind).join("/") + " tests are linked" : "no tests are linked"}. No passing regression or integration test is linked.`,
            whyItMatters: "Critical changes without regression coverage can reintroduce past defects while the pipeline stays green.",
            evidenceIds: [EV.regression(p.id), EV.pr(p.id)], affected: [{ kind: "pull-request", id: p.id }, ...p.issueKeys.map((k) => ({ kind: "issue" as const, id: k }))],
            recommendedAction: `Add or link a passing regression test for ${issueLabel}.`, owner: "Developer", sources: ["ci", "bitbucket"],
            trigger: `${p.id}: regression tests = 0`,
          }));
        } else if (!tests.length) {
          out.push(mk({
            ruleId: "R3", ruleName: "Testing gaps", affectedId: p.id, title: `No test evidence for ${p.id}`,
            severity: "medium", verification: "MISSING", confidence: "high",
            explanation: `${p.id} has no linked test results.`, whyItMatters: "Untested changes ship without proof they work.",
            evidenceIds: [EV.regression(p.id), EV.pr(p.id)], affected: [{ kind: "pull-request", id: p.id }],
            recommendedAction: `Add test coverage for ${issueLabel} and link the run.`, owner: "Developer", sources: ["ci"], trigger: `${p.id}: tests = 0`,
          }));
        }
      }
      if (d.jiraNative) {
        for (const i of d.issues.filter((x) => needsTestEvidence(x) && !x.convention?.tested)) {
          out.push(mk({
            ruleId: "R3", ruleName: "Testing gaps", affectedId: i.key, title: `No test evidence for ${i.key} (${i.priority} priority)`,
            severity: sev(i.critical, "high", "medium"), verification: "MISSING", confidence: "medium",
            explanation: `${i.key} ("${i.summary}") is ${i.priority} priority, but Jira shows no linked Test issue that is Done and no "tested" label.`,
            whyItMatters: "High-priority changes without recorded test evidence can reach production untested while the pipeline stays green.",
            evidenceIds: [EV.regression(i.key), EV.issue(i.key)], affected: [{ kind: "issue", id: i.key }],
            recommendedAction: `Link a Test issue to ${i.key} and move it to Done, or add the label "tested" once testing is complete.`,
            owner: i.assignee ?? "Developer", sources: ["jira"], trigger: `${i.key}: label tested = false, linked Done Test issues = 0`,
          }));
        }
      }
      return out;
    },
  },
  {
    id: "R4", name: "Security findings", severity: "high",
    description: "A security finding is unresolved, or a linked security review is incomplete.",
    detection: "Open security finding; or security issue that is not Done.",
    requiredEvidence: ["Security scan result", "Completed security review"],
    remediation: "Fix the finding, then complete and record the security review.",
    sources: ["security-scan", "jira"],
    evaluate: (d) => {
      const out: Finding[] = [];
      for (const f of d.securityFindings.filter((x) => x.status === "open")) {
        out.push(mk({
          ruleId: "R4", ruleName: "Security findings", affectedId: f.id, title: `Unresolved ${f.severity} security finding: ${f.title}`,
          severity: f.severity, verification: "FAILED", confidence: "high",
          explanation: `${f.id} is open on ${f.issueKey}${f.reviewComplete ? "" : " and its security review is not complete"}.`,
          whyItMatters: "Shipping with an unresolved security finding exposes users and may breach policy.",
          evidenceIds: [EV.sec(f.id), EV.issue(f.issueKey)], affected: [{ kind: "issue", id: f.issueKey }],
          recommendedAction: `Fix ${f.id} (${f.title}) and mark the finding resolved.`, owner: "Security team", sources: d.jiraNative ? ["jira"] : ["security-scan", "jira"], trigger: `${f.id}.status = open`,
        }));
      }
      // Jira-native mode already reports each security-labelled issue as a finding above; do not count it twice.
      for (const i of d.issues.filter((x) => x.isSecurity && x.status !== "Done" && !(d.jiraNative && d.securityFindings.some((f) => f.issueKey === x.key)))) {
        out.push(mk({
          ruleId: "R4", ruleName: "Security findings", affectedId: i.key, title: `Security review ${i.key} is not complete`,
          severity: i.critical ? "high" : "medium", verification: "MISSING", confidence: "high",
          explanation: `${i.key} ("${i.summary}") is ${i.status}.`, whyItMatters: "The release changes security-sensitive code without a finished review.",
          evidenceIds: [EV.secReview(i.key), EV.issue(i.key)], affected: [{ kind: "issue", id: i.key }],
          recommendedAction: `Complete the security review ${i.key}.`, owner: i.assignee ?? "Security team", sources: ["jira"], trigger: `${i.key}.status = ${i.status}`,
        }));
      }
      return out;
    },
  },
  {
    id: "R5", name: "Dependency risk", severity: "medium",
    description: "A dependency is blocked or has not been verified.",
    detection: "Dependency status is blocked/unverified.",
    requiredEvidence: ["Dependency owner confirmation"],
    remediation: "Ask the owning team to verify readiness and record it.",
    sources: ["jira", "teamwork-graph"],
    evaluate: (d) => d.dependencies.filter((x) => x.status !== "ready").map((x) => mk({
      ruleId: "R5", ruleName: "Dependency risk", affectedId: x.id, title: `Dependency "${x.name}" is ${x.status === "blocked" ? "blocked" : "not verified"}`,
      severity: x.status === "blocked" ? "high" : "medium", verification: x.status === "blocked" ? "FAILED" : "UNAVAILABLE", confidence: "medium",
      explanation: `${x.name} is owned by ${x.ownerTeam}${x.issueKey ? ` and tracked in ${x.issueKey}` : ""}. Readiness has not been confirmed.`,
      whyItMatters: "A release that depends on unfinished work can fail at runtime even if its own tests pass.",
      evidenceIds: [EV.dep(x.id)], affected: [{ kind: "dependency", id: x.id }],
      recommendedAction: `Ask ${x.ownerTeam} to verify ${x.name} and record the result.`, owner: `${x.ownerTeam} lead`, sources: ["jira"], trigger: `${x.id}.status = ${x.status}`,
    })),
  },
  {
    id: "R6", name: "Rollback readiness", severity: "high",
    description: "Rollback documentation is missing or unverified.",
    detection: "No rollback document for the service, or document is unverified.",
    requiredEvidence: ["Confluence rollback procedure"],
    remediation: "Write and verify the rollback procedure.",
    sources: ["confluence"],
    evaluate: (d) => {
      const docs = d.docs.filter((x) => x.kind === "rollback" && x.service === d.release.service);
      if (!docs.length) {
        return [mk({
          ruleId: "R6", ruleName: "Rollback readiness", affectedId: d.release.service, title: `No rollback documentation for ${d.release.service}`,
          severity: "high", verification: "MISSING", confidence: "high",
          explanation: `No rollback procedure was found for ${d.release.service}.`, whyItMatters: "Without a documented rollback, a failed deployment takes longer to recover.",
          evidenceIds: [EV.rollback(d.release.service)], affected: [{ kind: "service", id: d.release.service }],
          recommendedAction: `Document and verify the rollback procedure for ${d.release.service}.`, owner: "DevOps", sources: ["confluence"], trigger: "rollback docs = 0",
        })];
      }
      return docs.filter((x) => !x.verified).map((x) => mk({
        ruleId: "R6", ruleName: "Rollback readiness", affectedId: x.id, title: `Rollback procedure "${x.title}" is unverified`,
        severity: "medium", verification: "INFERRED", confidence: "medium", explanation: `${x.title} exists but nobody has verified it.`,
        whyItMatters: "An unverified rollback may not work under pressure.", evidenceIds: [EV.doc(x.id)], affected: [{ kind: "service", id: x.service }],
        recommendedAction: "Run a rollback rehearsal and mark the procedure verified.", owner: "DevOps", sources: ["confluence"], trigger: `${x.id}.verified = false`,
      }));
    },
  },
  {
    id: "R7", name: "Change impact", severity: "medium",
    description: "A high-impact change lacks a safeguard (regression test, review or security closure).",
    detection: "Merged PR touches a critical module AND (no regression test OR review gap OR open security finding on its issue).",
    requiredEvidence: ["Critical-path classification (inferred from files changed)"],
    remediation: "Close the missing safeguard on the high-impact change.",
    sources: ["bitbucket"],
    evaluate: (d) => mergedPrs(d).filter((p) => p.touchesCriticalModule).flatMap((p) => {
      const reasons: string[] = [];
      if (!prHasRegression(d, p.id)) reasons.push("no passing regression test");
      if (reviewGap(p)) reasons.push("incomplete review");
      if (d.securityFindings.some((f) => f.status === "open" && p.issueKeys.includes(f.issueKey))) reasons.push("open security finding");
      if (!reasons.length) return [];
      return [mk({
        ruleId: "R7", ruleName: "Change impact", affectedId: p.id, title: `High-impact change in ${p.filesChanged[0]} has ${reasons.join(" and ")}`,
        severity: "medium", verification: "INFERRED", confidence: "medium",
        explanation: `${p.id} touches ${p.filesChanged.join(", ")}, which is classified as critical from the file path. Safeguards missing: ${reasons.join(", ")}.`,
        whyItMatters: "Criticality is inferred from paths, so treat this as a prompt to look closer, not as a verified fact.",
        evidenceIds: [EV.pr(p.id)], affected: [{ kind: "pull-request", id: p.id }, { kind: "component", id: p.filesChanged[0] }],
        recommendedAction: `Close the open safeguards on ${p.id}.`, owner: "Tech lead", sources: ["bitbucket"], trigger: `${p.id}: critical=true; ${reasons.join(", ")}`,
      })];
    }),
  },
  {
    id: "R8", name: "Incident history", severity: "high",
    description: "A previous incident affected the same module as this release and its corrective action is not confirmed.",
    detection: "Incident module path matches a changed file and correctiveActionDone = false.",
    requiredEvidence: ["Incident record with corrective action status"],
    remediation: "Review the incident and confirm its corrective action.",
    sources: ["jira"],
    evaluate: (d) => d.incidents.filter((i) => !i.correctiveActionDone).flatMap((i) => {
      const prs = mergedPrs(d).filter((p) => p.filesChanged.some((f) => f.startsWith(i.module)));
      if (!prs.length) return [];
      return [mk({
        ruleId: "R8", ruleName: "Incident history", affectedId: i.id, title: `Related incident ${i.id} touched the module changed in ${prs.map((p) => p.id).join(", ")}`,
        severity: "high", verification: "INFERRED", confidence: "medium",
        explanation: `${i.id} ("${i.title}") affected ${i.module}. This release changes files in that module, and the incident's corrective action is not confirmed.`,
        whyItMatters: "Repeat incidents often come from the same code area. The match is inferred from file paths.",
        evidenceIds: [EV.incident(i.id), ...prs.map((p) => EV.pr(p.id))], affected: [{ kind: "service", id: i.service }, ...prs.map((p) => ({ kind: "pull-request" as const, id: p.id }))],
        recommendedAction: `Review ${i.id} and confirm its corrective action is in place.`, owner: "Service owner", sources: ["jira", "bitbucket"], trigger: `${i.id}.module ∩ ${prs.map((p) => p.id).join(",")}`,
      })];
    }),
  },
  {
    id: "R9", name: "Approval gaps", severity: "medium",
    description: "A required release approval has not been given.",
    detection: "Approval record not approved.",
    requiredEvidence: ["Release approval from each required role"],
    remediation: "Obtain the approval and record it.",
    sources: ["jira"],
    evaluate: (d) => d.approvals.filter((a) => !a.approved).map((a) => mk({
      ruleId: "R9", ruleName: "Approval gaps", affectedId: a.id, title: `${a.role} approval is missing`,
      severity: sev(/security/i.test(a.role), "high", "medium"), verification: "MISSING", confidence: "high",
      explanation: `The ${a.role} has not approved this release.`, whyItMatters: "Releasing without a required approval bypasses your own release policy.",
      evidenceIds: [EV.approval(a.id)], affected: [{ kind: "release", id: d.release.id }],
      recommendedAction: `Request approval from the ${a.role}.`, owner: a.role, sources: ["jira"], trigger: `${a.id}.approved = false`,
    })),
  },
  {
    id: "R10", name: "Stale evidence", severity: "low",
    description: "Evidence exists but is older than the freshness threshold.",
    detection: "Timestamp older than freshnessThresholdDays.",
    requiredEvidence: ["Evidence refreshed within the freshness window"],
    remediation: "Refresh the evidence (re-run the check or re-review the document).",
    sources: ["ci", "confluence", "jira"],
    evaluate: (d, cfg) => {
      const out: Finding[] = [];
      const push = (id: string, title: string, ts: string | undefined, evId: string, high: boolean, owner: string, src: Finding["sources"]) => {
        if (!isStale(d, cfg, ts)) return;
        out.push(mk({
          ruleId: "R10", ruleName: "Stale evidence", affectedId: id, title: `${title} is ${ageDays(d.now, ts)} days old`,
          severity: high ? "medium" : "low", verification: "STALE", confidence: "high",
          explanation: `Last updated ${ageDays(d.now, ts)} days ago; threshold is ${cfg.freshnessThresholdDays} days.`,
          whyItMatters: "Old evidence may no longer describe the code being released.", evidenceIds: [evId], affected: [{ kind: "release", id: d.release.id }],
          recommendedAction: `Refresh ${title}.`, owner, sources: src, trigger: `age ${ageDays(d.now, ts)}d > ${cfg.freshnessThresholdDays}d`,
        }));
      };
      d.docs.filter((x) => x.service === d.release.service).forEach((x) => push(x.id, `"${x.title}"`, x.updated, EV.doc(x.id), x.kind !== "adr", "DevOps", ["confluence"]));
      d.builds.forEach((x) => push(x.id, `Build ${x.id}`, x.finished, EV.build(x.id), false, "Developer", ["ci"]));
      d.tests.forEach((x) => push(x.id, `Test run ${x.id}`, x.finished, EV.test(x.id), false, "Developer", ["ci"]));
      d.approvals.filter((x) => x.approved).forEach((x) => push(x.id, `${x.role} approval`, x.updated, EV.approval(x.id), false, x.role, ["jira"]));
      return out;
    },
  },
];

export function evaluateRules(d: Dataset, cfg: RuleConfig = DEFAULT_CONFIG): Finding[] {
  return RULES.filter((r) => cfg.enabled[r.id] !== false).flatMap((r) => r.evaluate(d, cfg));
}

/* ---------- evidence records ---------- */
export function buildEvidence(d: Dataset, cfg: RuleConfig = DEFAULT_CONFIG): Evidence[] {
  const ev: Evidence[] = [];
  const add = (e: Omit<Evidence, "freshnessDays"> & { freshnessDays?: number }) => {
    const fd = ageDays(d.now, e.timestamp);
    let status = e.status;
    if (status === "VERIFIED" && isStale(d, cfg, e.timestamp)) status = "STALE";
    ev.push({ ...e, status, freshnessDays: fd });
  };
  const demoNote = d.dataSource === "DEMO" ? " (demo record)" : "";
  for (const i of d.issues) {
    add({ id: EV.issue(i.key), type: "jira-issue", title: `${i.key} ${i.summary}`, source: "jira", timestamp: i.updated, status: "VERIFIED", related: [...i.prIds.map(EV.pr)], summary: `${i.type}, ${i.priority} priority, ${i.status}${demoNote}`, confidence: "high" });
    if (expectsPullRequest(i) || (i.convention?.kind === "change" && i.convention.noCodeChange && !i.isSecurity && i.type !== "Epic")) {
      const declared = !i.prIds.length && i.convention?.noCodeChange === true;
      add({ id: EV.link(i.key), type: "pull-request", title: i.prIds.length ? `${i.key} linked to ${i.prIds.join(", ")}` : declared ? `${i.key} declared as having no code change` : `No pull request linked to ${i.key}`, source: "jira", timestamp: i.updated, status: i.prIds.length ? "VERIFIED" : declared ? "INFERRED" : "MISSING", related: [EV.issue(i.key), ...i.prIds.map(EV.pr)], summary: i.prIds.length ? "Issue is traceable to code." : declared ? `Label "no-code-change" declares that there is nothing to link. ${CONVENTION_NOTE}` : "Expected a linked pull request but found none.", confidence: declared ? "medium" : "high", essential: true });
    }
    if (d.jiraNative && i.convention?.kind === "change" && (needsTestEvidence(i) || i.convention.tested) && !i.isSecurity && i.type !== "Epic") {
      const tested = i.convention.tested;
      add({ id: EV.regression(i.key), type: "test-result", title: `Test evidence for ${i.key}`, source: "jira", timestamp: i.updated, status: tested ? "INFERRED" : "MISSING", related: [EV.issue(i.key)], summary: tested ? `Marked tested in Jira (label "tested" or a linked Done Test issue). ${CONVENTION_NOTE}` : "No linked Done Test issue and no \"tested\" label.", confidence: tested ? "medium" : "high", essential: needsTestEvidence(i) });
    }
  }
  for (const p of d.pullRequests) {
    add({ id: EV.pr(p.id), type: "pull-request", title: `${p.id} ${p.title}`, source: "bitbucket", timestamp: p.updated, status: "VERIFIED", related: [...p.issueKeys.map(EV.issue), ...p.commitShas.map(EV.commit)], summary: `${p.merged ? "Merged" : "Open"}; files: ${p.filesChanged.join(", ")}${demoNote}`, confidence: "high" });
    if (p.merged) {
      const got = p.reviewers.filter((r) => r.approved).length;
      add({ id: EV.review(p.id), type: "approval", title: `Review approvals on ${p.id}`, source: "bitbucket", timestamp: p.updated, status: reviewGap(p) ? "MISSING" : "VERIFIED", related: [EV.pr(p.id)], summary: `${got} of ${p.requiredApprovals} required approvals`, confidence: "high", essential: true });
    }
    for (const sha of p.commitShas) add({ id: EV.commit(sha), type: "commit", title: `Commit ${sha}`, source: "bitbucket", timestamp: p.updated, status: "VERIFIED", related: [EV.pr(p.id)], summary: `Part of ${p.id}`, confidence: "high" });
    if (p.merged && (prNeedsRegression(d, p.id) || !d.tests.some((t) => t.prIds.includes(p.id)))) {
      const ok = prNeedsRegression(d, p.id) ? prHasRegression(d, p.id) : false;
      add({ id: EV.regression(p.id), type: "test-result", title: prNeedsRegression(d, p.id) ? `Regression coverage for ${p.id}` : `Test coverage for ${p.id}`, source: "ci", timestamp: undefined, status: ok ? "VERIFIED" : "MISSING", related: [EV.pr(p.id)], summary: ok ? "A passing regression/integration test is linked." : "No passing regression/integration or any test is linked.", confidence: "high", essential: true });
    }
    else if (p.merged) {
      add({ id: EV.regression(p.id), type: "test-result", title: `Test coverage for ${p.id}`, source: "ci", timestamp: undefined, status: "VERIFIED", related: [EV.pr(p.id)], summary: "Passing tests are linked.", confidence: "high", essential: true });
    }
  }
  for (const b of d.builds) add({ id: EV.build(b.id), type: "build", title: `${b.pipeline} (${b.id})`, source: "ci", timestamp: b.finished, status: b.status === "passed" ? "VERIFIED" : "FAILED", related: b.prIds.map(EV.pr), summary: `Pipeline ${b.status}. A passing pipeline alone is not release evidence${demoNote}`, confidence: "high" });
  for (const t of d.tests) add({ id: EV.test(t.id), type: "test-result", title: `${t.title} (${t.kind})`, source: "ci", timestamp: t.finished, status: t.status === "passed" ? "VERIFIED" : "FAILED", related: t.prIds.map(EV.pr), summary: `${t.kind} test ${t.status}`, confidence: "high" });
  for (const f of d.securityFindings) {
    if (d.jiraNative) {
      add({ id: EV.sec(f.id), type: "security-finding", title: `${f.id} ${f.title}`, source: "jira", timestamp: f.updated, status: f.status === "open" ? "FAILED" : "INFERRED", related: [EV.issue(f.issueKey)], summary: `${f.severity} severity, ${f.status === "open" ? "open (Jira status is not Done)" : "resolved (Jira status is Done)"}. ${CONVENTION_NOTE}`, confidence: "medium", essential: true });
      continue;
    }
    add({ id: EV.sec(f.id), type: "security-finding", title: `${f.id} ${f.title}`, source: "security-scan", timestamp: f.updated, status: f.status === "open" ? "FAILED" : "VERIFIED", related: [EV.issue(f.issueKey)], summary: `${f.severity} severity, ${f.status}${demoNote}`, confidence: "high", essential: true });
  }
  for (const i of d.issues.filter((x) => x.isSecurity && !d.jiraNative)) {
    add({ id: EV.secReview(i.key), type: "approval", title: `Security review ${i.key}`, source: "jira", timestamp: i.updated, status: i.status === "Done" ? "VERIFIED" : "MISSING", related: [EV.issue(i.key)], summary: `Review is ${i.status}`, confidence: "high", essential: true });
  }
  for (const inc of d.incidents) {
    const hit = mergedPrs(d).filter((p) => p.filesChanged.some((f) => f.startsWith(inc.module)));
    add({ id: EV.incident(inc.id), type: "incident", title: `${inc.id} ${inc.title}`, source: "jira", timestamp: inc.occurred, status: hit.length ? "INFERRED" : "VERIFIED", related: hit.map((p) => EV.pr(p.id)), summary: hit.length ? `Module ${inc.module} matches changed files (match inferred from paths).` : "No overlap with changed files.", confidence: "medium" });
  }
  for (const doc of d.docs) add({ id: EV.doc(doc.id), type: doc.kind === "rollback" ? "rollback-plan" : "documentation", title: doc.title, source: "confluence", timestamp: doc.updated, status: doc.verified ? "VERIFIED" : "INFERRED", related: [], summary: `${doc.kind}; ${doc.verified ? "verified" : "unverified"}${demoNote}`, confidence: "high", essential: doc.kind === "rollback" });
  if (!d.docs.some((x) => x.kind === "rollback" && x.service === d.release.service)) {
    add({ id: EV.rollback(d.release.service), type: "rollback-plan", title: `Rollback plan for ${d.release.service}`, source: "confluence", status: "MISSING", related: [], summary: "No rollback procedure was found.", confidence: "high", essential: true });
  }
  for (const dep of d.dependencies) add({ id: EV.dep(dep.id), type: "dependency", title: dep.name, source: "jira", timestamp: dep.updated, status: dep.status === "ready" ? "VERIFIED" : dep.status === "blocked" ? "FAILED" : "UNAVAILABLE", related: dep.issueKey ? [EV.issue(dep.issueKey)] : [], summary: `Owner ${dep.ownerTeam}; ${dep.status}`, confidence: "medium", essential: true });
  for (const a of d.approvals) {
    if (d.jiraNative) {
      add({ id: EV.approval(a.id), type: "approval", title: `${a.role} approval`, source: "jira", timestamp: a.updated, status: a.approved ? "INFERRED" : "MISSING", related: a.id === "release-approval" ? [] : [EV.issue(a.id)], summary: a.approved ? `Marked approved in Jira (label "approved" or status Done on an approval issue). ${CONVENTION_NOTE}` : a.id === "release-approval" ? "No approval issue (type Approval, or label release-approval) was found in this release." : "The approval issue is not marked approved in Jira.", confidence: a.approved ? "medium" : "high", essential: true });
      continue;
    }
    add({ id: EV.approval(a.id), type: "approval", title: `${a.role} approval`, source: "jira", timestamp: a.updated, status: a.approved ? "VERIFIED" : "MISSING", related: [], summary: a.approved ? `Approved by ${a.by}` : "Not yet approved", confidence: "high", essential: true });
  }
  if (d.teamwork) add({ id: EV.teamwork(d.teamwork.project), type: "documentation", title: `Teamwork Graph context for ${d.teamwork.project} (${d.teamwork.dataSource})`, source: "teamwork-graph", status: "INFERRED", related: [], summary: `${d.teamwork.dataSource === "DEMO" ? "DEMO DATA. " : ""}Owner ${d.teamwork.ownerTeam}; depends on ${d.teamwork.dependsOnProjects.join(", ") || "nothing"}; unresolved decisions: ${d.teamwork.decisions.filter((x) => x.status === "unresolved").map((x) => x.title).join(", ") || "none"}`, confidence: "low" });
  return ev;
}

/* ---------- scoring ---------- */
export const bandOf = (s: number): RiskBand => (s < 20 ? "Low" : s < 40 ? "Moderate" : s < 60 ? "Elevated" : s < 80 ? "High" : "Critical");

export function scoreRisk(findings: Finding[], cfg: RuleConfig = DEFAULT_CONFIG) {
  const breakdown = findings.map((f) => ({ findingId: f.id, weight: cfg.severityWeights[f.severity] }));
  const sum = breakdown.reduce((a, b) => a + b.weight, 0);
  const score = Math.round(100 * (1 - Math.exp(-sum / SCORE_SCALE_K)));
  return { score, breakdown: breakdown.map((b) => ({ ...b, contribution: sum ? Math.round((b.weight / sum) * score * 10) / 10 : 0 })) };
}

export function readiness(
  d: Dataset, active: Finding[], coveragePercent: number, jira?: { coveredPercent: number; verified: number; inferred: number },
): { status: ReleaseStatus; reasons: string[] } {
  if (d.unavailable?.length) return { status: "UNKNOWN", reasons: [`Cannot read: ${d.unavailable.join(", ")}. Unknown is never treated as safe.`] };
  if (!d.issues.length) return { status: "UNKNOWN", reasons: ["No release scope data available. Unknown is never treated as safe."] };
  const blockers = active.filter((f) => f.severity === "critical" || f.severity === "high");
  if (blockers.length) return { status: "BLOCKED", reasons: blockers.map((f) => f.title) };
  const rest = active.map((f) => f.title);
  if (rest.length) return { status: "REVIEW_REQUIRED", reasons: rest };
  if (jira) {
    if (jira.coveredPercent < 100) return { status: "REVIEW_REQUIRED", reasons: [`Evidence coverage is ${jira.coveredPercent}% (${jira.verified} verified, ${jira.inferred} inferred from Jira), not 100%.`] };
    return { status: "READY", reasons: [`All essential evidence is present: ${jira.verified} verified and ${jira.inferred} inferred from Jira labels, links and statuses. No active findings remain.`] };
  }
  if (coveragePercent < 100) return { status: "REVIEW_REQUIRED", reasons: [`Evidence coverage is ${coveragePercent}%, not 100%.`] };
  return { status: "READY", reasons: ["All essential evidence is verified and no active findings remain."] };
}

export function assess(d: Dataset, cfg: RuleConfig = DEFAULT_CONFIG, dispositions: Record<string, FindingDisposition> = {}): Assessment {
  const findings = evaluateRules(d, cfg);
  const active = findings.filter((f) => dispositions[f.id]?.state !== "dismissed");
  const evidence = buildEvidence(d, cfg);
  const essential = evidence.filter((e) => e.essential);
  const verified = essential.filter((e) => e.status === "VERIFIED").length;
  const percent = essential.length ? Math.round((verified / essential.length) * 100) : 0;
  const { score, breakdown } = scoreRisk(active, cfg);
  // Jira-native mode: essential records inferred from Jira labels/links count as "present" for readiness, but never as VERIFIED.
  const inferred = d.jiraNative ? essential.filter((e) => e.status === "INFERRED" && e.source === "jira").length : 0;
  const coveredPercent = essential.length ? Math.round(((verified + inferred) / essential.length) * 100) : 0;
  const { status, reasons } = readiness(d, active, percent, d.jiraNative ? { coveredPercent, verified, inferred } : undefined);
  return {
    releaseId: d.release.id, dataSource: d.dataSource, assessedAt: d.now, riskScore: score, riskBand: bandOf(score), status, statusReasons: reasons,
    findings, activeFindings: active, evidence,
    coverage: { verified, essential: essential.length, percent, ...(d.jiraNative ? { inferred, coveredPercent } : {}) }, scoreBreakdown: breakdown,
  };
}

export const SEVERITY_ORDER: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3 };
export const sortFindings = (f: Finding[]) => [...f].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || a.id.localeCompare(b.id));
export type { Confidence, EvidenceStatus };
