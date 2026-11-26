import { describe, expect, it } from "vitest";
import { assess, createDemoDataset, applyAction, actionForFinding, bandOf, scoreRisk, RULES, DEFAULT_CONFIG } from "../../src/core";

describe("assessment of the three demo releases", () => {
  it("2026.42 is BLOCKED and High risk despite a passing pipeline", () => {
    const d = createDemoDataset("2026.42");
    expect(d.builds.every((b) => b.status === "passed")).toBe(true);
    const a = assess(d);
    console.log("risky", a.riskScore, a.riskBand, a.status, a.activeFindings.map((f) => f.id + ":" + f.severity).join(" "), a.coverage);
    expect(a.status).toBe("BLOCKED");
    expect(a.riskScore).toBeGreaterThanOrEqual(60);
    expect(a.riskScore).toBeLessThan(80);
  });
  it("2026.41 is READY with low risk", () => {
    const a = assess(createDemoDataset("2026.41"));
    console.log("ready", a.riskScore, a.status, a.activeFindings.map((f) => f.id), a.coverage);
    expect(a.status).toBe("READY");
    expect(a.riskScore).toBeLessThan(20);
    expect(a.coverage.percent).toBe(100);
  });
  it("2026.40 is REVIEW_REQUIRED with moderate gaps", () => {
    const a = assess(createDemoDataset("2026.40"));
    console.log("review", a.riskScore, a.riskBand, a.activeFindings.map((f) => f.id));
    expect(a.status).toBe("REVIEW_REQUIRED");
    expect(a.riskScore).toBeGreaterThanOrEqual(20);
    expect(a.riskScore).toBeLessThan(40);
  });
});

describe("scoring", () => {
  it("is monotonic, bounded and has diminishing returns", () => {
    const mk = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `x${i}`, severity: "high" } as never));
    const s = [0, 1, 2, 5, 10, 50].map((n) => scoreRisk(mk(n)).score);
    for (let i = 1; i < s.length; i++) expect(s[i]).toBeGreaterThanOrEqual(s[i - 1]);
    expect(s[s.length - 1]).toBeLessThanOrEqual(100);
    expect(s[2] - s[1]).toBeLessThan(s[1] - s[0]);
  });
  it("bands match the spec", () => {
    expect([0, 19, 20, 39, 40, 59, 60, 79, 80, 100].map(bandOf)).toEqual(["Low", "Low", "Moderate", "Moderate", "Elevated", "Elevated", "High", "High", "Critical", "Critical"]);
  });
  it("has 10 rules each with required metadata", () => {
    expect(RULES).toHaveLength(10);
    for (const r of RULES) expect(r.id && r.name && r.description && r.severity && r.detection && r.requiredEvidence.length && r.remediation && r.sources.length).toBeTruthy();
  });
});

describe("evidence rules", () => {
  it("every finding references existing evidence", () => {
    for (const id of ["2026.42", "2026.41", "2026.40"] as const) {
      const a = assess(createDemoDataset(id));
      for (const f of a.findings) {
        expect(f.evidenceIds.length).toBeGreaterThan(0);
        for (const e of f.evidenceIds) expect(a.evidence.some((x) => x.id === e), `${f.id} -> ${e}`).toBe(true);
      }
    }
  });
  it("UNKNOWN is never SAFE", () => {
    const d = createDemoDataset("2026.41"); d.unavailable = ["bitbucket"];
    expect(assess(d).status).toBe("UNKNOWN");
    const e = createDemoDataset("2026.41"); e.issues = [];
    expect(assess(e).status).toBe("UNKNOWN");
  });
  it("missing rollback blocks readiness even with zero other findings", () => {
    const d = createDemoDataset("2026.41"); d.docs = [];
    const a = assess(d);
    expect(a.status).not.toBe("READY");
    expect(a.findings.some((f) => f.ruleId === "R6")).toBe(true);
  });
  it("stale evidence is detected using the configured threshold", () => {
    const d = createDemoDataset("2026.41");
    expect(assess(d).findings.some((f) => f.ruleId === "R10")).toBe(false);
    expect(assess(d, { ...DEFAULT_CONFIG, freshnessThresholdDays: 3 }).findings.some((f) => f.ruleId === "R10")).toBe(true);
  });
  it("dismissed findings leave the score but stay in the findings list", () => {
    const d = createDemoDataset("2026.40");
    const base = assess(d);
    const id = base.findings[0].id;
    const dis = assess(d, DEFAULT_CONFIG, { [id]: { state: "dismissed", reason: "accepted" } });
    expect(dis.riskScore).toBeLessThan(base.riskScore);
    expect(dis.findings).toHaveLength(base.findings.length);
  });
});

describe("demo state transitions change the score", () => {
  it("fixing every finding takes 2026.42 to READY", () => {
    let d = createDemoDataset("2026.42");
    let prev = assess(d).riskScore;
    for (let guard = 0; guard < 30; guard++) {
      const a = assess(d);
      const f = a.activeFindings.find((x) => actionForFinding(d, x));
      if (!f) break;
      d = applyAction(d, actionForFinding(d, f)!);
      const next = assess(d).riskScore;
      expect(next).toBeLessThanOrEqual(prev);
      prev = next;
    }
    const end = assess(d);
    console.log("fixed", end.riskScore, end.status, end.activeFindings.map((f) => f.id));
    expect(end.status).toBe("READY");
  });
});
