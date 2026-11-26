// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { App } from "../../src/frontend/App";
import { createDemoService } from "../../src/frontend/services/demoService";
import type { TrustLensService } from "../../src/frontend/services/types";

async function renderApp(service: TrustLensService = createDemoService({ delayMs: 0 })) {
  const user = userEvent.setup();
  render(<App service={service} />);
  await screen.findByTestId("release-table");
  return user;
}
const nav = (user: ReturnType<typeof userEvent.setup>, id: string) => user.click(screen.getByTestId(id));
const score = () => Number(screen.getByTestId("risk-score").textContent);

beforeEach(() => { window.localStorage.clear(); });
afterEach(() => { cleanup(); });

describe("dashboard", () => {
  it("renders KPIs, the release table, the demo label and the creator credit", async () => {
    await renderApp();
    expect(screen.getByTestId("demo-badge")).toHaveTextContent("DEMO MODE");
    expect(screen.getByTestId("kpi-releases")).toHaveTextContent("3");
    expect(screen.getByTestId("kpi-crit-high")).toBeInTheDocument();
    expect(screen.getByTestId("kpi-coverage")).toBeInTheDocument();
    const table = screen.getByTestId("release-table");
    expect(within(table).getAllByRole("row")).toHaveLength(4);
    expect(screen.getByText(/Created by Sneha Dalvi/, { selector: ".app-foot" })).toBeInTheDocument();
  });

  it("filters and searches releases, and the onboarding is dismissible and remembered", async () => {
    const user = await renderApp();
    expect(screen.getByTestId("onboarding")).toBeInTheDocument();
    await user.click(screen.getByTestId("onboarding-dismiss"));
    expect(screen.queryByTestId("onboarding")).not.toBeInTheDocument();
    expect(window.localStorage.getItem("trustlens.onboarding.dismissed")).toBe("1");
    await user.selectOptions(screen.getByTestId("release-status-filter"), "READY");
    expect(within(screen.getByTestId("release-table")).getAllByRole("row")).toHaveLength(2);
    await user.selectOptions(screen.getByTestId("release-status-filter"), "ALL");
    await user.type(screen.getByTestId("release-search"), "notification");
    expect(within(screen.getByTestId("release-table")).getAllByRole("row")).toHaveLength(2);
    await user.clear(screen.getByTestId("release-search"));
    await user.type(screen.getByTestId("release-search"), "zzz-nothing");
    expect(screen.getByTestId("release-empty")).toBeInTheDocument();
  });
});

describe("release selection and findings", () => {
  it("selects releases and shows status, band, CI strip and score", async () => {
    const user = await renderApp();
    await nav(user, "nav-release");
    expect(screen.getByTestId("status-badge")).toHaveTextContent("BLOCKED");
    expect(screen.getByTestId("ci-passed-strip")).toHaveTextContent("CI pipeline passed");
    expect(score()).toBeGreaterThanOrEqual(60);
    expect(screen.getByTestId("risk-band")).toHaveTextContent(/High|Critical/);
    await user.selectOptions(screen.getByTestId("release-select"), "2026.41");
    expect(screen.getByTestId("status-badge")).toHaveTextContent("READY");
    expect(score()).toBeLessThan(20);
    await user.selectOptions(screen.getByTestId("release-select"), "2026.40");
    expect(screen.getByTestId("status-badge")).toHaveTextContent("REVIEW REQUIRED");
  });

  it("opens the evidence drawer from a finding, shows why and trigger data, and closes with Escape", async () => {
    const user = await renderApp();
    await nav(user, "nav-release");
    await user.click(screen.getByTestId("finding-row-R3:PR-81"));
    const drawer = await screen.findByTestId("evidence-drawer");
    expect(within(drawer).getByText("Why it was detected")).toBeInTheDocument();
    expect(within(drawer).getByText("Trigger data")).toBeInTheDocument();
    expect(within(drawer).getByText("PR-81: regression tests = 0")).toBeInTheDocument();
    expect(screen.getByTestId("drawer-resolve")).toBeEnabled();
    expect(screen.getByTestId("drawer-investigate")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByTestId("evidence-drawer")).not.toBeInTheDocument();
    await user.click(screen.getByTestId("finding-row-R3:PR-81"));
    await user.click(screen.getByTestId("drawer-close"));
    expect(screen.queryByTestId("evidence-drawer")).not.toBeInTheDocument();
  });

  it("dismissing a finding requires a reason and lowers the score", async () => {
    const user = await renderApp();
    await nav(user, "nav-release");
    const before = score();
    await user.click(screen.getByTestId("finding-row-R9:APR-3"));
    await user.click(screen.getByTestId("drawer-dismiss"));
    expect(screen.getByTestId("dismiss-confirm")).toBeDisabled();
    await user.type(screen.getByTestId("dismiss-reason"), "Accepted by security lead");
    await user.click(screen.getByTestId("dismiss-confirm"));
    await waitFor(() => expect(score()).toBeLessThan(before));
  });
});

describe("evidence graph", () => {
  it("selects nodes, highlights the path to the release, and offers a list fallback", async () => {
    const user = await renderApp();
    await nav(user, "nav-graph");
    expect(screen.getByTestId("graph-highlight-path")).toBeDisabled();
    await user.click(screen.getByTestId("graph-node-issue:PAY-101"));
    expect(screen.getByTestId("graph-detail")).toHaveTextContent("PAY-101");
    await user.click(screen.getByTestId("graph-highlight-path"));
    expect(screen.getByTestId("graph-path")).toHaveTextContent("Release 2026.42");
    expect(screen.getByTestId("graph-gaps")).toHaveTextContent("PAY-106 has no linked pull request");
    expect(screen.queryByTestId("graph-node-commit:a1f9c02")).not.toBeInTheDocument();
    await user.click(screen.getByTestId("graph-details-toggle"));
    expect(screen.getByTestId("graph-node-commit:a1f9c02")).toBeInTheDocument();
    await user.click(screen.getByTestId("graph-fallback-toggle"));
    expect(screen.getByTestId("graph-fallback")).toBeInTheDocument();
    await user.click(screen.getByTestId("graph-node-pr:PR-83"));
    expect(screen.getByTestId("graph-detail")).toHaveTextContent("PR-83");
  });
});

describe("release detective", () => {
  it("answers a suggested question with evidence, confidence label and provider honesty", async () => {
    const user = await renderApp();
    await nav(user, "nav-detective");
    await user.click(screen.getByTestId("detective-suggested-0"));
    const answer = await screen.findByTestId("detective-answer");
    expect(answer).toHaveTextContent("BLOCKED");
    expect(screen.getByTestId("answer-confidence")).toHaveTextContent(/HIGH|MEDIUM|LOW/);
    expect(screen.getByTestId("answer-confidence").textContent).not.toMatch(/%/);
    expect(screen.getByTestId("provider-note")).toHaveTextContent("deterministic");
    await user.click(within(answer).getAllByTitle("Open evidence")[0]);
    expect(await screen.findByTestId("evidence-drawer")).toBeInTheDocument();
  });

  it("runs a typed question and falls back honestly when Rovo is unavailable", async () => {
    const user = await renderApp();
    await nav(user, "nav-detective");
    await user.click(screen.getByTestId("provider-rovo"));
    expect(screen.getByTestId("provider-fallback-note")).toBeInTheDocument();
    await user.type(screen.getByTestId("detective-input"), "What is blocking deployment?");
    await user.click(screen.getByTestId("detective-ask"));
    await waitFor(() => expect(screen.getByTestId("provider-note")).toHaveTextContent("unavailable"));
    expect(screen.getByTestId("detective-answer")).toHaveTextContent(/high-severity finding/);
  });

  it("opens from the drawer with a queued question", async () => {
    const user = await renderApp();
    await nav(user, "nav-release");
    await user.click(screen.getByTestId("finding-row-R3:PR-81"));
    await user.click(screen.getByTestId("drawer-investigate"));
    expect(await screen.findByTestId("detective-answer")).toHaveTextContent(/test evidence/);
  });
});

describe("remediation", () => {
  it("creates a demo Jira issue after confirmation and a retry makes no duplicate", async () => {
    const user = await renderApp();
    await nav(user, "nav-remediation");
    expect(screen.getByTestId("remediation-row-R3:PR-81")).toBeInTheDocument();
    await user.click(screen.getByTestId("remediation-create-R3:PR-81"));
    expect(screen.getByTestId("confirm-dialog")).toHaveTextContent(/DEMO-REM/);
    await user.click(screen.getByTestId("confirm-create"));
    await waitFor(() => expect(screen.getByTestId("remediation-issue-R3:PR-81")).toHaveTextContent("DEMO-REM-1"));
    // retry
    await user.click(screen.getByTestId("remediation-create-R3:PR-81"));
    expect(screen.getByTestId("confirm-dialog")).toHaveTextContent(/already exists/);
    await user.click(screen.getByTestId("confirm-create"));
    await waitFor(() => expect(screen.getAllByTestId("toast").some((t) => /Already created as DEMO-REM-1/.test(t.textContent ?? ""))).toBe(true));
    expect(screen.getByTestId("remediation-issue-R3:PR-81")).toHaveTextContent("DEMO-REM-1");
    const audit = screen.getByTestId("audit-trail");
    expect(within(audit).getAllByText("create-remediation-issue")).toHaveLength(1);
    expect(screen.queryByText("DEMO-REM-2")).not.toBeInTheDocument();
  });

  it("cancelling the confirmation creates nothing", async () => {
    const user = await renderApp();
    await nav(user, "nav-remediation");
    await user.click(screen.getByTestId("remediation-create-R3:PR-81"));
    await user.keyboard("{Escape}");
    expect(screen.queryByTestId("confirm-dialog")).not.toBeInTheDocument();
    expect(screen.getByTestId("remediation-row-R3:PR-81")).toHaveTextContent("none");
  });
});

describe("demo controls", () => {
  it("changing evidence does not move the score until reassess, then the score drops by a real recomputation", async () => {
    const user = await renderApp();
    await nav(user, "nav-release");
    const before = score();
    await user.click(screen.getByTestId("demo-add-test"));
    await screen.findByTestId("pending-banner");
    expect(score()).toBe(before);
    await user.click(screen.getByTestId("demo-reassess"));
    await waitFor(() => expect(score()).toBeLessThan(before));
    expect(screen.getByTestId("score-delta")).toHaveTextContent(new RegExp(`^${before} -> ${score()}$`));
    expect(screen.queryByTestId("finding-row-R3:PR-81")).not.toBeInTheDocument();
    expect(screen.queryByTestId("pending-banner")).not.toBeInTheDocument();
  });

  it("recalculate, complete approval, resolve selected finding and reset all work", async () => {
    const user = await renderApp();
    await nav(user, "nav-release");
    const start = score();
    expect(screen.getByTestId("demo-resolve-finding")).toBeDisabled();
    await user.click(screen.getByTestId("demo-complete-approval"));
    await user.click(screen.getByTestId("demo-recalculate"));
    await waitFor(() => expect(score()).toBeLessThan(start));
    await user.click(screen.getByTestId("finding-row-R4:SF-9"));
    await user.click(screen.getByTestId("drawer-close"));
    expect(screen.getByTestId("demo-resolve-finding")).toBeEnabled();
    const mid = score();
    await user.click(screen.getByTestId("demo-resolve-finding"));
    await user.click(screen.getByTestId("demo-reassess"));
    await waitFor(() => expect(score()).toBeLessThan(mid));
    await user.click(screen.getByTestId("demo-reset"));
    await waitFor(() => expect(score()).toBe(start));
  });

  it("fixing every blocker takes 2026.42 to a lower band and shows the history story", async () => {
    const user = await renderApp();
    await nav(user, "nav-release");
    const start = score();
    await user.click(screen.getByTestId("demo-add-test"));
    await user.click(screen.getByTestId("demo-complete-approval"));
    await user.click(screen.getByTestId("demo-reassess"));
    await waitFor(() => expect(score()).toBeLessThan(start));
    expect(within(screen.getByTestId("assessment-history")).getAllByRole("listitem").length).toBeGreaterThanOrEqual(2);
  });
});

describe("settings", () => {
  it("shows every section with honest integration states and the teamwork label", async () => {
    const user = await renderApp();
    await nav(user, "nav-settings");
    for (const id of ["forge", "jira", "bitbucket", "confluence", "rovo", "teamwork-graph", "ai-provider", "demo", "permissions", "refresh", "security"]) {
      expect(await screen.findByTestId(`settings-section-${id}`)).toBeInTheDocument();
    }
    expect(screen.getByTestId("integration-state-jira")).toHaveTextContent("DEMO");
    expect(screen.getByTestId("integration-state-rovo")).toHaveTextContent("NOT CONFIGURED");
    expect(screen.getByTestId("teamwork-label")).toHaveTextContent("DEMO DATA");
  });

  it("re-runs the real assessment when a rule is disabled or the freshness threshold changes", async () => {
    const user = await renderApp();
    await nav(user, "nav-release");
    const before = score();
    await nav(user, "nav-settings");
    await user.click(screen.getByTestId("rule-toggle-R4"));
    await user.click(screen.getByTestId("rules-apply"));
    await nav(user, "nav-release");
    await waitFor(() => expect(score()).toBeLessThan(before));
    // freshness: 2026.42 has a stale runbook already; a 1 day threshold must add stale findings
    await user.click(screen.getByTestId("nav-radar"));
    await nav(user, "nav-ledger");
    const stale0 = Number(screen.getByTestId("ledger-count-STALE").textContent);
    await nav(user, "nav-settings");
    const input = screen.getByTestId("freshness-input");
    fireEvent.change(input, { target: { value: "1" } });
    await user.click(screen.getByTestId("rules-apply"));
    await nav(user, "nav-ledger");
    await waitFor(() => expect(Number(screen.getByTestId("ledger-count-STALE").textContent)).toBeGreaterThan(stale0));
  });
});

describe("confidence ledger", () => {
  it("shows counts, coverage, sources and opens the drawer from a record", async () => {
    const user = await renderApp();
    await nav(user, "nav-ledger");
    for (const s of ["VERIFIED", "INFERRED", "MISSING", "STALE", "FAILED", "UNAVAILABLE"]) expect(screen.getByTestId(`ledger-count-${s}`)).toBeInTheDocument();
    expect(screen.getByTestId("ledger-coverage")).toHaveTextContent(/\d+%/);
    await user.selectOptions(screen.getByTestId("ledger-filter"), "MISSING");
    const rows = within(screen.getByTestId("ledger-table")).getAllByRole("row");
    expect(rows.length).toBeGreaterThan(1);
    await user.click(screen.getByTestId("ledger-row-ev:regression:PR-81"));
    expect(await screen.findByTestId("evidence-drawer")).toBeInTheDocument();
  });
});

describe("forge mode", () => {
  it("never shows demo controls or the DEMO MODE label and labels the data source", async () => {
    const demo = createDemoService({ delayMs: 0 });
    const forgeLike: TrustLensService = {
      ...demo, mode: "forge", createDemoDatasets: undefined, applyDemoAction: undefined,
      async assess(req) {
        const live = demo.assess({ ...req, dataset: req.dataset });
        return live;
      },
    };
    // a forge backend returns datasets; emulate that by giving every release a LIVE dataset
    const datasets = await demo.createDemoDatasets!();
    Object.values(datasets).forEach((d) => { d.dataSource = "LIVE"; });
    forgeLike.assess = (req) => demo.assess({ ...req, dataset: datasets[req.releaseId] });
    await renderApp(forgeLike);
    expect(screen.queryByTestId("demo-badge")).not.toBeInTheDocument();
    expect(screen.queryByTestId("demo-reset")).not.toBeInTheDocument();
    expect(screen.queryByText("DEMO MODE")).not.toBeInTheDocument();
    expect(screen.getByTestId("data-source")).toHaveTextContent("LIVE DATA");
    expect(screen.getByTestId("release-select")).toBeInTheDocument();
  });
});
