/**
 * Forge entry point. `handler` is the resolver for the Jira Custom UI (invoked by @forge/bridge);
 * `rovo*` are the Release Detective action functions (manifest `function` entries point here).
 * Responses are JSON matching the core types. Errors are sanitised (see security/errors.ts).
 * Contract: docs/integration/RESOLVER_CONTRACT.md. Created by Sneha Dalvi.
 */
import Resolver from "@forge/resolver";
import { logError, toSafeError } from "./security/errors";
import { asObject } from "./security/validate";
import { askDetective, createRemediationIssue, getAssessment, getIntegrationStatus, getReleases, type Ctx } from "./service";
import {
  analyzeReleaseRisk, createRemediationIssueAction, findMissingEvidence, generateRemediationPlan, getReleaseEvidence, inspectLinkedJiraIssues,
  inspectPullRequests, inspectRelease, investigateRelatedIncidents,
} from "./rovo/actions";

type Req = { payload?: unknown; context?: { accountId?: string } };
const ctxOf = (r: Req): Ctx => ({ accountId: typeof r.context?.accountId === "string" ? r.context.accountId : undefined });

/** Resolver functions never throw to the browser: failures return `{ ok:false, error:{code,message} }`. */
async function guard<T>(where: string, fn: () => Promise<T>) {
  try { return await fn(); } catch (e) {
    const safe = toSafeError(e);
    if (safe.error.code === "INTERNAL") logError(where, e);
    return safe;
  }
}

export const resolver = new Resolver();
resolver
  .define("getReleases", (r: Req) => guard("getReleases", () => getReleases(ctxOf(r))))
  .define("getAssessment", (r: Req) => guard("getAssessment", () => getAssessment(asObject(r.payload).releaseId, ctxOf(r), { config: asObject(r.payload).config, dispositions: asObject(r.payload).dispositions })))
  .define("askDetective", (r: Req) => guard("askDetective", async () => { const answer = await askDetective(asObject(r.payload) as { releaseId: unknown; question: unknown; provider?: unknown }, ctxOf(r)); return { ...answer, answer }; }))
  .define("createRemediationIssue", (r: Req) => guard("createRemediationIssue", () => createRemediationIssue(asObject(r.payload) as { releaseId: unknown; findingId?: unknown; item?: unknown; confirmed: unknown }, ctxOf(r)).then((x) => ({ ...x, result: { created: x.created, issueKey: x.issueKey, message: x.message } }))))
  .define("getIntegrationStatus", (r: Req) => guard("getIntegrationStatus", async () => ({ statuses: await getIntegrationStatus(ctxOf(r)) })));

export const handler = resolver.getDefinitions();

export {
  inspectRelease as rovoInspectRelease,
  analyzeReleaseRisk as rovoAnalyzeReleaseRisk,
  getReleaseEvidence as rovoGetReleaseEvidence,
  inspectLinkedJiraIssues as rovoInspectLinkedJiraIssues,
  inspectPullRequests as rovoInspectPullRequests,
  findMissingEvidence as rovoFindMissingEvidence,
  investigateRelatedIncidents as rovoInvestigateRelatedIncidents,
  generateRemediationPlan as rovoGenerateRemediationPlan,
  createRemediationIssueAction as rovoCreateRemediationIssue,
};
