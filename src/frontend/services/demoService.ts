/** In-memory demo service. Uses the pure core directly; nothing is read from Jira/Bitbucket/Confluence. */
import {
  DEMO_CAPS, applyAction, assess, buildGraph, createAllDemoDatasets, createRemediationIssue, deterministicProvider,
  externalProviderStub, integrationStatuses, ledger, runDetective,
} from "../../core";
import type { AuditEntry, Dataset, DemoAction, IntegrationStatus } from "../../core";
import type { ProviderInfo, ReleaseBundle, TrustLensService } from "./types";

const wait = (ms: number) => (ms > 0 ? new Promise<void>((r) => setTimeout(r, ms)) : Promise.resolve());

export const demoProviders = () => [
  deterministicProvider,
  externalProviderStub("rovo", "Rovo agent", false, "Rovo is not active in the local demo."),
  externalProviderStub("forge-llm", "Forge LLM", false, "No Forge-supported LLM capability is enabled in the demo."),
];

export function providersFromStatuses(statuses: IntegrationStatus[]): ProviderInfo[] {
  const on = (id: string) => statuses.find((s) => s.id === id)?.state === "CONNECTED";
  return [
    { id: "deterministic", name: "Deterministic investigator (built-in)", available: true, note: "Always available. Answers only from the computed assessment." },
    { id: "rovo", name: "Rovo agent", available: on("rovo"), note: on("rovo") ? "Release Detective agent is installed." : "Rovo is not active here, so the built-in investigator answers." },
    { id: "forge-llm", name: "Forge LLM", available: on("ai-provider"), note: on("ai-provider") ? "Forge LLM capability is enabled." : "No Forge LLM capability is enabled, so the built-in investigator answers." },
  ];
}

export function createDemoService(opts: { delayMs?: number } = {}): TrustLensService {
  const delay = opts.delayMs ?? 120;
  const fast = Math.min(delay, 60);
  return {
    mode: "demo",
    async listReleases() {
      await wait(delay);
      return Object.values(createAllDemoDatasets()).map((d) => d.release);
    },
    async createDemoDatasets() {
      await wait(delay);
      return createAllDemoDatasets();
    },
    async assess({ releaseId, dataset, config, dispositions }): Promise<ReleaseBundle> {
      if (!dataset) throw new Error(`Demo dataset for ${releaseId} was not provided`);
      await wait(fast);
      const assessment = assess(dataset, config, dispositions);
      const ranAt = new Date().toISOString();
      return { dataset, assessment, graph: buildGraph(dataset, assessment), ledger: ledger(assessment, ranAt), ranAt };
    },
    async runDetective({ question, provider, bundle }) {
      await wait(fast * 2);
      return runDetective(question, { dataset: bundle.dataset, assessment: bundle.assessment, graph: bundle.graph }, demoProviders(), provider);
    },
    async createRemediationIssue({ item, confirmed, actor, existingTickets }) {
      await wait(fast);
      const store = { tickets: { ...existingTickets }, audit: [] as AuditEntry[] };
      const result = await createRemediationIssue(item, store, {
        confirmed, actor, now: new Date().toISOString(),
        create: async () => `DEMO-REM-${Object.keys(store.tickets).length + 1}`,
      });
      return { result, tickets: store.tickets, audit: store.audit };
    },
    async getIntegrationStatus() {
      await wait(fast);
      return integrationStatuses(DEMO_CAPS);
    },
    getProviders: providersFromStatuses,
    async applyDemoAction(dataset: Dataset, action: DemoAction) {
      await wait(fast);
      return applyAction(dataset, action);
    },
  };
}

export const demoService = createDemoService();
