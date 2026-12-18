/**
 * Composes the adapters into a core `Dataset` with dataSource "LIVE".
 * Rules: never fabricate records or URLs; every source that cannot be read goes into
 * `dataset.unavailable`, so assess() yields UNKNOWN and never READY.
 *
 * Jira-native evidence: Bitbucket, CI and security-scan have no connector in this app. They are listed in
 * `dataset.notConfigured` and replaced by Jira conventions (labels, issue types, links; see
 * docs/setup/JIRA_CONVENTIONS.md). Everything derived that way is INFERRED, never VERIFIED. If Jira or
 * Confluence themselves cannot be read, the release is still UNKNOWN.
 */
import { route } from "@forge/api";
import { deriveApprovals, deriveSecurityFindings, type Capabilities, type Dataset, type SourceSystem } from "../../core";
import { parseLiveReleaseId } from "../security/validate";
import { AdapterError, callWithPolicy, capabilityOf } from "./common";
import { bitbucketCapability } from "./bitbucket";
import { findRollbackDocs, probeConfluence, defaultConfluence, type ConfluenceRequester } from "./confluence";
import {
  defaultJira, fetchIncidents, fetchReleaseIssues, listProjects, listVersions, resolveRelease, type JiraRequester, type ReleaseRef,
} from "./jira";
import { rovoCapability } from "./rovo";
import { loadForgeLlm, probeForgeLlm, type LlmApi } from "./forge-llm";
import { unavailableTeamworkGraph, teamworkFor, type TeamworkGraphAdapter } from "./teamwork-graph";

export interface LiveDeps {
  jira?: JiraRequester;
  confluence?: ConfluenceRequester;
  teamwork?: TeamworkGraphAdapter;
  /** Forge LLM client. undefined = load the real @forge/llm lazily; null = force "not available" (tests). */
  llm?: LlmApi | null;
  now?: () => string;
}

/** Sources for which no connector exists in this app: reported as not configured and replaced by Jira conventions in LIVE mode. */
export const NO_CONNECTOR: SourceSystem[] = ["bitbucket", "ci", "security-scan"];

export interface LiveBuild { dataset: Dataset; notes: string[] }

export async function buildLiveDataset(releaseId: string, deps: LiveDeps = {}): Promise<LiveBuild> {
  const jira = deps.jira ?? defaultJira();
  const confluence = deps.confluence ?? defaultConfluence();
  const { projectKey, versionId } = parseLiveReleaseId(releaseId);
  const ref: ReleaseRef = await resolveRelease(projectKey, versionId, jira); // failure here = no release at all: propagate
  return composeDataset(ref, jira, confluence, deps);
}

export async function composeDataset(ref: ReleaseRef, jira: JiraRequester, confluence: ConfluenceRequester, deps: LiveDeps = {}): Promise<LiveBuild> {
  const unavailable = new Set<SourceSystem>();
  const notes: string[] = ["Bitbucket, CI and security-scan are not configured; tests, security and approvals are inferred from Jira labels, issue types and links (docs/setup/JIRA_CONVENTIONS.md)."];
  const [issuesR, incidentsR, docsR] = await Promise.allSettled([
    fetchReleaseIssues(ref, jira), fetchIncidents(ref, jira), findRollbackDocs(ref.project.name, ref.version.name, confluence),
  ]);

  let issues: Dataset["issues"] = [];
  if (issuesR.status === "fulfilled") {
    issues = issuesR.value.issues;
    if (issuesR.value.truncated) { unavailable.add("jira"); notes.push("Release has more issues than the read limit; scope is incomplete."); }
    if (issuesR.value.linkLookupFailed) { unavailable.add("jira"); notes.push("Some issue links could not be read."); }
  } else { unavailable.add("jira"); notes.push("Release issues could not be read."); }

  let incidents: Dataset["incidents"] = [];
  if (incidentsR.status === "fulfilled") incidents = incidentsR.value;
  else { unavailable.add("jira"); notes.push("Incident issues could not be read."); }

  let docs: Dataset["docs"] = [];
  if (docsR.status === "fulfilled") docs = docsR.value;
  else { unavailable.add("confluence"); notes.push("Confluence could not be searched for rollback docs."); }

  const dataset: Dataset = {
    dataSource: "LIVE",
    now: (deps.now ?? (() => new Date().toISOString()))(),
    release: {
      id: ref.id, name: ref.version.name, version: ref.version.name, service: ref.project.name, project: ref.project.key,
      plannedDate: ref.version.releaseDate ?? "", owner: ref.project.lead ?? "Unassigned", summary: ref.version.description ?? "",
    },
    issues, pullRequests: [], builds: [], tests: [], securityFindings: deriveSecurityFindings(issues), incidents, docs, dependencies: [],
    approvals: deriveApprovals(issues),
    teamwork: await teamworkFor("LIVE", ref.project.key, undefined, deps.teamwork ?? unavailableTeamworkGraph),
    unavailable: [...unavailable], jiraNative: true, notConfigured: [...NO_CONNECTOR],
  };
  return { dataset, notes };
}

/** Lists non-archived versions across readable projects (bounded). */
export async function listLiveReleases(req: JiraRequester = defaultJira(), maxReleases = 8): Promise<ReleaseRef[]> {
  const projects = await listProjects(req, 10);
  const out: ReleaseRef[] = [];
  for (const project of projects) {
    let versions;
    try { versions = await listVersions(project.key, req); } catch (e) { if (e instanceof AdapterError && e.kind === "denied") continue; throw e; }
    for (const v of versions.filter((x) => !x.released).slice(0, 3)) out.push({ id: `${project.key}:${v.id}`, project, version: v });
    if (out.length >= maxReleases) break;
  }
  return out.slice(0, maxReleases);
}

/** Probe each integration once. Nothing is "ok" unless a real request succeeded. */
export async function capabilities(deps: LiveDeps = {}): Promise<Capabilities> {
  const jira = deps.jira ?? defaultJira();
  const confluence = deps.confluence ?? defaultConfluence();
  const [j, c] = await Promise.allSettled([
    callWithPolicy((signal) => jira(route`/rest/api/3/project/search?maxResults=1`, { headers: { Accept: "application/json" }, signal }), { maxRetries: 1 }),
    probeConfluence(confluence),
  ]);
  const tw = deps.teamwork ?? unavailableTeamworkGraph;
  const llmProbe = await probeForgeLlm(deps.llm === undefined ? await loadForgeLlm() : deps.llm);
  return {
    mode: "forge",
    jira: j.status === "fulfilled" ? "ok" : capabilityOf(j.reason),
    confluence: c.status === "fulfilled" ? "ok" : capabilityOf(c.reason),
    bitbucket: bitbucketCapability(),
    rovo: rovoCapability(),
    teamworkGraph: tw.capability(),
    llm: llmProbe.ok ? "ok" : "not-enabled",
  };
}
