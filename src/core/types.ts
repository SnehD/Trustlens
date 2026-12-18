/**
 * TrustLens core domain types. Pure TypeScript, no I/O, shared by the Forge backend,
 * the React UI and the tests. Created by Sneha Dalvi.
 */

export type DataSource = "DEMO" | "LIVE";

/** Verification label of a piece of evidence. UNKNOWN is never SAFE. */
export type EvidenceStatus = "VERIFIED" | "INFERRED" | "MISSING" | "STALE" | "FAILED" | "UNAVAILABLE";

export type EvidenceType =
  | "jira-issue" | "epic" | "pull-request" | "commit" | "build" | "test-result" | "security-finding"
  | "incident" | "documentation" | "dependency" | "approval" | "deployment" | "rollback-plan";

export type SourceSystem = "jira" | "bitbucket" | "ci" | "confluence" | "security-scan" | "teamwork-graph" | "demo";

export type Severity = "critical" | "high" | "medium" | "low";
export type ReleaseStatus = "READY" | "REVIEW_REQUIRED" | "BLOCKED" | "UNKNOWN";
export type RiskBand = "Low" | "Moderate" | "Elevated" | "High" | "Critical";
export type Confidence = "high" | "medium" | "low";

export interface Evidence {
  id: string;
  type: EvidenceType;
  title: string;
  source: SourceSystem;
  /** Only set when a real, known URL exists. Never invented. */
  url?: string;
  timestamp?: string;
  status: EvidenceStatus;
  related: string[];
  summary: string;
  confidence: Confidence;
  freshnessDays?: number;
  /** Counts toward evidence coverage. */
  essential?: boolean;
}

export interface Release {
  id: string;
  name: string;
  version: string;
  service: string;
  project: string;
  plannedDate: string;
  owner: string;
  summary: string;
}

export interface Issue {
  key: string;
  summary: string;
  type: "Story" | "Bug" | "Task" | "Epic" | "Security";
  status: "To Do" | "In Progress" | "Done";
  priority: "Highest" | "High" | "Medium" | "Low";
  assignee?: string;
  critical: boolean;
  isSecurity: boolean;
  component: string;
  updated: string;
  epicKey?: string;
  blockedBy: string[];
  /** Jira issue-link / dev-panel derived PR ids. Empty = unlinked work. */
  prIds: string[];
  /** Does the change touch auth / payments / other sensitive scope? */
  sensitiveArea?: string;
  /** LIVE mode only: facts derived from Jira labels, issue types and links (see docs/setup/JIRA_CONVENTIONS.md). */
  convention?: IssueConvention;
}

/**
 * What a Jira issue means under the TrustLens conventions. Everything here is INFERRED from labels,
 * issue types and links, never read from a real CI, scanner or review system.
 */
export interface IssueConvention {
  /** change = ordinary work; test = issue type Test; approval = issue type Approval or label release-approval / security-review. */
  kind: "change" | "test" | "approval";
  /** Label `tested`, or a linked issue of type Test whose status category is Done. */
  tested: boolean;
  /** Label `approved`, or (for kind approval) status Done. */
  approved: boolean;
  /** Label `no-code-change`: the creator declares there is no pull request to link. */
  noCodeChange: boolean;
  /** Label `security-review`. */
  securityReview: boolean;
}

export interface PullRequest {
  id: string;
  title: string;
  repo: string;
  service: string;
  issueKeys: string[];
  merged: boolean;
  requiredApprovals: number;
  reviewers: { name: string; approved: boolean }[];
  filesChanged: string[];
  touchesCriticalModule: boolean;
  commitShas: string[];
  updated: string;
}

export interface Build {
  id: string;
  pipeline: string;
  status: "passed" | "failed";
  prIds: string[];
  finished: string;
}

export interface TestRecord {
  id: string;
  title: string;
  kind: "unit" | "integration" | "regression" | "e2e";
  status: "passed" | "failed";
  issueKeys: string[];
  prIds: string[];
  finished: string;
}

export interface SecurityFinding {
  id: string;
  title: string;
  severity: Severity;
  status: "open" | "resolved";
  issueKey: string;
  /** Has the linked security review been completed? */
  reviewComplete: boolean;
  updated: string;
}

export interface Incident {
  id: string;
  title: string;
  service: string;
  module: string;
  occurred: string;
  correctiveActionDone: boolean;
}

export interface DocRecord {
  id: string;
  title: string;
  kind: "rollback" | "runbook" | "adr";
  service: string;
  verified: boolean;
  updated: string;
}

export interface Dependency {
  id: string;
  name: string;
  ownerTeam: string;
  status: "ready" | "blocked" | "unverified";
  issueKey?: string;
  updated: string;
}

export interface Approval {
  id: string;
  role: string;
  approved: boolean;
  by?: string;
  updated?: string;
}

export interface TeamworkContext {
  /** DEMO when produced by the isolated demo adapter, LIVE only if the real API answered. */
  dataSource: DataSource | "UNAVAILABLE";
  goal?: string;
  project: string;
  ownerTeam: string;
  dependsOnProjects: string[];
  decisions: { title: string; status: "decided" | "unresolved" }[];
}

export interface Dataset {
  dataSource: DataSource;
  /** Fixed in demo mode so scores are deterministic; real clock in live mode. */
  now: string;
  release: Release;
  issues: Issue[];
  pullRequests: PullRequest[];
  builds: Build[];
  tests: TestRecord[];
  securityFindings: SecurityFinding[];
  incidents: Incident[];
  docs: DocRecord[];
  dependencies: Dependency[];
  approvals: Approval[];
  teamwork?: TeamworkContext;
  /** Source systems that could not be read. A release is never READY while essential sources are unavailable. */
  unavailable?: SourceSystem[];
  /** LIVE mode: tests, security and approvals are inferred from Jira labels, links and statuses (Jira-native evidence). */
  jiraNative?: boolean;
  /** Sources with no connector in this app. In Jira-native mode they are replaced by Jira conventions instead of forcing UNKNOWN. */
  notConfigured?: SourceSystem[];
}

export interface RuleConfig {
  freshnessThresholdDays: number;
  severityWeights: Record<Severity, number>;
  enabled: Record<string, boolean>;
}

export interface Finding {
  id: string;
  ruleId: string;
  ruleName: string;
  title: string;
  severity: Severity;
  explanation: string;
  whyItMatters: string;
  evidenceIds: string[];
  affected: { kind: "release" | "issue" | "pull-request" | "service" | "component" | "dependency"; id: string }[];
  verification: EvidenceStatus;
  confidence: Confidence;
  recommendedAction: string;
  owner: string;
  /** Source system(s) that triggered the finding. */
  sources: SourceSystem[];
  /** The raw data that triggered it, for the evidence drawer. */
  trigger: string;
}

export interface RuleDefinition {
  id: string;
  name: string;
  description: string;
  severity: Severity;
  detection: string;
  requiredEvidence: string[];
  remediation: string;
  sources: SourceSystem[];
  evaluate: (d: Dataset, cfg: RuleConfig) => Finding[];
}

export type FindingDisposition = { state: "open" | "reviewed" | "dismissed"; reason?: string };

export interface Assessment {
  releaseId: string;
  dataSource: DataSource;
  assessedAt: string;
  riskScore: number;
  riskBand: RiskBand;
  status: ReleaseStatus;
  statusReasons: string[];
  findings: Finding[];
  /** findings that count toward score (not dismissed with reason) */
  activeFindings: Finding[];
  evidence: Evidence[];
  /**
   * `percent` is always the share of essential records that are VERIFIED. In Jira-native mode `inferred`
   * counts essential Jira-derived records marked INFERRED, and `coveredPercent` is (verified + inferred) / essential.
   */
  coverage: { verified: number; essential: number; percent: number; inferred?: number; coveredPercent?: number };
  scoreBreakdown: { findingId: string; weight: number; contribution: number }[];
}

export interface LedgerSummary {
  counts: Record<EvidenceStatus, number>;
  total: number;
  coveragePercent: number;
  sources: { source: SourceSystem; count: number }[];
  lastRefresh: string;
}

export type GraphNodeKind =
  | "release" | "issue" | "epic" | "pull-request" | "commit" | "build" | "test" | "security-finding"
  | "service" | "dependency" | "incident" | "team" | "documentation" | "approval";

export type GraphRelation =
  | "CONTAINS" | "IMPLEMENTED_BY" | "MODIFIED_BY" | "TESTED_BY" | "BLOCKED_BY" | "DEPENDS_ON"
  | "REVIEWED_BY" | "DOCUMENTED_BY" | "AFFECTED_BY" | "APPROVED_BY" | "ASSOCIATED_WITH";

export interface GraphNode {
  id: string;
  kind: GraphNodeKind;
  label: string;
  status: EvidenceStatus;
  /** Highest open finding severity on this node, if any. */
  risk?: Severity;
  detail: string;
  findingIds: string[];
}

export interface GraphEdge {
  id: string;
  from: string;
  to: string;
  relation: GraphRelation;
}

export interface MissingLink {
  id: string;
  from: string;
  expected: GraphRelation;
  expectedKind: GraphNodeKind;
  message: string;
}

export interface EvidenceGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
  missing: MissingLink[];
  disconnected: string[];
}

export interface DetectiveAnswer {
  question: string;
  provider: ProviderId;
  providerNote: string;
  directAnswer: string;
  summary: string;
  findings: { text: string; evidenceIds: string[]; status: EvidenceStatus }[];
  evidenceRefs: { id: string; title: string; source: SourceSystem; status: EvidenceStatus }[];
  confidence: { label: Confidence; basis: string };
  missingInfo: string[];
  actions: string[];
}

export type ProviderId = "deterministic" | "rovo" | "forge-llm" | "external";

export interface RemediationItem {
  id: string;
  priority: "P0" | "P1" | "P2" | "P3";
  title: string;
  whyItMatters: string;
  action: string;
  owner: string;
  source: SourceSystem[];
  evidenceIds: string[];
  findingId: string;
  /** Idempotency key: stable per release+rule+affected entity. */
  key: string;
  status: "open" | "ticketed" | "reviewed" | "dismissed";
  relatedIssue?: string;
}

export type IntegrationState = "CONNECTED" | "NOT CONFIGURED" | "PERMISSION REQUIRED" | "UNAVAILABLE" | "DEMO";

export interface IntegrationStatus {
  id: "forge" | "jira" | "bitbucket" | "confluence" | "rovo" | "teamwork-graph" | "ai-provider";
  name: string;
  state: IntegrationState;
  detail: string;
  setup: string;
  verified: boolean;
}

export interface AuditEntry {
  at: string;
  actor: string;
  action: string;
  target: string;
  detail: string;
}
