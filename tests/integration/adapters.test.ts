import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@forge/api", async () => {
  const h = await import("./helpers");
  const nope = async () => { throw new Error("unexpected default client use"); };
  return { route: h.fakeRoute, asUser: () => ({ requestJira: nope, requestConfluence: nope }) };
});

import { assess, integrationStatuses } from "../../src/core";
import { AdapterError, callWithPolicy, http } from "../../src/backend/adapters/common";
import { cqlSearch } from "../../src/backend/adapters/confluence";
import { listVersions, searchIssues } from "../../src/backend/adapters/jira";
import { buildLiveDataset, capabilities } from "../../src/backend/adapters/live";
import { bitbucketCapability } from "../../src/backend/adapters/bitbucket";
import { unavailableTeamworkGraph } from "../../src/backend/adapters/teamwork-graph";
import { healthyConfluence, healthyJira, makeFake, res } from "./helpers";

beforeEach(() => { http.sleep = async () => undefined; });

describe("pagination", () => {
  it("lists project versions across 3 pages", async () => {
    const fake = makeFake([["GET", /\/project\/PLAT\/version$/, (c) => {
      const start = Number(c.query.get("startAt"));
      const page = start / 2;
      return { status: 200, body: { values: [{ id: `${page * 2 + 1}`, name: `v${page * 2 + 1}`, projectId: "1" }, { id: `${page * 2 + 2}`, name: `v${page * 2 + 2}`, projectId: "1" }], isLast: page === 2 } };
    }]]);
    const v = await listVersions("PLAT", fake.fn);
    expect(v).toHaveLength(6);
    expect(fake.calls).toHaveLength(3);
  });

  it("searches issues across 3 pages with nextPageToken", async () => {
    const jira = healthyJira();
    const r = await searchIssues('project = "PLAT"', jira.fn);
    expect(r.issues.map((i) => i.key)).toEqual(["PLAT-1", "PLAT-2", "PLAT-3", "PLAT-4", "PLAT-5"]);
    expect(r.truncated).toBe(false);
    expect(jira.calls.filter((c) => c.path.endsWith("/search/jql"))).toHaveLength(3);
    expect(jira.calls[1].body.nextPageToken).toBe("p2");
  });

  it("paginates Confluence search by start offset", async () => {
    const fake = makeFake([["GET", /\/search$/, (c) => {
      const start = Number(c.query.get("start"));
      const n = start === 50 ? 3 : 25;
      return { status: 200, body: { results: Array.from({ length: n }, (_, i) => ({ content: { id: `${start + i}` }, title: `t${start + i}` })), totalSize: 53 } };
    }]]);
    expect(await cqlSearch("type = page", fake.fn)).toHaveLength(53);
    expect(fake.calls).toHaveLength(3);
  });
});

describe("failure mapping", () => {
  it.each([401, 403])("maps %i to PERMISSION REQUIRED", async (status) => {
    const jira = makeFake([["GET", /project\/search/, () => ({ status })]]);
    const conf = healthyConfluence();
    const caps = await capabilities({ jira: jira.fn, confluence: conf.fn });
    expect(caps.jira).toBe("denied");
    const s = integrationStatuses(caps).find((x) => x.id === "jira")!;
    expect(s.state).toBe("PERMISSION REQUIRED");
    expect(s.verified).toBe(false);
  });

  it("maps Confluence 403 to PERMISSION REQUIRED", async () => {
    const caps = await capabilities({ jira: healthyJira().fn, confluence: makeFake([["GET", /search/, () => ({ status: 403 })]]).fn });
    expect(caps.confluence).toBe("denied");
    expect(integrationStatuses(caps).find((x) => x.id === "confluence")!.state).toBe("PERMISSION REQUIRED");
  });

  it("maps 500 to UNAVAILABLE", async () => {
    const caps = await capabilities({ jira: makeFake([["GET", /project\/search/, () => ({ status: 500 })]]).fn, confluence: healthyConfluence().fn });
    expect(caps.jira).toBe("error");
    expect(integrationStatuses(caps).find((x) => x.id === "jira")!.state).toBe("UNAVAILABLE");
  });

  it("retries 429 honouring Retry-After, then succeeds", async () => {
    const waits: number[] = [];
    http.sleep = async (ms) => { waits.push(ms); };
    let n = 0;
    const fake = makeFake([["GET", /project\/search/, () => (++n < 3 ? { status: 429, headers: { "retry-after": "2" } } : { status: 200, body: { values: [], isLast: true } })]]);
    const r = await callWithPolicy(() => fake.fn({ value: "/rest/api/3/project/search" }));
    expect(r.ok).toBe(true);
    expect(fake.calls).toHaveLength(3);
    expect(waits).toEqual([2000, 2000]);
  });

  it("gives up after bounded 429 retries", async () => {
    const fake = makeFake([["GET", /x/, () => ({ status: 429 })]]);
    await expect(callWithPolicy(() => fake.fn({ value: "/x" }), { maxRetries: 2 })).rejects.toMatchObject({ kind: "error", status: 429 });
    expect(fake.calls).toHaveLength(3);
  });

  it("times out a hanging request", async () => {
    await expect(callWithPolicy(() => new Promise(() => undefined), { timeoutMs: 20 })).rejects.toMatchObject({ kind: "timeout" });
  });

  it("does not retry non-429 errors and never leaks upstream bodies", async () => {
    const fake = makeFake([["GET", /x/, () => ({ status: 500, body: { secret: "Bearer abcdef1234567890" } })]]);
    const err = await callWithPolicy(() => fake.fn({ value: "/x" })).catch((e) => e);
    expect(err).toBeInstanceOf(AdapterError);
    expect(err.message).not.toContain("abcdef");
    expect(fake.calls).toHaveLength(1);
  });

  it("network failures become AdapterError(error)", async () => {
    await expect(callWithPolicy(async () => { throw new Error("socket hang up token=abc"); })).rejects.toMatchObject({ kind: "error" });
    expect(res(200).ok).toBe(true);
  });
});

describe("live dataset", () => {
  it("is labelled LIVE, maps Jira data and never invents URLs", async () => {
    const { dataset } = await buildLiveDataset("PLAT:10001", { jira: healthyJira().fn, confluence: healthyConfluence().fn });
    expect(dataset.dataSource).toBe("LIVE");
    expect(dataset.release).toMatchObject({ id: "PLAT:10001", name: "2026.9", project: "PLAT", service: "Platform", owner: "Pat Lead" });
    expect(dataset.issues).toHaveLength(5);
    expect(dataset.issues[0]).toMatchObject({ key: "PLAT-1", critical: true, status: "Done" });
    expect(dataset.issues[0].prIds).toEqual(["bitbucket.org/acme/svc#1"]);
    expect(dataset.issues[4].prIds).toEqual([]);
    expect(dataset.docs).toHaveLength(1);
    expect(dataset.docs[0]).toMatchObject({ kind: "rollback", verified: false });
    const a = assess(dataset);
    expect(a.evidence.every((e) => e.url === undefined)).toBe(true);
    expect(JSON.stringify(dataset)).not.toMatch(/https?:\/\//);
    expect(dataset.pullRequests).toEqual([]);
    expect(dataset.teamwork?.dataSource).toBe("UNAVAILABLE");
  });

  it("records unreadable sources and yields UNKNOWN, never READY", async () => {
    const conf = makeFake([["GET", /search/, () => ({ status: 403 })]]);
    const { dataset, notes } = await buildLiveDataset("PLAT:10001", { jira: healthyJira().fn, confluence: conf.fn });
    expect(dataset.unavailable).toEqual(["confluence"]);
    expect(dataset.notConfigured).toEqual(expect.arrayContaining(["bitbucket", "ci", "security-scan"]));
    expect(notes.join(" ")).toMatch(/Confluence/);
    const a = assess(dataset);
    expect(a.status).toBe("UNKNOWN");
    expect(a.status).not.toBe("READY");
  });

  it("marks jira unavailable when the issue search fails", async () => {
    const jira = healthyJira([["POST", /search\/jql/, () => ({ status: 500 })]]);
    const { dataset } = await buildLiveDataset("PLAT:10001", { jira: jira.fn, confluence: healthyConfluence().fn });
    expect(dataset.unavailable).toContain("jira");
    expect(dataset.issues).toEqual([]);
    expect(assess(dataset).status).toBe("UNKNOWN");
  });

  it("marks jira unavailable when the issue scope is truncated", async () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => ({ key: `PLAT-${i + 1}`, fields: { summary: "s" } }));
    const jira = healthyJira([["POST", /search\/jql/, () => ({ status: 200, body: { issues: many(50), nextPageToken: "more" } })]]);
    const { dataset } = await buildLiveDataset("PLAT:10001", { jira: jira.fn, confluence: healthyConfluence().fn });
    expect(dataset.issues.length).toBeLessThanOrEqual(300);
    expect(dataset.unavailable).toContain("jira");
  });

  it("fails (does not fabricate) when the release itself cannot be read", async () => {
    const jira = makeFake([["GET", /.*/, () => ({ status: 403 })]]);
    await expect(buildLiveDataset("PLAT:10001", { jira: jira.fn, confluence: healthyConfluence().fn })).rejects.toMatchObject({ kind: "denied" });
  });

  it("rejects a version that belongs to another project", async () => {
    const jira = healthyJira([["GET", /version\/10001$/, () => ({ status: 200, body: { id: "10001", name: "x", projectId: "99999" } })]]);
    await expect(buildLiveDataset("PLAT:10001", { jira: jira.fn, confluence: healthyConfluence().fn })).rejects.toMatchObject({ kind: "not-found" });
  });
});

describe("capabilities", () => {
  it("is honest about bitbucket, rovo, teamwork graph and llm", async () => {
    const caps = await capabilities({ jira: healthyJira().fn, confluence: healthyConfluence().fn });
    expect(caps).toMatchObject({ mode: "forge", jira: "ok", confluence: "ok", bitbucket: "not-configured", rovo: "not-enabled", teamworkGraph: "not-enabled", llm: "not-enabled" });
    const st = Object.fromEntries(integrationStatuses(caps).map((s) => [s.id, s.state]));
    expect(st).toMatchObject({ jira: "CONNECTED", confluence: "CONNECTED", bitbucket: "NOT CONFIGURED", rovo: "NOT CONFIGURED", "teamwork-graph": "NOT CONFIGURED" });
    expect(bitbucketCapability()).toBe("not-configured");
    expect((await unavailableTeamworkGraph.getContext("PLAT")).dataSource).toBe("UNAVAILABLE");
  });
});
