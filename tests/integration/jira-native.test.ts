/* eslint-disable @typescript-eslint/no-explicit-any -- test doubles for untyped Atlassian JSON */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@forge/api", async () => {
  const h = await import("./helpers");
  const nope = async () => { throw new Error("unexpected default client use"); };
  return { route: h.fakeRoute, asUser: () => ({ requestJira: nope, requestConfluence: nope }) };
});

import { assess, deriveApprovals, deriveSecurityFindings } from "../../src/core";
import { http } from "../../src/backend/adapters/common";
import { buildLiveDataset } from "../../src/backend/adapters/live";
import { makeFake } from "./helpers";

beforeEach(() => { http.sleep = async () => undefined; });

const NOW = "2026-12-02T12:00:00.000Z";

interface IssueOpts { type?: string; priority?: string; labels?: string[]; done?: boolean; links?: any[]; updated?: string }
const issue = (n: number, o: IssueOpts = {}) => ({
  key: `PAY-${n}`,
  fields: {
    summary: `Issue ${n}`, status: { statusCategory: { key: o.done === false ? "new" : "done" } }, priority: { name: o.priority ?? "Medium" },
    issuetype: { name: o.type ?? "Task" }, labels: o.labels ?? [], components: [{ name: "payments" }], issuelinks: o.links ?? [],
    updated: o.updated ?? "2026-11-30T10:00:00.000Z", created: "2026-11-01T10:00:00.000Z",
  },
});

/** A fake Jira with project PAY ("payment-service") and release 2026.41 holding exactly these issues; no PR remote links. */
const jira = (issues: any[]) => makeFake([
  ["GET", /^\/rest\/api\/3\/project\/PAY$/, () => ({ status: 200, body: { id: "10000", key: "PAY", name: "payment-service", lead: { displayName: "Priya" } } })],
  ["GET", /^\/rest\/api\/3\/version\/20001$/, () => ({ status: 200, body: { id: "20001", name: "2026.41", projectId: "10000", released: false, releaseDate: "2026-12-10" } })],
  ["POST", /^\/rest\/api\/3\/search\/jql$/, (c) => ({ status: 200, body: { issues: c.body.jql.includes('labels = "incident"') ? [] : issues, isLast: true } })],
  ["GET", /\/remotelink$/, () => ({ status: 200, body: [] })],
]);

const confluence = (pages: { id: string; title: string; verified?: boolean }[]) => makeFake([
  ["GET", /^\/wiki\/rest\/api\/search$/, (c) => {
    const cql = c.query.get("cql") ?? "";
    const rows = cql.includes("rollback-verified") ? pages.filter((p) => p.verified) : pages;
    return { status: 200, body: { results: rows.map((p) => ({ content: { id: p.id }, title: p.title, lastModified: "2026-11-30T00:00:00.000Z" })), size: rows.length, totalSize: rows.length } };
  }],
]);

const run = async (issues: any[], pages: { id: string; title: string; verified?: boolean }[] = [], conf = confluence(pages)) => {
  const { dataset, notes } = await buildLiveDataset("PAY:20001", { jira: jira(issues).fn, confluence: conf.fn, now: () => NOW });
  return { dataset, notes, a: assess(dataset) };
};

const READY_ISSUES = [
  issue(1, { priority: "High", labels: ["no-code-change", "tested"] }),
  issue(2, { labels: ["no-code-change"] }),
  issue(3, { type: "Test" }),
  issue(4, { labels: ["release-approval", "approved"] }),
  issue(5, { priority: "High", labels: ["security"] }),
];
const VERIFIED_ROLLBACK = [{ id: "700", title: "Rollback runbook 2026.41", verified: true }];

describe("Jira-native evidence (LIVE)", () => {
  it("marks the dataset Jira-native and keeps Bitbucket, CI and security-scan as not configured, not unreadable", async () => {
    const { dataset, notes } = await run(READY_ISSUES, VERIFIED_ROLLBACK);
    expect(dataset.jiraNative).toBe(true);
    expect(dataset.notConfigured).toEqual(["bitbucket", "ci", "security-scan"]);
    expect(dataset.unavailable).toEqual([]);
    expect(notes.join(" ")).toMatch(/inferred from Jira/);
  });

  it("can reach READY from Jira alone, and says what was inferred", async () => {
    const { a } = await run(READY_ISSUES, VERIFIED_ROLLBACK);
    expect(a.activeFindings).toEqual([]);
    expect(a.status).toBe("READY");
    expect(a.statusReasons.join(" ")).toMatch(/inferred from Jira labels, links and statuses/);
    expect(a.coverage.inferred).toBeGreaterThan(0);
    expect(a.coverage.verified).toBeLessThan(a.coverage.essential);
    expect(a.coverage.coveredPercent).toBe(100);
  });

  it("never marks convention-derived evidence VERIFIED", async () => {
    const { a } = await run(READY_ISSUES, VERIFIED_ROLLBACK);
    const derived = a.evidence.filter((e) => e.source === "jira" && (e.type === "test-result" || e.type === "approval" || e.type === "security-finding" || e.id.startsWith("ev:link:")));
    expect(derived.length).toBeGreaterThanOrEqual(5);
    expect(derived.every((e) => e.status === "INFERRED")).toBe(true);
    expect(derived.every((e) => /inferred|Inferred/.test(e.summary) || e.id.startsWith("ev:link:"))).toBe(true);
    // a real read fact (the Confluence page carries the label rollback-verified) stays VERIFIED
    expect(a.evidence.find((e) => e.type === "rollback-plan")?.status).toBe("VERIFIED");
  });

  it("is BLOCKED when a critical change is untested and unlinked, a security issue is open, and approval and rollback are missing", async () => {
    const { a, dataset } = await run([
      issue(1, { type: "Story", priority: "Highest", done: false }),
      issue(2, { priority: "Highest", labels: ["security"], done: false }),
    ]);
    expect(a.status).toBe("BLOCKED");
    const ids = a.activeFindings.map((f) => f.id);
    expect(ids).toEqual(expect.arrayContaining(["R1:PAY-1", "R3:PAY-1", "R4:PAY-2", "R6:payment-service", "R9:release-approval"]));
    const sec = a.activeFindings.find((f) => f.id === "R4:PAY-2")!;
    expect(sec.verification).toBe("FAILED");
    expect(sec.severity).toBe("critical");
    expect(a.activeFindings.filter((f) => f.ruleId === "R4")).toHaveLength(1); // not counted twice
    expect(dataset.securityFindings[0]).toMatchObject({ id: "PAY-2", status: "open", severity: "critical" });
    expect(a.evidence.find((e) => e.id === "ev:sec:PAY-2")).toMatchObject({ status: "FAILED", source: "jira" });
    expect(a.evidence.find((e) => e.id === "ev:approval:release-approval")?.status).toBe("MISSING");
  });

  it("is REVIEW_REQUIRED with only medium findings (unlinked medium work, unverified rollback)", async () => {
    const { a } = await run([
      issue(1, { type: "Story" }),
      issue(2, { labels: ["release-approval", "approved"] }),
    ], [{ id: "700", title: "Rollback runbook 2026.41" }]);
    expect(a.activeFindings.map((f) => f.id).sort()).toEqual(["R1:PAY-1", "R6:700"]);
    expect(a.activeFindings.every((f) => f.severity === "medium")).toBe(true);
    expect(a.status).toBe("REVIEW_REQUIRED");
  });

  it("requires test evidence only for critical or High priority changes", async () => {
    const { a } = await run([
      issue(1, { priority: "Medium", labels: ["no-code-change"] }),
      issue(2, { priority: "High", labels: ["no-code-change"] }),
      issue(3, { priority: "Low", labels: ["no-code-change", "critical"] }),
    ]);
    const r3 = a.activeFindings.filter((f) => f.ruleId === "R3").map((f) => f.id).sort();
    expect(r3).toEqual(["R3:PAY-2", "R3:PAY-3"]);
    expect(a.activeFindings.find((f) => f.id === "R3:PAY-3")?.severity).toBe("high");
    expect(a.activeFindings.find((f) => f.id === "R3:PAY-2")?.severity).toBe("medium");
  });

  it("counts a linked Test issue only when it is Done", async () => {
    const link = (done: boolean, type = "Test") => [{ type: { inward: "is tested by" }, outwardIssue: { key: "PAY-9", fields: { issuetype: { name: type }, status: { statusCategory: { key: done ? "done" : "indeterminate" } } } } }];
    const { dataset, a } = await run([
      issue(1, { priority: "High", labels: ["no-code-change"], links: link(true) }),
      issue(2, { priority: "High", labels: ["no-code-change"], links: link(false) }),
      issue(3, { priority: "High", labels: ["no-code-change"], links: link(true, "Bug") }),
    ]);
    expect(dataset.issues.map((i) => i.convention?.tested)).toEqual([true, false, false]);
    expect(a.activeFindings.filter((f) => f.ruleId === "R3").map((f) => f.id).sort()).toEqual(["R3:PAY-2", "R3:PAY-3"]);
  });

  it("treats label no-code-change, Test issues and approval issues as not needing a pull request", async () => {
    const { a } = await run([
      issue(1, { labels: ["no-code-change"] }),
      issue(2, { type: "Test" }),
      issue(3, { type: "Approval" }),
      issue(4, { type: "Story" }),
    ]);
    expect(a.activeFindings.filter((f) => f.ruleId === "R1").map((f) => f.id)).toEqual(["R1:PAY-4"]);
  });

  it("an Approval-type issue is approved only when Done or labelled approved; the label on ordinary work does not approve the release", async () => {
    const open = await run([issue(1, { type: "Approval", done: false }), issue(2, { labels: ["no-code-change", "approved"] })]);
    expect(open.a.activeFindings.map((f) => f.id)).toContain("R9:PAY-1");
    const done = await run([issue(1, { type: "Approval" })]);
    expect(done.a.activeFindings.map((f) => f.id)).not.toContain("R9:PAY-1");
    const none = await run([issue(1, { labels: ["no-code-change", "approved"] })]);
    expect(none.a.activeFindings.map((f) => f.id)).toContain("R9:release-approval");
    expect(deriveApprovals(none.dataset.issues)).toEqual([{ id: "release-approval", role: "Release manager", approved: false }]);
  });

  it("a security-review issue is a separate Security reviewer approval, and does not satisfy the release manager approval", async () => {
    const { dataset } = await run([issue(1, { labels: ["security-review"] })]);
    expect(deriveApprovals(dataset.issues).map((x) => [x.role, x.approved])).toEqual([["Security reviewer", true], ["Release manager", false]]);
  });

  it("a Done security issue is resolved (INFERRED), not VERIFIED", async () => {
    const { dataset, a } = await run([issue(1, { priority: "High", labels: ["security"] })]);
    expect(deriveSecurityFindings(dataset.issues)[0]).toMatchObject({ status: "resolved", severity: "high" });
    expect(a.evidence.find((e) => e.id === "ev:sec:PAY-1")?.status).toBe("INFERRED");
    expect(a.activeFindings.filter((f) => f.ruleId === "R4")).toEqual([]);
  });

  it("matches a Confluence page labelled rollback even when the title does not say rollback", async () => {
    const conf = makeFake([["GET", /^\/wiki\/rest\/api\/search$/, (c) => {
      const cql = c.query.get("cql") ?? "";
      const hit = { content: { id: "800" }, title: "Recovery steps 2026.41", lastModified: "2026-11-30T00:00:00.000Z" };
      const rows = cql.includes('label = "rollback"') && !cql.includes("rollback-verified") ? [hit] : [];
      return { status: 200, body: { results: rows, size: rows.length, totalSize: rows.length } };
    }]]);
    const { dataset } = await run(READY_ISSUES, [], conf);
    expect(dataset.docs).toEqual([expect.objectContaining({ id: "800", kind: "rollback", verified: false })]);
  });

  it("UNKNOWN is never READY: unreadable Confluence or Jira keeps the release UNKNOWN even with perfect labels", async () => {
    const denied = makeFake([["GET", /search/, () => ({ status: 403 })]]);
    const c = await run(READY_ISSUES, [], denied);
    expect(c.dataset.unavailable).toEqual(["confluence"]);
    expect(c.a.status).toBe("UNKNOWN");

    const failingJira = makeFake([
      ["GET", /^\/rest\/api\/3\/project\/PAY$/, () => ({ status: 200, body: { id: "10000", key: "PAY", name: "payment-service" } })],
      ["GET", /^\/rest\/api\/3\/version\/20001$/, () => ({ status: 200, body: { id: "20001", name: "2026.41", projectId: "10000" } })],
      ["POST", /search\/jql/, () => ({ status: 500 })],
    ]);
    const { dataset } = await buildLiveDataset("PAY:20001", { jira: failingJira.fn, confluence: confluence(VERIFIED_ROLLBACK).fn, now: () => NOW });
    expect(dataset.unavailable).toContain("jira");
    expect(assess(dataset).status).toBe("UNKNOWN");
    expect(dataset.approvals).toEqual([]); // no invented "missing approval" when Jira could not be read
  });

  it("an empty release stays UNKNOWN", async () => {
    const { a } = await run([], VERIFIED_ROLLBACK);
    expect(a.status).toBe("UNKNOWN");
  });

  it("never invents URLs", async () => {
    const { dataset, a } = await run(READY_ISSUES, VERIFIED_ROLLBACK);
    expect(JSON.stringify(dataset)).not.toMatch(/https?:\/\//);
    expect(a.evidence.every((e) => e.url === undefined)).toBe(true);
  });
});
