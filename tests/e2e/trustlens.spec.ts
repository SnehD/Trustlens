import { expect, test } from "@playwright/test";

/** The product story: a green pipeline hides real risk; fix evidence; the score really drops; a healthy release is READY. */
test("risky release 2026.42 -> investigate -> ticket -> fix evidence -> reassess -> 2026.41 is READY", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("demo-badge")).toContainText("DEMO MODE");
  await expect(page.getByTestId("release-select")).toHaveValue("2026.42");

  // 1. risky release, green CI, BLOCKED
  await page.getByTestId("nav-release").click();
  await expect(page.getByTestId("ci-passed-strip")).toContainText("CI pipeline passed");
  await expect(page.getByTestId("status-badge")).toHaveText("BLOCKED");
  const before = Number(await page.getByTestId("risk-score").textContent());
  expect(before).toBeGreaterThanOrEqual(60);
  await expect(page.getByTestId("risk-band")).not.toBeEmpty();

  // 2. evidence drawer
  await page.getByTestId("finding-row-R3:PR-81").click();
  const drawer = page.getByTestId("evidence-drawer");
  await expect(drawer).toBeVisible();
  await expect(drawer).toContainText("Why it was detected");
  await page.getByTestId("drawer-close").click();
  await expect(drawer).toBeHidden();

  // 3. Release Detective
  await page.getByTestId("nav-detective").click();
  await page.getByTestId("detective-input").fill("Why is this release risky?");
  await page.getByTestId("detective-ask").click();
  await expect(page.getByTestId("detective-answer")).toContainText("BLOCKED");
  await expect(page.getByTestId("answer-confidence")).toContainText(/HIGH|MEDIUM|LOW/);

  // 4. create a remediation issue (with confirmation), retry is idempotent
  await page.getByTestId("nav-remediation").click();
  await page.getByTestId("remediation-create-R3:PR-81").click();
  await page.getByTestId("confirm-create").click();
  await expect(page.getByTestId("remediation-row-R3:PR-81")).toContainText("DEMO-REM-1");
  await page.getByTestId("remediation-create-R3:PR-81").click();
  await page.getByTestId("confirm-create").click();
  await expect(page.getByTestId("remediation-row-R3:PR-81")).toContainText("DEMO-REM-1");
  await expect(page.getByTestId("remediation-table")).not.toContainText("DEMO-REM-2");

  // 5. fix evidence with the demo controls and reassess
  await page.getByTestId("nav-release").click();
  await page.getByTestId("demo-add-test").click();
  await expect(page.getByTestId("pending-banner")).toBeVisible();
  await page.getByTestId("demo-complete-approval").click();
  await page.getByTestId("demo-reassess").click();
  await expect(page.getByTestId("score-delta")).toHaveText(new RegExp(`^${before} -> \\d+$`));
  const after = Number(await page.getByTestId("risk-score").textContent());
  expect(after).toBeLessThan(before);
  await expect(page.getByTestId("finding-row-R3:PR-81")).toHaveCount(0);

  // 6. a healthy release
  await page.getByTestId("release-select").selectOption("2026.41");
  await expect(page.getByTestId("status-badge")).toHaveText("READY");
  expect(Number(await page.getByTestId("risk-score").textContent())).toBeLessThan(20);

  // reset restores the story
  await page.getByTestId("demo-reset").click();
  await page.getByTestId("release-select").selectOption("2026.42");
  await expect(page.getByTestId("risk-score")).toHaveText(String(before));
});

test("evidence graph: select a node, highlight the path, switch to the list view", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("nav-graph").click();
  await page.getByTestId("graph-node-issue:PAY-101").click();
  await page.getByTestId("graph-highlight-path").click();
  await expect(page.getByTestId("graph-path")).toContainText("Release 2026.42");
  await expect(page.getByTestId("graph-gaps")).toContainText("PAY-106");
  await page.getByTestId("graph-fallback-toggle").click();
  await expect(page.getByTestId("graph-fallback")).toBeVisible();
});

test("settings and ledger are reachable and honest", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("nav-ledger").click();
  await expect(page.getByTestId("ledger-coverage")).toContainText("%");
  await page.getByTestId("nav-settings").click();
  await expect(page.getByTestId("integration-state-rovo")).toHaveText("NOT CONFIGURED");
  await expect(page.getByTestId("teamwork-label")).toHaveText("DEMO DATA");
});
