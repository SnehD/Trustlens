/**
 * Checks docs/setup/sample-project-issues.csv against the engine, using a MOCKED Jira built from the CSV rows.
 * This proves the CSV matches what docs/setup/JIRA_SAMPLE_PROJECT.md promises (BLOCKED / READY / REVIEW REQUIRED).
 * It does not prove anything about a real Jira site until the CSV has been imported and the app run there.
 */
import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@forge/api", async () => {
  const h = await import("./helpers");
  const nope = async () => { throw new Error("unexpected default client use"); };
  return { route: h.fakeRoute, asUser: () => ({ requestJira: nope, requestConfluence: nope }) };
});

import { assess } from "../../src/core";
import { http } from "../../src/backend/adapters/common";
import { buildLiveDataset } from "../../src/backend/adapters/live";
import { makeFake } from "./helpers";

beforeEach(() => { http.sleep = async () => undefined; });

/** Minimal RFC-4180 reader (quoted fields, commas and doubled quotes inside quotes). */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((c) => c !== "")) rows.push(row);
      row = [];
    } else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

const csv = parseCsv(fs.readFileSync(path.join(__dirname, "..", "..", "docs", "setup", "sample-project-issues.csv"), "utf8"));
const header = csv[0];
const records = csv.slice(1).map((r) => {
  const labels = header.flatMap((h, i) => (h === "Labels" && r[i] ? [r[i]] : []));
  const get = (h: string) => r[header.indexOf(h)];
  return { summary: get("Summary"), type: get("Issue Type"), priority: get("Priority"), status: get("Status"), version: get("Fix Version/s"), labels };
});
const CATEGORY: Record<string, string> = { "To Do": "new", "In Progress": "indeterminate", Done: "done" };

async function assessVersion(version: string, pages: { id: string; title: string; verified?: boolean }[]) {
  const issues = records.filter((r) => r.version === version).map((r, i) => ({
    key: `PAY-${i + 1}`,
    fields: {
      summary: r.summary, status: { statusCategory: { key: CATEGORY[r.status] } }, priority: { name: r.priority }, issuetype: { name: r.type },
      labels: r.labels, components: [{ name: "payments" }], issuelinks: [], updated: "2026-11-30T10:00:00.000Z", created: "2026-11-01T10:00:00.000Z",
    },
  }));
  const jira = makeFake([
    ["GET", /^\/rest\/api\/3\/project\/PAY$/, () => ({ status: 200, body: { id: "10000", key: "PAY", name: "payment-service" } })],
    ["GET", /^\/rest\/api\/3\/version\/20001$/, () => ({ status: 200, body: { id: "20001", name: version, projectId: "10000", released: false } })],
    ["POST", /^\/rest\/api\/3\/search\/jql$/, (c) => ({ status: 200, body: { issues: c.body.jql.includes('labels = "incident"') ? [] : issues, isLast: true } })],
    ["GET", /\/remotelink$/, () => ({ status: 200, body: [] })],
  ]);
  const confluence = makeFake([["GET", /^\/wiki\/rest\/api\/search$/, (c) => {
    const rows = (c.query.get("cql") ?? "").includes("rollback-verified") ? pages.filter((p) => p.verified) : pages;
    return { status: 200, body: { results: rows.map((p) => ({ content: { id: p.id }, title: p.title, lastModified: "2026-11-30T00:00:00.000Z" })), size: rows.length, totalSize: rows.length } };
  }]]);
  const { dataset } = await buildLiveDataset("PAY:20001", { jira: jira.fn, confluence: confluence.fn, now: () => "2026-12-02T12:00:00.000Z" });
  return { issues, a: assess(dataset) };
}

describe("sample project CSV (mocked Jira built from the CSV rows)", () => {
  it("has about 20 issues over the three versions, using the documented labels", () => {
    expect(records).toHaveLength(20);
    expect([...new Set(records.map((r) => r.version))].sort()).toEqual(["2026.40", "2026.41", "2026.42"]);
    expect([...new Set(records.map((r) => r.type))].sort()).toEqual(["Bug", "Story", "Task", "Test"]);
    const labels = new Set(records.flatMap((r) => r.labels));
    for (const l of ["tested", "approved", "no-code-change", "release-approval", "security-review", "security"]) expect(labels).toContain(l);
  });

  it("2026.42 is BLOCKED (open security issue, untested critical work, no approval, no rollback page)", async () => {
    const { a } = await assessVersion("2026.42", []);
    expect(a.status).toBe("BLOCKED");
    expect(a.riskBand).toBe("High");
    const rules = new Set(a.activeFindings.map((f) => f.ruleId));
    for (const r of ["R1", "R3", "R4", "R6", "R9"]) expect(rules).toContain(r);
    expect(a.activeFindings.find((f) => f.ruleId === "R4" && f.severity === "critical")?.verification).toBe("FAILED");
  });

  it("2026.41 is READY from Jira evidence alone (everything convention-derived is INFERRED)", async () => {
    const { a } = await assessVersion("2026.41", [{ id: "701", title: "Rollback runbook 2026.41", verified: true }]);
    expect(a.activeFindings).toEqual([]);
    expect(a.status).toBe("READY");
    expect(a.riskScore).toBe(0);
    expect(a.coverage.inferred).toBeGreaterThan(0);
  });

  it("2026.40 is REVIEW_REQUIRED (only medium findings)", async () => {
    const { a } = await assessVersion("2026.40", [{ id: "700", title: "Rollback runbook 2026.40" }]);
    expect(a.status).toBe("REVIEW_REQUIRED");
    expect(a.activeFindings.length).toBeGreaterThan(0);
    expect(a.activeFindings.every((f) => f.severity === "medium")).toBe(true);
  });
});
