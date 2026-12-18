/**
 * Release Detective. Provider abstraction + a deterministic provider that answers ONLY from the
 * assessment (no invention). Rovo / Forge LLM / external providers are adapters that report an honest
 * capability; if unavailable the deterministic provider answers and says so.
 */
import { sortFindings } from "./engine";
import { generateRemediationPlan } from "./remediation";
import type { Assessment, Confidence, Dataset, DetectiveAnswer, EvidenceGraph, EvidenceStatus, Finding, ProviderId } from "./types";

export interface DetectiveContext { dataset: Dataset; assessment: Assessment; graph: EvidenceGraph }

export interface DetectiveProvider {
  id: ProviderId;
  name: string;
  capability(): { available: boolean; note: string };
  answer(question: string, ctx: DetectiveContext): Promise<DetectiveAnswer>;
}

export const SUGGESTED_QUESTIONS = [
  "Why is this release risky?", "Is this release ready to deploy?", "What changed in authentication?", "Which changes have no test evidence?",
  "Which critical issues are not linked to code?", "What is blocking deployment?", "Which security findings are still open?",
  "What dependencies are not ready?", "What must we fix first?", "What happened during the previous release?", "Show me the evidence behind this risk.",
];

type Intent = "risky" | "ready" | "auth" | "tests" | "unlinked" | "blocking" | "security" | "deps" | "fixfirst" | "previous" | "evidence" | "unknown";

export function classify(q: string): Intent {
  const s = q.toLowerCase();
  if (/previous|last release|last deploy/.test(s)) return "previous";
  if (/evidence behind|show.*evidence|prove|source/.test(s)) return "evidence";
  if (/fix first|must we fix|prioriti|what should we fix|fix before/.test(s)) return "fixfirst";
  if (/block/.test(s)) return "blocking";
  if (/not linked|unlinked|linked to code|backed by/.test(s)) return "unlinked";
  if (/auth|token|login|session/.test(s)) return "auth";
  if (/test/.test(s)) return "tests";
  if (/secur|vulnerab|cve/.test(s)) return "security";
  if (/depend/.test(s)) return "deps";
  if (/ready|safe|deploy|ship/.test(s)) return "ready";
  if (/risk|why/.test(s)) return "risky";
  return "unknown";
}

function refs(a: Assessment, ids: string[]) {
  const seen = new Set<string>();
  return ids.filter((i) => (seen.has(i) ? false : (seen.add(i), true)))
    .map((id) => a.evidence.find((e) => e.id === id)).filter((e): e is NonNullable<typeof e> => !!e)
    .map((e) => ({ id: e.id, title: e.title, source: e.source, status: e.status }));
}

function confidenceFor(statuses: EvidenceStatus[], hasMissing: boolean): { label: Confidence; basis: string } {
  if (!statuses.length) return { label: "low", basis: "No supporting evidence records were found for this question." };
  if (statuses.includes("INFERRED")) return { label: "medium", basis: "Some conclusions are inferred by connecting records (for example file paths). Verify them in the source system." };
  if (hasMissing) return { label: "medium", basis: "Findings are backed by connected records, but some expected evidence is missing, so the picture is incomplete." };
  return { label: "high", basis: "Every statement is backed by a record read from a connected source." };
}

function fromFindings(question: string, ctx: DetectiveContext, fs: Finding[], direct: string, summary: string, extraMissing: string[] = []): DetectiveAnswer {
  const a = ctx.assessment;
  const sorted = sortFindings(fs);
  const evIds = sorted.flatMap((f) => f.evidenceIds);
  const evidenceRefs = refs(a, evIds);
  const hasMissing = sorted.some((f) => f.verification === "MISSING" || f.verification === "UNAVAILABLE");
  const plan = generateRemediationPlan({ ...a, findings: sorted }).slice(0, 5);
  return {
    question, provider: "deterministic", providerNote: "", directAnswer: direct, summary,
    findings: sorted.map((f) => ({ text: `${f.title}. ${f.explanation}`, evidenceIds: f.evidenceIds, status: f.verification })),
    evidenceRefs, confidence: confidenceFor(evidenceRefs.map((e) => e.status), hasMissing),
    missingInfo: [...extraMissing, ...(ctx.dataset.dataSource === "DEMO" ? ["This is DEMO data. No live Jira or Bitbucket records were read."] : []),
      ...(ctx.dataset.jiraNative ? ["Tests, security and approvals are inferred from Jira labels, issue types and links; no CI, scanner or Bitbucket was read."] : [])],
    actions: plan.map((p) => `${p.priority}: ${p.action} (owner: ${p.owner})`),
  };
}

export const deterministicProvider: DetectiveProvider = {
  id: "deterministic", name: "Deterministic investigator (built-in)",
  capability: () => ({ available: true, note: "Always available. Answers only from the computed assessment, never from free text." }),
  async answer(question, ctx) {
    const a = ctx.assessment, d = ctx.dataset;
    const active = sortFindings(a.activeFindings);
    const intent = classify(question);
    const rule = (...ids: string[]) => active.filter((f) => ids.includes(f.ruleId));
    switch (intent) {
      case "risky": {
        if (!active.length) return fromFindings(question, ctx, [], `${d.release.name} has no active findings.`, `Risk ${a.riskScore}/100 (${a.riskBand}). Status ${a.status}. Evidence coverage ${a.coverage.percent}%.`);
        return fromFindings(question, ctx, active, `${d.release.name} is ${a.status.replace("_", " ")} at ${a.riskScore}/100 (${a.riskBand}). The pipeline result alone is not sufficient evidence to approve it.`,
          `${active.length} active finding(s). ${a.statusReasons.slice(0, 3).join("; ")}.`);
      }
      case "ready": {
        const verdict = a.status === "READY" ? (d.jiraNative
            ? `Evidence supports readiness: all essential evidence is present (${a.coverage.verified} verified, ${a.coverage.inferred ?? 0} inferred from Jira labels, links and statuses). A human must still make the deployment decision.`
            : `Evidence supports readiness: all essential evidence is verified (${a.coverage.percent}% coverage). A human must still make the deployment decision.`)
          : a.status === "UNKNOWN" ? "I cannot tell. Required data is unavailable, and unknown is never treated as safe."
          : `I would not recommend deploying yet. Status is ${a.status.replace("_", " ")}.`;
        return fromFindings(question, ctx, a.status === "READY" ? [] : active, verdict, `Risk ${a.riskScore}/100 (${a.riskBand}); coverage ${a.coverage.percent}%. TrustLens never deploys, it only informs the decision.`);
      }
      case "auth": {
        const authIssues = d.issues.filter((i) => /auth|token|session/i.test(`${i.component} ${i.sensitiveArea ?? ""} ${i.summary}`));
        const prs = d.pullRequests.filter((p) => p.issueKeys.some((k) => authIssues.some((i) => i.key === k)));
        const fs = active.filter((f) => f.affected.some((x) => authIssues.some((i) => i.key === x.id) || prs.some((p) => p.id === x.id)) || f.id.includes("SEC") || /secur/i.test(f.ruleName));
        if (!authIssues.length) return fromFindings(question, ctx, [], "No authentication-related changes were found in this release's records.", "Searched issue components, summaries and sensitive-area tags.", ["Only recorded Jira/Bitbucket fields were searched. Code contents were not analysed."]);
        return fromFindings(question, ctx, fs, `Authentication changes: ${authIssues.map((i) => `${i.key} (${i.summary})`).join("; ")}, implemented in ${prs.map((p) => `${p.id} touching ${p.filesChanged.join(", ")}`).join("; ") || "no linked PR"}.`,
          `${fs.length} related finding(s). Matching is by component, summary and sensitive-area tags.`, ["Code contents were not analysed, only issue and PR metadata."]);
      }
      case "tests": return fromFindings(question, ctx, rule("R3"), rule("R3").length ? `${rule("R3").length} change(s) have missing or failing test evidence.` : "Every merged change has linked passing test evidence.", "Based on test results linked to pull requests.");
      case "unlinked": {
        const crit = d.issues.filter((i) => i.critical && !i.isSecurity && i.prIds.length === 0);
        const fs = rule("R1");
        return fromFindings(question, ctx, fs, fs.length ? `${fs.length} issue(s) are not linked to code${crit.length ? `, including ${crit.length} critical` : ""}.` : "Every non-security release issue is linked to a pull request.", `${d.issues.filter((i) => i.critical).length} critical issue(s) are in scope.`);
      }
      case "blocking": {
        const b = active.filter((f) => f.severity === "critical" || f.severity === "high");
        return fromFindings(question, ctx, b, b.length ? `${b.length} high-severity finding(s) block this release.` : "Nothing at high or critical severity is blocking.", `Status: ${a.status.replace("_", " ")}.`);
      }
      case "security": return fromFindings(question, ctx, rule("R4", "R9").filter((f) => f.ruleId === "R4" || /security/i.test(f.title)), rule("R4").length ? `${rule("R4").length} open security item(s).` : "No open security findings in the connected data.", "Includes unresolved findings, incomplete security reviews and the Security Lead approval.");
      case "deps": return fromFindings(question, ctx, rule("R5"), rule("R5").length ? `${rule("R5").length} dependency/ies are not verified as ready.` : "All dependencies are verified ready.", d.teamwork ? `Teamwork context (${d.teamwork.dataSource}): ${d.teamwork.project} depends on ${d.teamwork.dependsOnProjects.join(", ") || "no other project"}.` : "No Teamwork Graph context is available.");
      case "fixfirst": {
        const plan = generateRemediationPlan({ ...a, findings: active });
        const top = plan.filter((p) => p.priority === plan[0]?.priority);
        return { ...fromFindings(question, ctx, active.filter((f) => top.some((t) => t.findingId === f.id)), plan.length ? `Start with ${plan[0].priority}: ${plan[0].action}` : "Nothing needs fixing.", `${plan.length} action(s), ordered by priority.`), actions: plan.map((p) => `${p.priority}: ${p.action} (owner: ${p.owner})`) };
      }
      case "previous":
        return { ...fromFindings(question, ctx, [], "I cannot answer that from the available evidence.", "Previous-release deployment records are not part of this dataset."), missingInfo: ["No deployment history for earlier releases was provided.", ...d.incidents.map((i) => `Known related incident in the data: ${i.id} (${i.title}).`)], confidence: { label: "low", basis: "No deployment-history evidence exists in the connected data." } };
      case "evidence": return fromFindings(question, ctx, active.slice(0, 5), active.length ? "Here is the evidence behind the top findings." : "There are no active findings, so there is no risk evidence to show.", "Every finding links to the records that triggered it.");
      default: return { ...fromFindings(question, ctx, active.slice(0, 3), "I can only investigate release readiness questions from the connected evidence.", "Try one of the suggested questions."), confidence: { label: "low", basis: "The question did not map to a supported investigation." } };
    }
  },
};

/** Honest placeholder adapters. Never claim to be active unless the host reports the capability. */
export function externalProviderStub(id: Exclude<ProviderId, "deterministic">, name: string, available: boolean, note: string, impl?: DetectiveProvider["answer"]): DetectiveProvider {
  return {
    id, name, capability: () => ({ available, note }),
    answer: impl ?? (async () => { throw new Error(`${name} is not available: ${note}`); }),
  };
}

export async function runDetective(question: string, ctx: DetectiveContext, providers: DetectiveProvider[], preferred: ProviderId = "deterministic"): Promise<DetectiveAnswer> {
  const q = question.trim().slice(0, 500);
  const pick = providers.find((p) => p.id === preferred);
  let note = "Answered by the built-in deterministic investigator.";
  if (pick && pick.id !== "deterministic") {
    const cap = pick.capability();
    if (cap.available) {
      try { const ans = await pick.answer(q, ctx); return { ...ans, provider: pick.id, providerNote: `Answered by ${pick.name}.` }; }
      catch (e) { note = `${pick.name} failed (${(e as Error).message}); fell back to the deterministic investigator.`; }
    } else note = `${pick.name} is unavailable (${cap.note}); used the deterministic investigator instead.`;
  }
  const ans = await deterministicProvider.answer(q, ctx);
  return { ...ans, provider: "deterministic", providerNote: note };
}
