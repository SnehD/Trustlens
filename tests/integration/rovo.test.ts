/* eslint-disable @typescript-eslint/no-explicit-any */
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@forge/api", async () => {
  const h = await import("./helpers");
  const nope = async () => { throw new Error("no live calls expected in demo mode"); };
  return { route: h.fakeRoute, asUser: () => ({ requestJira: nope, requestConfluence: nope }) };
});

import * as backend from "../../src/backend/index";
import { ROVO_TOOLS } from "../../src/backend/adapters/rovo";
import { __resetDemoStores } from "../../src/backend/service";
import { redact, toSafeError, TrustLensError } from "../../src/backend/security/errors";

beforeEach(() => { process.env.TRUSTLENS_DEMO = "true"; __resetDemoStores(); });
afterEach(() => { delete process.env.TRUSTLENS_DEMO; });

const ctx = { accountId: "acc-r" };
const fn = (name: string) => (backend as any)[name] as (p: unknown, c?: unknown) => Promise<any>;

describe("Rovo action wrappers", () => {
  it("every tool has an exported handler and a matching manifest action + function", () => {
    const manifest = readFileSync("manifest.yml", "utf8");
    for (const t of ROVO_TOOLS) {
      expect(typeof fn(t.handler)).toBe("function");
      expect(manifest).toContain(`- key: ${t.actionKey}\n`);
      expect(manifest).toContain(`- key: ${t.functionKey}
      handler: backend/index.${t.handler}`);
      expect(manifest).toContain(`function: ${t.functionKey}
`);
      expect(t.functionKey.length).toBeLessThanOrEqual(23);
      expect(manifest).toMatch(new RegExp(`- ${t.actionKey}\\n`));
    }
    expect(ROVO_TOOLS).toHaveLength(9);
    expect(manifest).toContain("actionVerb: CREATE");
    expect(manifest).toContain("Never claim a release is safe solely because CI passed");
    expect(manifest).toMatch(/id: ari:cloud:ecosystem::app\/[0-9a-f-]{36}/);
  });

  it("read tools return concise JSON with evidence ids and the data source label", async () => {
    const inspect = await fn("rovoInspectRelease")({ release: "2026.42" }, ctx);
    expect(inspect).toMatchObject({ dataSource: "DEMO", status: "BLOCKED" });
    const risk = await fn("rovoAnalyzeReleaseRisk")({ release: "2026.42" }, ctx);
    expect(risk.findings.length).toBeGreaterThan(0);
    expect(risk.findings.every((f: any) => f.evidenceIds.length > 0)).toBe(true);
    const ev = await fn("rovoGetReleaseEvidence")({ release: "2026.42" }, ctx);
    expect(ev.evidence[0]).toHaveProperty("id");
    const issues = await fn("rovoInspectLinkedJiraIssues")({ release: "2026.42" }, ctx);
    expect(issues.issues[0].evidenceId).toMatch(/^ev:issue:/);
    const prs = await fn("rovoInspectPullRequests")({ release: "2026.42" }, ctx);
    expect(prs.pullRequests.length).toBeGreaterThan(0);
    const missing = await fn("rovoFindMissingEvidence")({ release: "2026.42" }, ctx);
    expect(Array.isArray(missing.missing)).toBe(true);
    const inc = await fn("rovoInvestigateRelatedIncidents")({ release: "2026.42" }, ctx);
    expect(inc.dataSource).toBe("DEMO");
    const plan = await fn("rovoGenerateRemediationPlan")({ release: "2026.42" }, ctx);
    expect(plan.plan[0]).toHaveProperty("findingId");
    expect(plan.note).toMatch(/Nothing has been created/);
  });

  it("resolves a release by exact name as well as id", async () => {
    const byId = await fn("rovoInspectRelease")({ release: "2026.41" }, ctx);
    expect(byId.status).toBe("READY");
    const bad = await fn("rovoInspectRelease")({ release: "does-not-exist" }, ctx);
    expect(bad).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
  });

  it("validates input and never throws to the agent", async () => {
    for (const p of [undefined, {}, { release: 5 }, { release: "x".repeat(200) }, "str", []]) {
      const r = await fn("rovoInspectRelease")(p, ctx);
      expect(r.ok).toBe(false);
    }
  });

  it("create_remediation_issue requires confirmed:true and is idempotent", async () => {
    const plan = await fn("rovoGenerateRemediationPlan")({ release: "2026.42" }, ctx);
    const findingId = plan.plan[0].findingId;
    for (const confirmed of [undefined, false, "true", "yes"]) {
      const r = await fn("rovoCreateRemediationIssue")({ release: "2026.42", findingId, confirmed }, ctx);
      expect(r).toMatchObject({ created: false, confirmationRequired: true });
    }
    const a = await fn("rovoCreateRemediationIssue")({ release: "2026.42", findingId, confirmed: true }, ctx);
    const b = await fn("rovoCreateRemediationIssue")({ release: "2026.42", findingId, confirmed: true }, ctx);
    expect(a).toMatchObject({ created: true, dataSource: "DEMO" });
    expect(b).toMatchObject({ created: false, issueKey: a.issueKey });
    const after = await fn("rovoGenerateRemediationPlan")({ release: "2026.42" }, ctx);
    expect(after.plan.find((p: any) => p.findingId === findingId).status).toBe("ticketed");
  });
});

describe("security helpers", () => {
  it("redacts secrets and truncates", () => {
    expect(redact("Authorization: Bearer abcdefghijklmnop and token=xyz123")).not.toMatch(/abcdefghij|xyz123/);
    expect(redact("a".repeat(1000), 50).length).toBeLessThanOrEqual(53);
  });
  it("sanitises unknown errors but keeps authored messages", () => {
    expect(toSafeError(new Error("secret stack"))).toEqual({ ok: false, error: { code: "INTERNAL", message: expect.not.stringContaining("secret") } });
    expect(toSafeError(new TrustLensError("INVALID_INPUT", "bad id")).error).toEqual({ code: "INVALID_INPUT", message: "bad id" });
  });
});
