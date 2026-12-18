/* eslint-disable @typescript-eslint/no-explicit-any -- upstream Atlassian JSON is untyped; it is mapped to core types immediately */
/**
 * Jira adapter. Uses the Jira Cloud REST API v3 as the CURRENT USER (`asUser().requestJira`), so
 * Jira permissions are respected. Only documented endpoints are used:
 *   GET  /rest/api/3/project/search            (paginated: startAt/maxResults/isLast)
 *   GET  /rest/api/3/project/{key}/version     (paginated)
 *   GET  /rest/api/3/version/{id}
 *   POST /rest/api/3/search/jql                (enhanced search, nextPageToken; the legacy /search is removed)
 *   GET  /rest/api/3/issue/{key}/remotelink
 *   GET  /rest/api/3/mypermissions
 *   POST /rest/api/3/issue, POST /rest/api/3/issueLink, PUT/GET /rest/api/3/issue/{key}/properties/{prop}
 * Nothing is fabricated: fields Jira does not provide stay empty/undefined.
 */
import { asUser, route } from "@forge/api";
import type { Incident, Issue, IssueConvention, RemediationItem } from "../../../core";
import { jqlString, validateProjectKey } from "../../security/validate";
import { AdapterError, callWithPolicy, readJson, type HttpLike } from "../common";

type Init = { method?: string; body?: string; headers?: Record<string, string>; signal?: AbortSignal };
type Route = ReturnType<typeof route>;
export type JiraRequester = (r: Route, init?: Init) => Promise<HttpLike>;

export const defaultJira = (): JiraRequester => asUser().requestJira as unknown as JiraRequester;

const JSON_HEADERS = { Accept: "application/json", "Content-Type": "application/json" };
export const PAGE = { versions: 50, projects: 50, issues: 50, maxPages: 10, maxIssues: 300 };

async function get(req: JiraRequester, r: Route) {
  return readJson(await callWithPolicy((signal) => req(r, { headers: { Accept: "application/json" }, signal })));
}

export interface JiraVersion { id: string; name: string; description?: string; released: boolean; releaseDate?: string; projectId: string }
export interface JiraProject { id: string; key: string; name: string; lead?: string }
export interface ReleaseRef { id: string; project: JiraProject; version: JiraVersion }

export async function listProjects(req: JiraRequester = defaultJira(), maxProjects = 20): Promise<JiraProject[]> {
  const out: JiraProject[] = [];
  let startAt = 0;
  for (let page = 0; page < PAGE.maxPages && out.length < maxProjects; page++) {
    const q = new URLSearchParams({ startAt: String(startAt), maxResults: String(PAGE.projects) });
    const data = await get(req, route`/rest/api/3/project/search?${q}`);
    const values: any[] = data.values ?? [];
    for (const p of values) out.push({ id: String(p.id), key: String(p.key), name: String(p.name ?? p.key) });
    if (data.isLast !== false || !values.length) break;
    startAt += values.length;
  }
  return out.slice(0, maxProjects);
}

const mapVersion = (v: any): JiraVersion => ({
  id: String(v.id), name: String(v.name), description: v.description, released: Boolean(v.released), releaseDate: v.releaseDate, projectId: String(v.projectId),
});

export async function listVersions(projectKey: string, req: JiraRequester = defaultJira()): Promise<JiraVersion[]> {
  const key = validateProjectKey(projectKey);
  const out: JiraVersion[] = [];
  let startAt = 0;
  for (let page = 0; page < PAGE.maxPages; page++) {
    const q = new URLSearchParams({ startAt: String(startAt), maxResults: String(PAGE.versions) });
    const data = await get(req, route`/rest/api/3/project/${key}/version?${q}`);
    const values: any[] = data.values ?? [];
    for (const v of values) if (!v.archived) out.push(mapVersion(v));
    if (data.isLast !== false || !values.length) break;
    startAt += values.length;
  }
  return out;
}

export async function getVersion(versionId: string, req: JiraRequester = defaultJira()): Promise<JiraVersion> {
  return mapVersion(await get(req, route`/rest/api/3/version/${versionId}`));
}

export async function getProject(key: string, req: JiraRequester = defaultJira()): Promise<JiraProject> {
  const p = await get(req, route`/rest/api/3/project/${validateProjectKey(key)}`);
  return { id: String(p.id), key: String(p.key), name: String(p.name ?? p.key), lead: p.lead?.displayName };
}

/** Resolve `KEY:versionId` to project + version, verifying the version belongs to the project. */
export async function resolveRelease(projectKey: string, versionId: string, req: JiraRequester = defaultJira()): Promise<ReleaseRef> {
  const [project, version] = await Promise.all([getProject(projectKey, req), getVersion(versionId, req)]);
  if (version.projectId !== project.id) throw new AdapterError("not-found", 404, "Version does not belong to the project.");
  return { id: `${project.key}:${version.id}`, project, version };
}

const FIELDS = ["summary", "status", "priority", "assignee", "issuetype", "labels", "components", "issuelinks", "updated", "parent", "created"];

export interface RawIssue { key: string; fields: any }
export interface SearchResult { issues: RawIssue[]; truncated: boolean }

/** Enhanced JQL search with nextPageToken pagination; bounded by page and issue caps. */
export async function searchIssues(jql: string, req: JiraRequester = defaultJira(), fields: string[] = FIELDS): Promise<SearchResult> {
  const issues: RawIssue[] = [];
  let token: string | undefined;
  for (let page = 0; page < PAGE.maxPages; page++) {
    const body = JSON.stringify({ jql, fields, maxResults: PAGE.issues, ...(token ? { nextPageToken: token } : {}) });
    const res = await callWithPolicy((signal) => req(route`/rest/api/3/search/jql`, { method: "POST", headers: JSON_HEADERS, body, signal }));
    const data = await readJson(res);
    for (const i of data.issues ?? []) issues.push({ key: String(i.key), fields: i.fields ?? {} });
    token = data.nextPageToken;
    if (!token || data.isLast === true) return { issues: issues.slice(0, PAGE.maxIssues), truncated: issues.length > PAGE.maxIssues };
    if (issues.length >= PAGE.maxIssues) return { issues: issues.slice(0, PAGE.maxIssues), truncated: true };
  }
  return { issues, truncated: true };
}

const statusOf = (cat?: string): Issue["status"] => (cat === "done" ? "Done" : cat === "indeterminate" ? "In Progress" : "To Do");
const PRIORITIES: Record<string, Issue["priority"]> = { highest: "Highest", blocker: "Highest", high: "High", medium: "Medium", low: "Low", lowest: "Low" };
const PR_URL = /^https:\/\/(bitbucket\.org|github\.com)\/([^/]+)\/([^/]+)\/(?:pull-requests|pull)\/(\d+)/i;

/** Map a raw Jira issue to the core Issue. `critical` = priority Highest or label `critical`. */
export function mapIssue(raw: RawIssue, prIds: string[] = []): Issue {
  const f = raw.fields;
  const labels: string[] = (f.labels ?? []).map((l: string) => String(l).toLowerCase());
  const typeName = String(f.issuetype?.name ?? "Task");
  const type: Issue["type"] = (["Story", "Bug", "Task", "Epic", "Security"] as const).find((t) => t === typeName) ?? "Task";
  const priority = PRIORITIES[String(f.priority?.name ?? "").toLowerCase()] ?? "Medium";
  const blockedBy: string[] = [];
  for (const l of f.issuelinks ?? []) if (l.inwardIssue && String(l.type?.inward ?? "").toLowerCase() === "is blocked by") blockedBy.push(String(l.inwardIssue.key));
  const status = statusOf(f.status?.statusCategory?.key);
  return {
    key: raw.key, summary: String(f.summary ?? ""), type, status, priority,
    assignee: f.assignee?.displayName, critical: priority === "Highest" || labels.includes("critical"),
    isSecurity: type === "Security" || labels.includes("security"), component: String(f.components?.[0]?.name ?? "unspecified"),
    updated: String(f.updated ?? f.created ?? ""), epicKey: f.parent?.fields?.issuetype?.name === "Epic" ? String(f.parent.key) : undefined,
    blockedBy, prIds, convention: mapConvention(f, labels, typeName, status),
  };
}

/**
 * TrustLens conventions (docs/setup/JIRA_CONVENTIONS.md). Read from labels, the issue type name and linked issues
 * only; the linked issue's type and status come with the issue-link fields in the search response.
 */
function mapConvention(f: any, labels: string[], typeName: string, status: Issue["status"]): IssueConvention {
  const securityReview = labels.includes("security-review");
  const kind: IssueConvention["kind"] = typeName.toLowerCase() === "test" ? "test"
    : typeName.toLowerCase() === "approval" || labels.includes("release-approval") || securityReview ? "approval" : "change";
  const linkedDoneTest = (f.issuelinks ?? []).some((l: any) => {
    const other = l?.inwardIssue ?? l?.outwardIssue;
    return String(other?.fields?.issuetype?.name ?? "").toLowerCase() === "test" && other?.fields?.status?.statusCategory?.key === "done";
  });
  return {
    kind, securityReview, noCodeChange: labels.includes("no-code-change"),
    tested: labels.includes("tested") || linkedDoneTest,
    approved: labels.includes("approved") || (kind === "approval" && status === "Done"),
  };
}

/**
 * Pull request ids derived from Jira REMOTE LINKS only (documented endpoint). The Jira development
 * panel (dev-status) is not read because it has no documented Forge-callable API. An issue whose PR
 * is attached only through the dev panel will therefore look unlinked; docs/security call this out.
 */
export async function pullRequestLinks(key: string, req: JiraRequester = defaultJira()): Promise<string[]> {
  const data = await get(req, route`/rest/api/3/issue/${key}/remotelink`);
  const ids = new Set<string>();
  for (const l of Array.isArray(data) ? data : []) {
    const m = PR_URL.exec(String(l?.object?.url ?? ""));
    if (m) ids.add(`${m[1].toLowerCase()}/${m[2]}/${m[3]}#${m[4]}`);
  }
  return [...ids];
}

export async function fetchReleaseIssues(ref: ReleaseRef, req: JiraRequester = defaultJira()): Promise<{ issues: Issue[]; truncated: boolean; linkLookupFailed: boolean }> {
  const jql = `project = ${jqlString(ref.project.key)} AND fixVersion = ${jqlString(ref.version.name)} ORDER BY key ASC`;
  const { issues: raw, truncated } = await searchIssues(jql, req);
  let linkLookupFailed = false;
  const prMap = new Map<string, string[]>();
  const queue = [...raw];
  const worker = async () => {
    for (let r = queue.shift(); r; r = queue.shift()) {
      try { prMap.set(r.key, await pullRequestLinks(r.key, req)); } catch { linkLookupFailed = true; }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  return { issues: raw.map((r) => mapIssue(r, prMap.get(r.key) ?? [])), truncated, linkLookupFailed };
}

/** Incidents = issues in the project labelled `incident` created in the last 90 days. */
export async function fetchIncidents(ref: ReleaseRef, req: JiraRequester = defaultJira()): Promise<Incident[]> {
  const jql = `project = ${jqlString(ref.project.key)} AND labels = "incident" AND created >= -90d ORDER BY created DESC`;
  const { issues } = await searchIssues(jql, req);
  return issues.map((r) => ({
    id: r.key, title: String(r.fields.summary ?? ""), service: ref.project.name, module: String(r.fields.components?.[0]?.name ?? "unspecified"),
    occurred: String(r.fields.created ?? ""), correctiveActionDone: r.fields.status?.statusCategory?.key === "done",
  }));
}

/* ---------------- remediation issue creation ---------------- */

export const REMEDIATION_PROPERTY = "trustlens.remediation";

/** Stable short label for a remediation key (labels cannot contain spaces; keys can). */
export function keyLabel(key: string): string {
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < key.length; i++) {
    h1 = Math.imul(h1 ^ key.charCodeAt(i), 16777619) >>> 0;
    h2 = Math.imul(h2 + key.charCodeAt(i), 2246822519) >>> 0;
  }
  return `tl-${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`;
}

/** Search existing issues carrying the key label, then confirm the exact key via the stored property. */
export async function findExistingRemediation(projectKey: string, key: string, req: JiraRequester = defaultJira()): Promise<string | undefined> {
  const jql = `project = ${jqlString(projectKey)} AND labels = ${jqlString(keyLabel(key))} ORDER BY created ASC`;
  const { issues } = await searchIssues(jql, req, ["summary"]);
  for (const i of issues) {
    try {
      const prop = await get(req, route`/rest/api/3/issue/${i.key}/properties/${REMEDIATION_PROPERTY}`);
      if (prop?.value?.key === key) return i.key;
    } catch (e) {
      // Property absent (e.g. the property write failed after the issue was created): the 64-bit
      // label hash is still ours, so treat it as the existing issue rather than creating a duplicate.
      if (e instanceof AdapterError && e.kind === "not-found") return i.key;
      throw e;
    }
  }
  return undefined;
}

/** Map remediationKey -> Jira issue key for all TrustLens issues in a project (bounded, best effort). */
export async function listRemediationTickets(projectKey: string, req: JiraRequester = defaultJira()): Promise<Record<string, string>> {
  const { issues } = await searchIssues(`project = ${jqlString(projectKey)} AND labels = "trustlens" ORDER BY created ASC`, req, ["summary"]);
  const out: Record<string, string> = {};
  for (const i of issues.slice(0, 50)) {
    try {
      const prop = await get(req, route`/rest/api/3/issue/${i.key}/properties/${REMEDIATION_PROPERTY}`);
      if (typeof prop?.value?.key === "string") out[prop.value.key] = i.key;
    } catch { /* not a TrustLens-managed issue */ }
  }
  return out;
}

export async function canCreateIssues(projectKey: string, req: JiraRequester = defaultJira()): Promise<boolean> {
  const q = new URLSearchParams({ projectKey: validateProjectKey(projectKey), permissions: "CREATE_ISSUES" });
  const data = await get(req, route`/rest/api/3/mypermissions?${q}`);
  return data?.permissions?.CREATE_ISSUES?.havePermission === true;
}

const adf = (lines: string[]) => ({ type: "doc", version: 1, content: lines.map((t) => ({ type: "paragraph", content: [{ type: "text", text: t }] })) });

export interface CreatedIssue { key: string; linked: boolean }

/** Creates the issue, the audit property, and (best effort) a "Relates" link to the source issue. */
export async function createRemediationIssue(
  projectKey: string, item: RemediationItem, audit: { actor: string; at: string; releaseId: string }, req: JiraRequester = defaultJira(),
): Promise<CreatedIssue> {
  const body = JSON.stringify({
    fields: {
      project: { key: validateProjectKey(projectKey) },
      issuetype: { name: "Task" },
      summary: `[TrustLens ${item.priority}] ${item.title}`.slice(0, 250),
      labels: ["trustlens", keyLabel(item.key)],
      description: adf([
        `Created by TrustLens after explicit user confirmation. Release: ${audit.releaseId}. Finding: ${item.findingId}.`,
        `Why it matters: ${item.whyItMatters}`, `Action: ${item.action}`, `Suggested owner: ${item.owner}`,
        `Evidence ids: ${item.evidenceIds.join(", ")}`,
      ]),
    },
  });
  const res = await callWithPolicy((signal) => req(route`/rest/api/3/issue`, { method: "POST", headers: JSON_HEADERS, body, signal }));
  const key = String((await readJson(res)).key);
  await callWithPolicy((signal) => req(route`/rest/api/3/issue/${key}/properties/${REMEDIATION_PROPERTY}`, {
    method: "PUT", headers: JSON_HEADERS, signal,
    body: JSON.stringify({ key: item.key, releaseId: audit.releaseId, findingId: item.findingId, actor: audit.actor, at: audit.at, priority: item.priority }),
  }));
  let linked = false;
  const candidate = item.findingId.split(":")[1] ?? "";
  if (/^[A-Z][A-Z0-9_]+-\d+$/.test(candidate)) {
    try {
      await callWithPolicy((signal) => req(route`/rest/api/3/issueLink`, {
        method: "POST", headers: JSON_HEADERS, signal,
        body: JSON.stringify({ type: { name: "Relates" }, inwardIssue: { key }, outwardIssue: { key: candidate } }),
      }));
      linked = true;
    } catch { /* convenience only: the issue and its audit property already exist */ }
  }
  return { key, linked };
}
