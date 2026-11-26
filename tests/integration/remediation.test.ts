/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@forge/api", async () => {
  const h = await import("./helpers");
  const nope = async () => { throw new Error("unexpected default client use"); };
  return { route: h.fakeRoute, asUser: () => ({ requestJira: nope, requestConfluence: nope }) };
});

import { http } from "../../src/backend/adapters/common";
import { __resetDemoStores, createRemediationIssue, getAssessment, type Ctx } from "../../src/backend/service";
import { healthyConfluence, healthyJira, type Handler } from "./helpers";

beforeEach(() => { http.sleep = async () => undefined; __resetDemoStores(); });

/** Stateful fake: after the first create, label search and property reads see the created issue. */
function statefulJira(extra: Array<[string, RegExp, Handler]> = []) {
  let stored: any;
  const jira = healthyJira([
    ...extra,
    ["PUT", /PLAT-99\/properties\/trustlens\.remediation$/, (c) => { stored = c.body; return { status: 204 }; }],
    ["GET", /PLAT-99\/properties\/trustlens\.remediation$/, () => (stored ? { status: 200, body: { key: "trustlens.remediation", value: stored } } : { status: 404 })],
    ["POST", /search\/jql$/, (c) => (stored && /labels = "(tl-|trustlens")/.test(c.body.jql) ? { status: 200, body: { issues: [{ key: "PLAT-99", fields: {} }], isLast: true } } : undefined)],
  ]);
  const ctx: Ctx = { accountId: "acc-1", demo: false, live: { jira: jira.fn, confluence: healthyConfluence().fn } };
  return { jira, ctx };
}
const creates = (j: ReturnType<typeof healthyJira>) => j.count("POST", /^\/rest\/api\/3\/issue$/);
const FINDING = "R1:PLAT-3";
const payload = { releaseId: "PLAT:10001", findingId: FINDING, confirmed: true };

describe("remediation issue creation (live)", () => {
  it("requires explicit confirmation and touches nothing when absent", async () => {
    const { jira, ctx } = statefulJira();
    for (const confirmed of [false, undefined, "true", 1, null]) {
      const r = await createRemediationIssue({ ...payload, confirmed }, ctx);
      expect(r).toMatchObject({ created: false, issueKey: "", confirmationRequired: true });
    }
    expect(jira.calls).toHaveLength(0);
  });

  it("creates once, then returns the existing issue (call twice -> 1 Jira create)", async () => {
    const { jira, ctx } = statefulJira();
    const first = await createRemediationIssue(payload, ctx);
    expect(first).toMatchObject({ created: true, issueKey: "PLAT-99", dataSource: "LIVE" });
    expect(first.audit).toHaveLength(1);
    expect(first.audit[0]).toMatchObject({ actor: "acc-1", action: "create-remediation-issue", target: "PLAT-99" });
    const second = await createRemediationIssue(payload, ctx);
    expect(second).toMatchObject({ created: false, issueKey: "PLAT-99" });
    expect(second.audit).toEqual([]);
    expect(creates(jira)).toBe(1);
    const post = jira.calls.find((c) => c.method === "POST" && c.path === "/rest/api/3/issue")!;
    expect(post.body.fields.labels).toContain("trustlens");
    expect(post.body.fields.project).toEqual({ key: "PLAT" });
    expect(jira.calls.some((c) => c.method === "PUT" && c.path.endsWith("trustlens.remediation"))).toBe(true);
    expect(jira.calls.some((c) => c.path === "/rest/api/3/issueLink")).toBe(true);
  });

  it("serialises concurrent double-clicks into one create", async () => {
    const { jira, ctx } = statefulJira();
    const [a, b] = await Promise.all([createRemediationIssue(payload, ctx), createRemediationIssue(payload, ctx)]);
    expect(a.issueKey).toBe("PLAT-99");
    expect(b.issueKey).toBe("PLAT-99");
    expect(creates(jira)).toBe(1);
  });

  it("detects a duplicate already in Jira (label + property) and does not create", async () => {
    let key = "";
    const { jira, ctx } = statefulJira([
      ["GET", /PLAT-50\/properties\/trustlens\.remediation$/, () => ({ status: 200, body: { value: { key } } })],
      ["POST", /search\/jql$/, (c) => (/labels = "tl-/.test(c.body.jql) ? { status: 200, body: { issues: [{ key: "PLAT-50", fields: {} }], isLast: true } } : undefined)],
    ]);
    const plan = (await getAssessment("PLAT:10001", ctx)).plan.find((p) => p.findingId === FINDING)!;
    key = plan.key;
    const r = await createRemediationIssue(payload, ctx);
    expect(r).toMatchObject({ created: false, issueKey: "PLAT-50" });
    expect(creates(jira)).toBe(0);
  });

  it("shows ticketed status in the plan after creation", async () => {
    const { ctx } = statefulJira();
    await createRemediationIssue(payload, ctx);
    const plan = (await getAssessment("PLAT:10001", ctx)).plan.find((p) => p.findingId === FINDING)!;
    expect(plan).toMatchObject({ status: "ticketed", relatedIssue: "PLAT-99" });
  });

  it("refuses when the user cannot create issues", async () => {
    const { jira, ctx } = statefulJira([["GET", /mypermissions$/, () => ({ status: 200, body: { permissions: { CREATE_ISSUES: { havePermission: false } } } })]]);
    await expect(createRemediationIssue(payload, ctx)).rejects.toMatchObject({ code: "PERMISSION_REQUIRED" });
    expect(creates(jira)).toBe(0);
  });

  it("maps an upstream failure on create to a safe error", async () => {
    const { ctx } = statefulJira([["POST", /^\/rest\/api\/3\/issue$/, () => ({ status: 500, body: { stack: "at secret.js:1 token=abc" } })]]);
    const err: any = await createRemediationIssue(payload, ctx).catch((e) => e);
    expect(err.code).toBe("UNAVAILABLE");
    expect(err.message).not.toMatch(/secret|token|stack|at /);
  });

  it("rejects unknown findings and malformed ids", async () => {
    const { jira, ctx } = statefulJira();
    await expect(createRemediationIssue({ ...payload, findingId: "R1:PLAT-777" }, ctx)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(createRemediationIssue({ ...payload, findingId: "x; DROP" }, ctx)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(createRemediationIssue({ ...payload, releaseId: "../etc" }, ctx)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    expect(creates(jira)).toBe(0);
  });
});

describe("remediation issue creation (demo)", () => {
  const demo: Ctx = { demo: true, accountId: "acc-d" };
  it("is idempotent and labelled DEMO, and never calls Jira", async () => {
    const b = await getAssessment("2026.42", demo);
    const fid = b.assessment.findings[0].id;
    const p = { releaseId: "2026.42", findingId: fid, confirmed: true };
    const one = await createRemediationIssue(p, demo);
    const two = await createRemediationIssue(p, demo);
    expect(one).toMatchObject({ created: true, dataSource: "DEMO" });
    expect(one.issueKey).toMatch(/^DEMO-/);
    expect(two).toMatchObject({ created: false, issueKey: one.issueKey });
  });
});
