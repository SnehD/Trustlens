/**
 * Service layer shared by the resolvers and the Rovo action handlers (thin wrappers over this).
 * Data mode: LIVE (Jira/Confluence as the current user) unless the Forge environment variable
 * TRUSTLENS_DEMO is "true", in which case fictional DEMO data from the core is served and labelled DEMO.
 * Demo data is never mixed into a LIVE response and a live failure never silently falls back to demo.
 */
import {
  DEMO_CAPS, DEMO_RELEASE_IDS, assess, buildGraph, createDemoDataset, createRemediationIssue as coreCreate, deterministicProvider,
  emptyTicketStore, externalProviderStub, generateRemediationPlan, integrationStatuses, ledger, runDetective,
  type Assessment, type Dataset, type DetectiveAnswer, type EvidenceGraph, type IntegrationStatus, type LedgerSummary,
  type ProviderId, type RemediationItem, type RiskBand, type ReleaseStatus, type TicketStore, type AuditEntry, type CreateResult,
  type DataSource, type DemoReleaseId, type Release, type RuleConfig, type FindingDisposition, DEFAULT_CONFIG,
} from "../core";
import { AdapterError } from "./adapters/common";
import { buildLiveDataset, capabilities, listLiveReleases, type LiveDeps } from "./adapters/live";
import { canCreateIssues, createRemediationIssue as jiraCreate, defaultJira, findExistingRemediation, listRemediationTickets } from "./adapters/jira";
import { createForgeLlmProvider, loadForgeLlm, probeForgeLlm } from "./adapters/forge-llm";
import { logAudit, makeAudit } from "./security/audit";
import { TrustLensError } from "./security/errors";
import { isConfirmed, isDemoReleaseId, validateDispositions, validateFindingId, validateRuleConfig, validateProvider, validateQuestion, validateReleaseId } from "./security/validate";

export interface Ctx { accountId?: string; demo?: boolean; live?: LiveDeps }

export const isDemoMode = (c: Ctx = {}) => c.demo ?? process.env.TRUSTLENS_DEMO === "true";
const actorOf = (c: Ctx) => c.accountId ?? "unknown";

/** Translate adapter failures into user-safe errors. */
export function mapError(e: unknown): never {
  if (e instanceof TrustLensError) throw e;
  if (e instanceof AdapterError) {
    if (e.kind === "denied") throw new TrustLensError("PERMISSION_REQUIRED", "Permission required: the current user or the app lacks access to this Jira/Confluence data.");
    if (e.kind === "not-found") throw new TrustLensError("NOT_FOUND", "The release was not found or is not visible to you.");
    if (e.kind === "timeout") throw new TrustLensError("TIMEOUT", "The source system did not respond in time.");
    if (e.status === 429) throw new TrustLensError("RATE_LIMITED", "The source system is rate limiting requests. Try again shortly.");
    throw new TrustLensError("UNAVAILABLE", "The source system is unavailable.");
  }
  throw e;
}

/** Summary row. Also carries the core Release fields (version, project, plannedDate, owner, summary) because the UI types list items as Release. */
export interface ReleaseListItem extends Release { status: ReleaseStatus; riskScore: number; riskBand: RiskBand }
export interface ReleaseList { dataSource: DataSource; releases: ReleaseListItem[]; truncated?: boolean }

const item = (id: string, d: Dataset, a: Assessment): ReleaseListItem => ({ ...d.release, id, status: a.status, riskScore: a.riskScore, riskBand: a.riskBand });

export async function getReleases(c: Ctx = {}): Promise<ReleaseList> {
  if (isDemoMode(c)) {
    return { dataSource: "DEMO", releases: DEMO_RELEASE_IDS.map((id) => { const d = createDemoDataset(id); return item(id, d, assess(d)); }) };
  }
  try {
    const refs = await listLiveReleases(c.live?.jira ?? defaultJira());
    const releases: ReleaseListItem[] = [];
    for (let i = 0; i < refs.length; i += 3) {
      const batch = await Promise.all(refs.slice(i, i + 3).map(async (r) => {
        try { const { dataset } = await buildLiveDataset(r.id, c.live); return item(r.id, dataset, assess(dataset)); } catch { return null; }
      }));
      releases.push(...batch.filter((x): x is ReleaseListItem => x !== null));
    }
    return { dataSource: "LIVE", releases, truncated: releases.length < refs.length ? true : undefined };
  } catch (e) { return mapError(e); }
}

export async function loadDataset(releaseId: string, c: Ctx = {}): Promise<Dataset> {
  if (isDemoMode(c)) {
    if (!isDemoReleaseId(releaseId) || !(DEMO_RELEASE_IDS as readonly string[]).includes(releaseId)) throw new TrustLensError("NOT_FOUND", "Unknown demo release.");
    return createDemoDataset(releaseId as DemoReleaseId);
  }
  if (isDemoReleaseId(releaseId)) throw new TrustLensError("INVALID_INPUT", "Demo release ids are not available in live mode.");
  try { return (await buildLiveDataset(releaseId, c.live)).dataset; } catch (e) { return mapError(e); }
}

/** Per-instance demo ticket stores (non-persistent by design: demo data is fictional). */
const demoStores = new Map<string, TicketStore>();
const demoStore = (id: string) => { let s = demoStores.get(id); if (!s) { s = emptyTicketStore(); demoStores.set(id, s); } return s; };
export const __resetDemoStores = () => demoStores.clear();

async function ticketsFor(d: Dataset, c: Ctx): Promise<Record<string, string>> {
  if (d.dataSource === "DEMO") return { ...demoStore(d.release.id).tickets };
  try { return await listRemediationTickets(d.release.project, c.live?.jira ?? defaultJira()); } catch { return {}; }
}

export interface AssessmentBundle { dataset: Dataset; assessment: Assessment; graph: EvidenceGraph; ledger: LedgerSummary; plan: RemediationItem[] }

export async function getAssessment(releaseIdIn: unknown, c: Ctx = {}, extra: { config?: unknown; dispositions?: unknown } = {}): Promise<AssessmentBundle> {
  const releaseId = validateReleaseId(releaseIdIn);
  const cfg: RuleConfig = validateRuleConfig(extra.config, DEFAULT_CONFIG);
  const dispositions: Record<string, FindingDisposition> = validateDispositions(extra.dispositions);
  const dataset = await loadDataset(releaseId, c);
  const assessment = assess(dataset, cfg, dispositions);
  return { dataset, assessment, graph: buildGraph(dataset, assessment), ledger: ledger(assessment, dataset.now), plan: generateRemediationPlan(assessment, await ticketsFor(dataset, c), dispositions) };
}

async function providers(c: Ctx) {
  const api = c.live?.llm === undefined ? await loadForgeLlm() : c.live.llm;
  const probe = isDemoMode(c) ? ({ ok: false, reason: "Demo data is served in this mode; the Forge LLM is only used with live Atlassian data." } as const) : await probeForgeLlm(api);
  return [
    deterministicProvider,
    externalProviderStub("rovo", "Rovo", false, "Rovo chat is used through the Release Detective agent, not as an in-app provider."),
    createForgeLlmProvider(api, probe),
    externalProviderStub("external", "External AI", false, "No external AI egress is configured. TrustLens sends no data outside Atlassian."),
  ];
}

export async function askDetective(p: { releaseId: unknown; question: unknown; provider?: unknown }, c: Ctx = {}): Promise<DetectiveAnswer> {
  const releaseId = validateReleaseId(p.releaseId);
  const question = validateQuestion(p.question);
  const provider: ProviderId = validateProvider(p.provider);
  const { dataset, assessment, graph } = await getAssessment(releaseId, c);
  return runDetective(question, { dataset, assessment, graph }, await providers(c), provider);
}

export type CreateResponse = CreateResult & { dataSource: DataSource; confirmationRequired?: boolean; audit: AuditEntry[]; result?: CreateResult };

const inflight = new Map<string, Promise<CreateResponse>>();

/** `findingId` may be omitted when the caller sends the plan `item`: only item.findingId is read; the item itself is never trusted (it is rebuilt server-side). */
export async function createRemediationIssue(p: { releaseId: unknown; findingId?: unknown; item?: unknown; confirmed: unknown }, c: Ctx = {}): Promise<CreateResponse> {
  const releaseId = validateReleaseId(p.releaseId);
  const itemFinding = typeof p.item === "object" && p.item !== null ? (p.item as { findingId?: unknown }).findingId : undefined;
  const findingId = validateFindingId(p.findingId ?? itemFinding);
  const dataSource: DataSource = isDemoMode(c) ? "DEMO" : "LIVE";
  if (!isConfirmed(p.confirmed)) {
    return { created: false, issueKey: "", message: "Confirmation required before creating a Jira issue. Nothing was created.", dataSource, confirmationRequired: true, audit: [] };
  }
  const lockKey = `${releaseId}|${findingId}`;
  const running = inflight.get(lockKey);
  if (running) return running; // serialise double-clicks within one instance
  const job = doCreate(releaseId, findingId, dataSource, c).finally(() => inflight.delete(lockKey));
  inflight.set(lockKey, job);
  return job;
}

async function doCreate(releaseId: string, findingId: string, dataSource: DataSource, c: Ctx): Promise<CreateResponse> {
  const dataset = await loadDataset(releaseId, c);
  const assessment = assess(dataset);
  const finding = assessment.findings.find((f) => f.id === findingId);
  if (!finding) throw new TrustLensError("NOT_FOUND", "Finding not found for this release.");
  const planItem = generateRemediationPlan(assessment).find((i) => i.findingId === findingId);
  if (!planItem) throw new TrustLensError("NOT_FOUND", "No remediation item for this finding.");
  const now = new Date().toISOString();
  const actor = actorOf(c);

  let store: TicketStore;
  let create: (i: RemediationItem) => Promise<string>;
  if (dataSource === "DEMO") {
    store = demoStore(releaseId);
    create = async () => `DEMO-${Object.keys(store.tickets).length + 1}`;
  } else {
    const req = c.live?.jira ?? defaultJira();
    const project = dataset.release.project;
    try {
      if (!(await canCreateIssues(project, req))) throw new TrustLensError("PERMISSION_REQUIRED", "You do not have permission to create issues in this project.");
      store = emptyTicketStore();
      const existing = await findExistingRemediation(project, planItem.key, req);
      if (existing) store.tickets[planItem.key] = existing;
    } catch (e) { return mapError(e); }
    create = async (i) => {
      try { return (await jiraCreate(project, i, { actor, at: now, releaseId }, req)).key; } catch (e) { return mapError(e); }
    };
  }
  const before = store.audit.length;
  const result = await coreCreate(planItem, store, { confirmed: true, actor, now, create });
  const audit = store.audit.slice(before).map((a) => makeAudit(a.actor, a.action, a.target, a.detail, a.at));
  audit.forEach(logAudit);
  return { ...result, dataSource, audit };
}

export async function getIntegrationStatus(c: Ctx = {}): Promise<IntegrationStatus[]> {
  if (isDemoMode(c)) return integrationStatuses(DEMO_CAPS);
  return integrationStatuses(await capabilities(c.live));
}

/** Resolve a user-supplied release reference (id or exact version name) to a release id. Used by Rovo actions. */
export async function resolveReleaseInput(input: unknown, c: Ctx = {}): Promise<string> {
  if (typeof input !== "string" || !input.trim() || input.length > 80) throw new TrustLensError("INVALID_INPUT", "release must be a non-empty string of at most 80 characters.");
  const s = input.trim();
  try { return validateReleaseId(s); } catch { /* not an id: try by name */ }
  const list = await getReleases(c);
  const hits = list.releases.filter((r) => r.name.toLowerCase() === s.toLowerCase());
  if (hits.length === 1) return hits[0].id;
  if (hits.length > 1) throw new TrustLensError("INVALID_INPUT", `Release name is ambiguous. Use one of these ids: ${hits.map((h) => h.id).join(", ")}.`);
  throw new TrustLensError("NOT_FOUND", "No release with that id or name was found.");
}
