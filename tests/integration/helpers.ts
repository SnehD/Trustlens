/* eslint-disable @typescript-eslint/no-explicit-any -- test doubles for untyped Atlassian JSON */
/** Test doubles: a fake Atlassian REST surface and a `route` tag compatible with @forge/api's. */

export type FakeRoute = { value: string };

/** Mirrors @forge/api `route`: path params are URL-encoded, URLSearchParams are appended as-is. */
export function fakeRoute(strings: TemplateStringsArray, ...params: unknown[]): FakeRoute {
  let out = strings[0];
  params.forEach((p, i) => {
    const prev = strings[i];
    if (p instanceof URLSearchParams) out += p.toString();
    else if (typeof p === "object" && p && "value" in p) out += (p as FakeRoute).value;
    else out += prev.endsWith("?") ? String(p) : encodeURIComponent(String(p));
    out += strings[i + 1];
  });
  return { value: out };
}

export interface Call { method: string; path: string; query: URLSearchParams; body: any }
export type Reply = { status: number; body?: any; headers?: Record<string, string>; hang?: boolean };
export type Handler = (c: Call) => Reply | undefined | Promise<Reply | undefined>;

export function res(status: number, body?: any, headers: Record<string, string> = {}) {
  return {
    ok: status >= 200 && status < 300, status,
    headers: { get: (n: string) => headers[n.toLowerCase()] ?? null },
    json: async () => body, text: async () => JSON.stringify(body ?? ""),
  };
}

/** Fake product requester. First matching [method, regexp] handler wins; unmatched = 404. */
export function makeFake(handlers: Array<[string, RegExp, Handler]>) {
  const calls: Call[] = [];
  const fn = async (r: FakeRoute, init?: { method?: string; body?: string }) => {
    const [path, qs = ""] = r.value.split("?");
    const call: Call = { method: init?.method ?? "GET", path, query: new URLSearchParams(qs), body: init?.body ? JSON.parse(init.body) : undefined };
    calls.push(call);
    for (const [m, re, h] of handlers) {
      if (m === call.method && re.test(path)) {
        const reply = await h(call);
        if (!reply) continue;
        if (reply.hang) return new Promise<never>(() => undefined);
        return res(reply.status, reply.body, reply.headers);
      }
    }
    return res(404, {});
  };
  return { fn: fn as any, calls, count: (method: string, re: RegExp) => calls.filter((c) => c.method === method && re.test(c.path)).length };
}

const jiraIssue = (n: number, extra: Record<string, unknown> = {}) => ({
  key: `PLAT-${n}`,
  fields: {
    summary: `Issue ${n}`, status: { statusCategory: { key: "done" } }, priority: { name: n === 1 ? "Highest" : "Medium" },
    issuetype: { name: "Story" }, labels: [], components: [{ name: "api" }], issuelinks: [], updated: "2026-11-20T10:00:00.000Z", created: "2026-11-01T10:00:00.000Z", ...extra,
  },
});

/** A complete, healthy fake Jira + Confluence for project PLAT / version 10001 ("2026.9"). Issues come in 3 pages. */
export function healthyJira(overrides: Array<[string, RegExp, Handler]> = []) {
  const pages: Record<string, { issues: any[]; next?: string }> = {
    p1: { issues: [jiraIssue(1), jiraIssue(2)], next: "p2" },
    p2: { issues: [jiraIssue(3), jiraIssue(4)], next: "p3" },
    p3: { issues: [jiraIssue(5)] },
  };
  return makeFake([
    ...overrides,
    ["GET", /^\/rest\/api\/3\/project\/PLAT$/, () => ({ status: 200, body: { id: "10000", key: "PLAT", name: "Platform", lead: { displayName: "Pat Lead" } } })],
    ["GET", /^\/rest\/api\/3\/version\/10001$/, () => ({ status: 200, body: { id: "10001", name: "2026.9", projectId: "10000", released: false, releaseDate: "2026-12-01" } })],
    ["POST", /^\/rest\/api\/3\/search\/jql$/, (c) => {
      const jql: string = c.body.jql;
      if (jql.includes('labels = "incident"')) return { status: 200, body: { issues: [], isLast: true } };
      if (jql.includes('labels = "trustlens"')) return { status: 200, body: { issues: [], isLast: true } };
      if (/labels = "tl-/.test(jql)) return { status: 200, body: { issues: [], isLast: true } };
      const p = pages[c.body.nextPageToken ?? "p1"];
      return { status: 200, body: { issues: p.issues, ...(p.next ? { nextPageToken: p.next } : { isLast: true }) } };
    }],
    ["GET", /^\/rest\/api\/3\/issue\/PLAT-(\d+)\/remotelink$/, (c) => {
      const n = Number(/PLAT-(\d+)/.exec(c.path)![1]);
      return { status: 200, body: n <= 2 ? [{ object: { url: `https://bitbucket.org/acme/svc/pull-requests/${n}`, title: "PR" } }] : [] };
    }],
    ["GET", /^\/rest\/api\/3\/mypermissions$/, () => ({ status: 200, body: { permissions: { CREATE_ISSUES: { havePermission: true } } } })],
    ["POST", /^\/rest\/api\/3\/issue$/, () => ({ status: 201, body: { key: "PLAT-99", id: "99" } })],
    ["PUT", /^\/rest\/api\/3\/issue\/PLAT-99\/properties\/trustlens\.remediation$/, () => ({ status: 204 })],
    ["POST", /^\/rest\/api\/3\/issueLink$/, () => ({ status: 201 })],
    ["GET", /^\/rest\/api\/3\/project\/search$/, () => ({ status: 200, body: { values: [{ id: "10000", key: "PLAT", name: "Platform" }], isLast: true } })],
    ["GET", /^\/rest\/api\/3\/project\/PLAT\/version$/, () => ({ status: 200, body: { values: [{ id: "10001", name: "2026.9", projectId: "10000", released: false }], isLast: true } })],
  ]);
}

export function healthyConfluence(overrides: Array<[string, RegExp, Handler]> = []) {
  return makeFake([
    ...overrides,
    ["GET", /^\/wiki\/rest\/api\/search$/, (c) => {
      const cql = c.query.get("cql") ?? "";
      if (cql.includes("rollback-verified")) return { status: 200, body: { results: [], size: 0, totalSize: 0 } };
      if (cql.includes("rollback")) return { status: 200, body: { results: [{ content: { id: "555" }, title: "Platform rollback runbook", lastModified: "2026-11-10T00:00:00.000Z" }], size: 1, totalSize: 1 } };
      return { status: 200, body: { results: [], size: 0, totalSize: 0 } };
    }],
  ]);
}
