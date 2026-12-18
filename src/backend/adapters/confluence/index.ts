/* eslint-disable @typescript-eslint/no-explicit-any -- upstream Atlassian JSON is untyped; it is mapped to core types immediately */
/**
 * Confluence adapter: CQL search for rollback / runbook pages via GET /wiki/rest/api/search
 * (classic scope `search:confluence`). Runs as the current user. A runbook is `verified` only if the
 * page carries the Confluence label `rollback-verified`; TrustLens never assumes a runbook was tested.
 * Page URLs are not invented: none is attached to DocRecord (the core type has no URL field).
 */
import { asUser, route } from "@forge/api";
import type { DocRecord } from "../../../core";
import { callWithPolicy, readJson, type HttpLike } from "../common";

type Route = ReturnType<typeof route>;
export type ConfluenceRequester = (r: Route, init?: { headers?: Record<string, string>; signal?: AbortSignal }) => Promise<HttpLike>;
export const defaultConfluence = (): ConfluenceRequester => asUser().requestConfluence as unknown as ConfluenceRequester;

const LIMIT = 25;
const MAX_PAGES = 8;

export interface SearchHit { id: string; title: string; lastModified?: string }

export async function cqlSearch(cql: string, req: ConfluenceRequester = defaultConfluence()): Promise<SearchHit[]> {
  const hits: SearchHit[] = [];
  let start = 0;
  for (let page = 0; page < MAX_PAGES; page++) {
    const q = new URLSearchParams({ cql, limit: String(LIMIT), start: String(start) });
    const data = await readJson(await callWithPolicy((signal) => req(route`/wiki/rest/api/search?${q}`, { headers: { Accept: "application/json" }, signal })));
    const results: any[] = data.results ?? [];
    for (const r of results) {
      const id = String(r.content?.id ?? "");
      if (id) hits.push({ id, title: String(r.title ?? r.content?.title ?? ""), lastModified: r.lastModified ?? r.content?.history?.lastUpdated?.when });
    }
    start += results.length;
    const total = typeof data.totalSize === "number" ? data.totalSize : undefined;
    if (!results.length || results.length < LIMIT || (total !== undefined && start >= total)) break;
  }
  return hits;
}

/**
 * Rollback and runbook pages (title contains "rollback"/"runbook", or the page carries the label `rollback`)
 * whose title mentions the release service or release name. `rollback-verified` marks a page as tested.
 */
export async function findRollbackDocs(service: string, releaseName: string, req: ConfluenceRequester = defaultConfluence()): Promise<DocRecord[]> {
  const [all, verified, labelled] = await Promise.all([
    cqlSearch('type = page AND (title ~ "rollback" OR title ~ "runbook" OR label = "rollback")', req),
    cqlSearch('type = page AND label = "rollback-verified"', req),
    cqlSearch('type = page AND label = "rollback"', req),
  ]);
  const verifiedIds = new Set(verified.map((v) => v.id));
  const labelledIds = new Set(labelled.map((v) => v.id));
  const needles = [service, releaseName].map((s) => s.toLowerCase()).filter(Boolean);
  return all
    .filter((h) => needles.some((n) => h.title.toLowerCase().includes(n)))
    .map((h) => ({
      id: h.id, title: h.title, kind: /rollback/i.test(h.title) || labelledIds.has(h.id) ? ("rollback" as const) : ("runbook" as const),
      service, verified: verifiedIds.has(h.id), updated: h.lastModified ?? "",
    }));
}

/** Cheap capability probe (one CQL request, limit 1). */
export async function probeConfluence(req: ConfluenceRequester = defaultConfluence()): Promise<void> {
  const q = new URLSearchParams({ cql: "type = page", limit: "1" });
  await callWithPolicy((signal) => req(route`/wiki/rest/api/search?${q}`, { headers: { Accept: "application/json" }, signal }));
}
