import { expect, test } from "@playwright/test";

/** Captures the README / submission screenshots at 1920x1080 from the real running app. */
test.use({ viewport: { width: 1920, height: 1080 } });
const out = (name: string) => ({ path: `media/screenshots/${name}.png` });

test("capture screenshots of every main screen", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("release-table")).toBeVisible();
  await page.screenshot(out("01-radar"));

  await page.getByTestId("nav-release").click();
  await expect(page.getByTestId("status-badge")).toHaveText("BLOCKED");
  await page.screenshot(out("02-release-risky"));

  await page.getByTestId("finding-row-R3:PR-81").click();
  await expect(page.getByTestId("evidence-drawer")).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot(out("03-drawer"));
  await page.getByTestId("drawer-close").click();

  await page.getByTestId("nav-graph").click();
  await page.getByTestId("graph-node-pr:PR-83").click();
  await page.getByTestId("graph-highlight-path").click();
  await page.waitForTimeout(300);
  await page.screenshot(out("04-graph"));

  await page.getByTestId("nav-detective").click();
  await page.getByTestId("detective-suggested-0").click();
  await expect(page.getByTestId("detective-answer")).toBeVisible();
  await page.screenshot(out("05-detective"));

  await page.getByTestId("nav-remediation").click();
  await page.getByTestId("remediation-create-R3:PR-81").click();
  await page.getByTestId("confirm-create").click();
  await expect(page.getByTestId("remediation-row-R3:PR-81")).toContainText("DEMO-REM-1");
  await page.screenshot(out("06-remediation"));

  await page.getByTestId("nav-ledger").click();
  await expect(page.getByTestId("ledger-coverage")).toBeVisible();
  await page.screenshot(out("07-ledger"));

  await page.getByTestId("nav-settings").click();
  await expect(page.getByTestId("settings-section-forge")).toBeVisible();
  await page.screenshot(out("08-settings"));

  await page.getByTestId("nav-release").click();
  await page.getByTestId("release-select").selectOption("2026.41");
  await expect(page.getByTestId("status-badge")).toHaveText("READY");
  await page.screenshot(out("09-release-ready"));
});
