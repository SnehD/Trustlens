/**
 * Forge service: talks to the Forge backend resolvers through @forge/bridge `invoke`.
 *
 * RESOLVER CONTRACT (frontend expectations; JSON, types from src/core/types.ts). All resolvers must return
 * plain JSON and never throw for "expected" states (return `unavailable` in the dataset instead).
 *
 *  invoke('getReleases', {})
 *    -> { releases: Release[] }
 *
 *  invoke('getAssessment', { releaseId: string, config: RuleConfig, dispositions: Record<findingId, FindingDisposition> })
 *    -> { dataset: Dataset, assessment: Assessment }
 *       dataset is required: the UI rebuilds the evidence graph and the detective context locally from it
 *       (buildGraph / ledger are pure core functions). dataset.dataSource must be "LIVE" for real data.
 *
 *  invoke('askDetective', { releaseId: string, question: string, provider: ProviderId })
 *    -> { answer: DetectiveAnswer }
 *
 *  invoke('createRemediationIssue', { releaseId: string, item: RemediationItem, confirmed: true, actor?: string })
 *    -> { result: CreateResult }          // { created: boolean, issueKey: string, message: string }
 *       Must be idempotent per item.key and must refuse when confirmed !== true.
 *
 *  invoke('getIntegrationStatus', {})
 *    -> { statuses: IntegrationStatus[] }  // honest state per integration; never CONNECTED unless proven
 */
import { buildGraph, ledger } from "../../core";
import type { Assessment, AuditEntry, CreateResult, Dataset, DetectiveAnswer, IntegrationStatus, Release } from "../../core";
import { providersFromStatuses } from "./demoService";
import type { ReleaseBundle, TrustLensService } from "./types";

async function call<T>(key: string, payload: Record<string, unknown> = {}): Promise<T> {
  const { invoke } = await import("@forge/bridge");
  return (await invoke(key, payload)) as T;
}

export function createForgeService(): TrustLensService {
  return {
    mode: "forge",
    async listReleases() {
      return (await call<{ releases: Release[] }>("getReleases")).releases;
    },
    async assess({ releaseId, config, dispositions }): Promise<ReleaseBundle> {
      const r = await call<{ dataset: Dataset; assessment: Assessment }>("getAssessment", { releaseId, config, dispositions });
      const ranAt = new Date().toISOString();
      return { dataset: r.dataset, assessment: r.assessment, graph: buildGraph(r.dataset, r.assessment), ledger: ledger(r.assessment, ranAt), ranAt };
    },
    async runDetective({ releaseId, question, provider }): Promise<DetectiveAnswer> {
      return (await call<{ answer: DetectiveAnswer }>("askDetective", { releaseId, question, provider })).answer;
    },
    async createRemediationIssue({ releaseId, item, confirmed, actor, existingTickets }) {
      if (!confirmed) return { result: { created: false, issueKey: "", message: "Confirmation required before creating a Jira issue." }, tickets: existingTickets, audit: [] };
      const known = existingTickets[item.key];
      if (known) return { result: { created: false, issueKey: known, message: `Already created as ${known}. No duplicate was made.` }, tickets: existingTickets, audit: [] };
      const { result } = await call<{ result: CreateResult }>("createRemediationIssue", { releaseId, item, confirmed: true, actor });
      const tickets = result.issueKey ? { ...existingTickets, [item.key]: result.issueKey } : existingTickets;
      const audit: AuditEntry[] = result.created
        ? [{ at: new Date().toISOString(), actor, action: "create-remediation-issue", target: result.issueKey, detail: `${item.priority} ${item.title} (finding ${item.findingId})` }]
        : [];
      return { result, tickets, audit };
    },
    async getIntegrationStatus() {
      return (await call<{ statuses: IntegrationStatus[] }>("getIntegrationStatus")).statuses;
    },
    getProviders: providersFromStatuses,
  };
}
