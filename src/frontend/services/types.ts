import type {
  Assessment, AuditEntry, CreateResult, Dataset, DemoAction, DetectiveAnswer, EvidenceGraph, FindingDisposition,
  IntegrationStatus, LedgerSummary, ProviderId, Release, RemediationItem, RuleConfig,
} from "../../core";

/** Everything the UI needs about one release, derived from one assessment run. */
export interface ReleaseBundle {
  /** The dataset that was assessed (a snapshot; the live demo dataset may be ahead until Reassess). */
  dataset: Dataset;
  assessment: Assessment;
  graph: EvidenceGraph;
  ledger: LedgerSummary;
  /** Wall-clock time this assessment was produced. */
  ranAt: string;
}

export interface AssessRequest {
  releaseId: string;
  /** Demo service assesses this dataset. The Forge service ignores it (the backend reads Jira/Bitbucket/Confluence). */
  dataset?: Dataset;
  config: RuleConfig;
  dispositions: Record<string, FindingDisposition>;
}

export interface ProviderInfo { id: ProviderId; name: string; available: boolean; note: string }

export interface DetectiveRequest { releaseId: string; question: string; provider: ProviderId; bundle: ReleaseBundle }

export interface CreateIssueRequest {
  releaseId: string;
  item: RemediationItem;
  confirmed: boolean;
  actor: string;
  /** idempotency map: remediation key -> issue key already created in this session */
  existingTickets: Record<string, string>;
}
export interface CreateIssueResponse { result: CreateResult; tickets: Record<string, string>; audit: AuditEntry[] }

export interface TrustLensService {
  readonly mode: "demo" | "forge";
  listReleases(): Promise<Release[]>;
  assess(req: AssessRequest): Promise<ReleaseBundle>;
  runDetective(req: DetectiveRequest): Promise<DetectiveAnswer>;
  createRemediationIssue(req: CreateIssueRequest): Promise<CreateIssueResponse>;
  getIntegrationStatus(): Promise<IntegrationStatus[]>;
  getProviders(statuses: IntegrationStatus[]): ProviderInfo[];
  /** Demo only. Fresh, pristine datasets for every demo release. */
  createDemoDatasets?(): Promise<Record<string, Dataset>>;
  /** Demo only. Pure state transition (core applyAction). */
  applyDemoAction?(dataset: Dataset, action: DemoAction): Promise<Dataset>;
}

export type { Assessment };
