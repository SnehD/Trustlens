/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ jira: undefined as any, confluence: undefined as any }));
vi.mock("@forge/api", async () => {
  const h = await import("./helpers");
  return { route: h.fakeRoute, asUser: () => ({ requestJira: (...a: any[]) => state.jira(...a), requestConfluence: (...a: any[]) => state.confluence(...a) }) };
});

import { assess, createDemoDataset } from "../../src/core";
import { handler } from "../../src/backend/index";
import { __resetDemoStores } from "../../src/backend/service";
import { http } from "../../src/backend/adapters/common";
import { healthyConfluence, healthyJira } from "./helpers";

const call = (functionKey: string, payload?: unknown, accountId = "acc-1") => handler({ call: { functionKey, payload }, context: {} } as any, { principal: { accountId } } as any) as Promise<any>;

beforeEach(() => { http.sleep = async () => undefined; __resetDemoStores(); });
afterEach(() => { delete process.env.TRUSTLENS_DEMO; });

describe("resolvers in DEMO mode", () => {
  beforeEach(() => { process.env.TRUSTLENS_DEMO = "true"; });

  it("getReleases returns the documented shape labelled DEMO", async () => {
    const r = await call("getReleases");
    expect(r.dataSource).toBe("DEMO");
    expect(r.releases).toHaveLength(3);
    expect(r.releases[0]).toMatchObject({ id: expect.any(String), name: expect.any(String), service: expect.any(String), status: expect.any(String), riskScore: expect.any(Number), riskBand: expect.any(String), version: expect.any(String), project: expect.any(String) });
    expect(r.releases.find((x: any) => x.id === "2026.42").status).toBe("BLOCKED");
  });

  it("getAssessment returns dataset, assessment, graph, ledger, plan", async () => {
    const r = await call("getAssessment", { releaseId: "2026.42" });
    expect(Object.keys(r).sort()).toEqual(["assessment", "dataset", "graph", "ledger", "plan"]);
    expect(r.dataset.dataSource).toBe("DEMO");
    expect(r.assessment.riskScore).toBe(assess(createDemoDataset("2026.42")).riskScore);
    expect(r.plan.length).toBeGreaterThan(0);
  });

  it("askDetective answers deterministically and reports provider fallback", async () => {
    const r = await call("askDetective", { releaseId: "2026.42", question: "Is this release safe to ship?", provider: "deterministic" });
    expect(r.provider).toBe("deterministic");
    expect(r.directAnswer).toBeTruthy();
    const ext = await call("askDetective", { releaseId: "2026.42", question: "What is missing?", provider: "external" });
    expect(ext.provider).toBe("deterministic");
    expect(ext.providerNote).toMatch(/unavailable/i);
  });

  it("createRemediationIssue needs confirmation and is idempotent", async () => {
    const b = await call("getAssessment", { releaseId: "2026.42" });
    const findingId = b.assessment.findings[0].id;
    const no = await call("createRemediationIssue", { releaseId: "2026.42", findingId, confirmed: false });
    expect(no).toMatchObject({ created: false, confirmationRequired: true });
    const a = await call("createRemediationIssue", { releaseId: "2026.42", findingId, confirmed: true });
    const c = await call("createRemediationIssue", { releaseId: "2026.42", findingId, confirmed: true });
    expect(a.created).toBe(true);
    expect(c).toMatchObject({ created: false, issueKey: a.issueKey });
  });

  it("getIntegrationStatus returns 7 statuses, all non-verified in demo", async () => {
    const { statuses: r } = await call("getIntegrationStatus");
    expect(r).toHaveLength(7);
    expect(r.every((s: any) => s.verified === false)).toBe(true);
    expect(r.find((s: any) => s.id === "forge").state).toBe("DEMO");
  });

  it("accepts the UI payloads: config + dispositions, answer wrapper, item-based create with result wrapper", async () => {
    const base = await call("getAssessment", { releaseId: "2026.42" });
    const fid = base.assessment.findings[0].id;
    const dis = await call("getAssessment", { releaseId: "2026.42", config: { freshnessThresholdDays: 30 }, dispositions: { [fid]: { state: "dismissed", reason: "accepted risk" } } });
    expect(dis.assessment.activeFindings.length).toBe(base.assessment.activeFindings.length - 1);
    const ans = await call("askDetective", { releaseId: "2026.42", question: "What is missing?", provider: "deterministic" });
    expect(ans.answer.directAnswer).toBe(ans.directAnswer);
    const item = base.plan.find((p: any) => p.findingId === fid);
    const c = await call("createRemediationIssue", { releaseId: "2026.42", item, confirmed: true });
    expect(c.result).toEqual({ created: true, issueKey: c.issueKey, message: c.message });
  });

  it.each([
    ["getAssessment", { releaseId: "2026.42", config: { freshnessThresholdDays: -5 } }],
    ["getAssessment", { releaseId: "2026.42", config: { severityWeights: { high: "lots" } } }],
    ["getAssessment", { releaseId: "2026.42", dispositions: { "R1:X": { state: "weird" } } }],
    ["getAssessment", { releaseId: "'; DROP TABLE" }],
    ["getAssessment", { releaseId: 42 }],
    ["getAssessment", {}],
    ["getAssessment", { releaseId: "2026.99" }],
    ["askDetective", { releaseId: "2026.42", question: "x".repeat(501) }],
    ["askDetective", { releaseId: "2026.42", question: "   " }],
    ["askDetective", { releaseId: "2026.42", question: "ok", provider: "evil-llm" }],
    ["createRemediationIssue", { releaseId: "2026.42", findingId: "nope", confirmed: true }],
  ])("rejects invalid input to %s %j safely", async (fn, payload) => {
    const r = await call(fn, payload);
    expect(r.ok).toBe(false);
    expect(["INVALID_INPUT", "NOT_FOUND"]).toContain(r.error.code);
    expect(JSON.stringify(r)).not.toMatch(/\bat \S+\.(ts|js):\d+|stack|node_modules/);
  });
});

describe("resolvers in LIVE mode (mocked Atlassian)", () => {
  beforeEach(() => { state.jira = healthyJira().fn; state.confluence = healthyConfluence().fn; });

  it("getReleases is labelled LIVE and judged from Jira evidence (an untested critical change blocks)", async () => {
    const r = await call("getReleases");
    expect(r.dataSource).toBe("LIVE");
    expect(r.releases).toHaveLength(1);
    expect(r.releases[0]).toMatchObject({ id: "PLAT:10001", name: "2026.9", service: "Platform", status: "BLOCKED" });
  });

  it("getAssessment returns a LIVE Jira-native bundle; unconfigured sources are recorded, not unreadable", async () => {
    const r = await call("getAssessment", { releaseId: "PLAT:10001" });
    expect(r.dataset.dataSource).toBe("LIVE");
    expect(r.assessment.dataSource).toBe("LIVE");
    expect(r.assessment.status).toBe("BLOCKED");
    expect(r.dataset.jiraNative).toBe(true);
    expect(r.dataset.notConfigured).toContain("bitbucket");
    expect(r.dataset.unavailable).toEqual([]);
  });

  it("getAssessment is UNKNOWN (never READY) when Jira issues cannot be read", async () => {
    state.jira = healthyJira([["POST", /search\/jql/, () => ({ status: 500 })]]).fn;
    const r = await call("getAssessment", { releaseId: "PLAT:10001" });
    expect(r.assessment.status).toBe("UNKNOWN");
    expect(r.dataset.unavailable).toContain("jira");
  });

  it("rejects demo ids in live mode", async () => {
    const r = await call("getAssessment", { releaseId: "2026.42" });
    expect(r).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });
  });

  it("maps a 403 from Jira to PERMISSION_REQUIRED with a safe message", async () => {
    state.jira = healthyJira([["GET", /\/project\/PLAT$/, () => ({ status: 403, body: { message: "token=abc" } })]]).fn;
    const r = await call("getAssessment", { releaseId: "PLAT:10001" });
    expect(r).toMatchObject({ ok: false, error: { code: "PERMISSION_REQUIRED" } });
    expect(JSON.stringify(r)).not.toContain("token");
  });

  it("hides unexpected internal errors", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    state.jira = () => { throw new TypeError("boom Bearer abcdef1234567890 at /srv/x.js:1"); };
    const r = await call("getAssessment", { releaseId: "PLAT:10001" });
    expect(r.ok).toBe(false);
    expect(JSON.stringify(r)).not.toMatch(/boom|abcdef|srv/);
    expect(spy.mock.calls.join(" ")).not.toContain("abcdef");
    spy.mockRestore();
  });

  it("getIntegrationStatus is derived from real probes", async () => {
    const { statuses } = await call("getIntegrationStatus");
    const by = Object.fromEntries(statuses.map((s: any) => [s.id, s]));
    expect(by.jira).toMatchObject({ state: "CONNECTED", verified: true });
    expect(by.bitbucket.state).toBe("NOT CONFIGURED");
    expect(by["teamwork-graph"].verified).toBe(false);
    expect(by.rovo.verified).toBe(false);
  });
});
