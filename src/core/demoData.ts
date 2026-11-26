/**
 * DEMO DATA ONLY. Fictional organization "Northstar Digital". Nothing here is read from a real Jira,
 * Bitbucket or Confluence site and nothing here has real URLs. The UI labels it DEMO MODE everywhere.
 */
import type { Dataset } from "./types";

export const DEMO_NOW = "2026-11-25T12:00:00.000Z";

export const DEMO_ORG = {
  company: "Northstar Digital",
  projects: ["PAYMENTS", "AUTH", "PLATFORM", "CHECKOUT"],
  services: ["payment-service", "auth-service", "checkout-service", "notification-service"],
};

export const DEMO_RELEASE_IDS = ["2026.42", "2026.41", "2026.40"] as const;
export type DemoReleaseId = (typeof DEMO_RELEASE_IDS)[number];

const d = (daysAgo: number) => new Date(Date.parse(DEMO_NOW) - daysAgo * 86400000).toISOString();

/** RELEASE 2026.42: green CI, but hidden risk. */
function risky(): Dataset {
  return {
    dataSource: "DEMO",
    now: DEMO_NOW,
    release: {
      id: "2026.42", name: "Release 2026.42", version: "2026.42", service: "payment-service", project: "PAYMENTS",
      plannedDate: d(-1), owner: "Priya Raman",
      summary: "Payment validation hardening, token refresh changes and gateway retry behaviour.",
    },
    issues: [
      { key: "PAY-101", summary: "Harden payment validation for card-not-present flows", type: "Story", status: "Done", priority: "Highest", assignee: "Dev Marcus", critical: true, isSecurity: false, component: "payment-validation", updated: d(3), blockedBy: [], prIds: ["PR-81"], sensitiveArea: "payments" },
      { key: "PAY-102", summary: "Retry on gateway timeout with backoff", type: "Task", status: "Done", priority: "High", assignee: "Dev Lena", critical: false, isSecurity: false, component: "gateway-client", updated: d(4), blockedBy: [], prIds: ["PR-82"] },
      { key: "PAY-103", summary: "Update receipt email template", type: "Task", status: "Done", priority: "Low", assignee: "Dev Omar", critical: false, isSecurity: false, component: "receipts", updated: d(5), blockedBy: [], prIds: ["PR-84"] },
      { key: "PAY-104", summary: "Add structured logging to refund flow", type: "Task", status: "Done", priority: "Medium", assignee: "Dev Lena", critical: false, isSecurity: false, component: "refunds", updated: d(5), blockedBy: [], prIds: ["PR-85"] },
      { key: "PAY-105", summary: "Expose payment status webhook", type: "Story", status: "Done", priority: "Medium", assignee: "Dev Omar", critical: false, isSecurity: false, component: "webhooks", updated: d(6), blockedBy: [], prIds: ["PR-87"] },
      { key: "PAY-106", summary: "Idempotency keys for refund requests", type: "Story", status: "Done", priority: "High", assignee: "Dev Marcus", critical: false, isSecurity: false, component: "refunds", updated: d(2), blockedBy: [], prIds: [] },
      { key: "AUTH-77", summary: "Token refresh changes for checkout sessions", type: "Story", status: "Done", priority: "Highest", assignee: "Dev Aisha", critical: true, isSecurity: false, component: "token-service", updated: d(3), blockedBy: ["PLAT-31"], prIds: ["PR-83"], sensitiveArea: "authentication" },
      { key: "SEC-142", summary: "Security review: refresh token handling", type: "Security", status: "In Progress", priority: "Highest", assignee: "Sam Okafor", critical: true, isSecurity: true, component: "token-service", updated: d(6), blockedBy: [], prIds: [] },
      { key: "PLAT-31", summary: "Gateway SDK v3 upgrade (auth-service token API)", type: "Task", status: "In Progress", priority: "High", assignee: "Dev Tariq", critical: false, isSecurity: false, component: "platform-sdk", updated: d(2), blockedBy: [], prIds: ["PR-88"] },
    ],
    pullRequests: [
      { id: "PR-81", title: "Harden payment validation (PAY-101)", repo: "payments-api", service: "payment-service", issueKeys: ["PAY-101"], merged: true, requiredApprovals: 2, reviewers: [{ name: "Lena", approved: true }, { name: "Omar", approved: true }], filesChanged: ["src/payments/validation.ts", "src/payments/schema.ts"], touchesCriticalModule: true, commitShas: ["a1f9c02", "b77d3e1"], updated: d(3) },
      { id: "PR-82", title: "Gateway timeout retry (PAY-102)", repo: "payments-api", service: "payment-service", issueKeys: ["PAY-102"], merged: true, requiredApprovals: 1, reviewers: [{ name: "Marcus", approved: true }], filesChanged: ["src/gateway/retry.ts"], touchesCriticalModule: false, commitShas: ["c4a8e90"], updated: d(4) },
      { id: "PR-83", title: "Token refresh for checkout sessions (AUTH-77)", repo: "auth-core", service: "auth-service", issueKeys: ["AUTH-77"], merged: true, requiredApprovals: 2, reviewers: [{ name: "Marcus", approved: true }, { name: "Sam", approved: false }], filesChanged: ["src/auth/token.ts", "src/auth/session.ts"], touchesCriticalModule: true, commitShas: ["d90b1aa", "e12c7f4"], updated: d(3) },
      { id: "PR-84", title: "Receipt template update (PAY-103)", repo: "payments-api", service: "payment-service", issueKeys: ["PAY-103"], merged: true, requiredApprovals: 1, reviewers: [{ name: "Lena", approved: true }], filesChanged: ["src/receipts/template.ts"], touchesCriticalModule: false, commitShas: ["f301d6b"], updated: d(5) },
      { id: "PR-85", title: "Refund logging (PAY-104)", repo: "payments-api", service: "payment-service", issueKeys: ["PAY-104"], merged: true, requiredApprovals: 1, reviewers: [{ name: "Omar", approved: true }], filesChanged: ["src/refunds/log.ts"], touchesCriticalModule: false, commitShas: ["0a2b9c3"], updated: d(5) },
      { id: "PR-87", title: "Payment status webhook (PAY-105)", repo: "payments-api", service: "payment-service", issueKeys: ["PAY-105"], merged: true, requiredApprovals: 1, reviewers: [{ name: "Lena", approved: true }], filesChanged: ["src/webhooks/status.ts"], touchesCriticalModule: false, commitShas: ["1b3c4d5"], updated: d(6) },
      { id: "PR-88", title: "Gateway SDK v3 upgrade (PLAT-31)", repo: "platform-sdk", service: "payment-service", issueKeys: ["PLAT-31"], merged: false, requiredApprovals: 1, reviewers: [{ name: "Tariq", approved: true }], filesChanged: ["package.json"], touchesCriticalModule: false, commitShas: ["2c4d5e6"], updated: d(2) },
    ],
    builds: [
      { id: "BLD-5521", pipeline: "payments-api / release-2026.42", status: "passed", prIds: ["PR-81", "PR-82", "PR-84", "PR-85", "PR-87"], finished: d(1) },
      { id: "BLD-5522", pipeline: "auth-core / release-2026.42", status: "passed", prIds: ["PR-83"], finished: d(1) },
    ],
    tests: [
      { id: "T-1001", title: "payment validation unit suite", kind: "unit", status: "passed", issueKeys: ["PAY-101"], prIds: ["PR-81"], finished: d(2) },
      { id: "T-1002", title: "gateway retry integration suite", kind: "integration", status: "passed", issueKeys: ["PAY-102"], prIds: ["PR-82"], finished: d(3) },
      { id: "T-1003", title: "token refresh unit suite", kind: "unit", status: "passed", issueKeys: ["AUTH-77"], prIds: ["PR-83"], finished: d(2) },
      { id: "T-1004", title: "token refresh regression suite", kind: "regression", status: "passed", issueKeys: ["AUTH-77"], prIds: ["PR-83"], finished: d(2) },
      { id: "T-1005", title: "receipt template unit suite", kind: "unit", status: "passed", issueKeys: ["PAY-103"], prIds: ["PR-84"], finished: d(4) },
      { id: "T-1006", title: "refund logging unit suite", kind: "unit", status: "passed", issueKeys: ["PAY-104"], prIds: ["PR-85"], finished: d(4) },
      { id: "T-1007", title: "webhook unit suite", kind: "unit", status: "passed", issueKeys: ["PAY-105"], prIds: ["PR-87"], finished: d(5) },
    ],
    securityFindings: [
      { id: "SF-9", title: "Refresh tokens are not rotated after reuse", severity: "high", status: "open", issueKey: "AUTH-77", reviewComplete: false, updated: d(6) },
    ],
    incidents: [
      { id: "INC-118", title: "Valid cards rejected by payment validation", service: "payment-service", module: "src/payments/validation", occurred: d(103), correctiveActionDone: false },
    ],
    docs: [
      { id: "DOC-RB-OLD", title: "payment-service runbook", kind: "runbook", service: "payment-service", verified: true, updated: d(85) },
    ],
    dependencies: [
      { id: "DEP-1", name: "auth-service token API v2", ownerTeam: "Identity", status: "unverified", issueKey: "PLAT-31", updated: d(2) },
    ],
    approvals: [
      { id: "APR-1", role: "Release Manager", approved: true, by: "Priya Raman", updated: d(1) },
      { id: "APR-2", role: "QA Lead", approved: true, by: "Dana Whitfield", updated: d(1) },
      { id: "APR-3", role: "Security Lead", approved: false },
    ],
    teamwork: { dataSource: "DEMO", goal: "Q4 goal: complete payments platform migration", project: "PAYMENTS", ownerTeam: "Payments Team", dependsOnProjects: ["AUTH", "PLATFORM"], decisions: [{ title: "Refresh token rotation policy", status: "unresolved" }] },
  };
}

/** RELEASE 2026.41: healthy, everything verified and fresh. */
function ready(): Dataset {
  return {
    dataSource: "DEMO",
    now: DEMO_NOW,
    release: {
      id: "2026.41", name: "Release 2026.41", version: "2026.41", service: "checkout-service", project: "CHECKOUT",
      plannedDate: d(7), owner: "Priya Raman",
      summary: "Checkout cart summary redesign and address autocomplete.",
    },
    issues: [
      { key: "CHK-210", summary: "Cart summary redesign", type: "Story", status: "Done", priority: "High", assignee: "Dev Nia", critical: false, isSecurity: false, component: "cart-ui", updated: d(9), blockedBy: [], prIds: ["PR-201"] },
      { key: "CHK-211", summary: "Address autocomplete", type: "Story", status: "Done", priority: "Medium", assignee: "Dev Ravi", critical: false, isSecurity: false, component: "address", updated: d(9), blockedBy: [], prIds: ["PR-202"] },
      { key: "CHK-212", summary: "Order confirmation copy fixes", type: "Task", status: "Done", priority: "Low", assignee: "Dev Nia", critical: false, isSecurity: false, component: "cart-ui", updated: d(8), blockedBy: [], prIds: ["PR-203"] },
      { key: "SEC-150", summary: "Security review: address autocomplete input handling", type: "Security", status: "Done", priority: "High", assignee: "Sam Okafor", critical: false, isSecurity: true, component: "address", updated: d(8), blockedBy: [], prIds: [] },
    ],
    pullRequests: [
      { id: "PR-201", title: "Cart summary redesign (CHK-210)", repo: "checkout-web", service: "checkout-service", issueKeys: ["CHK-210"], merged: true, requiredApprovals: 1, reviewers: [{ name: "Ravi", approved: true }], filesChanged: ["src/cart/Summary.tsx"], touchesCriticalModule: false, commitShas: ["aa11bb2"], updated: d(9) },
      { id: "PR-202", title: "Address autocomplete (CHK-211)", repo: "checkout-web", service: "checkout-service", issueKeys: ["CHK-211"], merged: true, requiredApprovals: 1, reviewers: [{ name: "Nia", approved: true }], filesChanged: ["src/address/autocomplete.ts"], touchesCriticalModule: false, commitShas: ["cc33dd4"], updated: d(9) },
      { id: "PR-203", title: "Confirmation copy (CHK-212)", repo: "checkout-web", service: "checkout-service", issueKeys: ["CHK-212"], merged: true, requiredApprovals: 1, reviewers: [{ name: "Ravi", approved: true }], filesChanged: ["src/cart/copy.ts"], touchesCriticalModule: false, commitShas: ["ee55ff6"], updated: d(8) },
    ],
    builds: [{ id: "BLD-5410", pipeline: "checkout-web / release-2026.41", status: "passed", prIds: ["PR-201", "PR-202", "PR-203"], finished: d(7) }],
    tests: [
      { id: "T-2001", title: "cart summary unit suite", kind: "unit", status: "passed", issueKeys: ["CHK-210"], prIds: ["PR-201"], finished: d(8) },
      { id: "T-2002", title: "autocomplete integration suite", kind: "integration", status: "passed", issueKeys: ["CHK-211"], prIds: ["PR-202"], finished: d(8) },
      { id: "T-2003", title: "confirmation copy unit suite", kind: "unit", status: "passed", issueKeys: ["CHK-212"], prIds: ["PR-203"], finished: d(8) },
    ],
    securityFindings: [
      { id: "SF-3", title: "Autocomplete input not length-limited", severity: "medium", status: "resolved", issueKey: "CHK-211", reviewComplete: true, updated: d(8) },
    ],
    incidents: [],
    docs: [{ id: "DOC-RB-41", title: "checkout-service rollback procedure", kind: "rollback", service: "checkout-service", verified: true, updated: d(6) }],
    dependencies: [{ id: "DEP-41", name: "address-lookup provider contract", ownerTeam: "Platform", status: "ready", updated: d(7) }],
    approvals: [
      { id: "APR-41-1", role: "Release Manager", approved: true, by: "Priya Raman", updated: d(7) },
      { id: "APR-41-2", role: "QA Lead", approved: true, by: "Dana Whitfield", updated: d(7) },
      { id: "APR-41-3", role: "Security Lead", approved: true, by: "Sam Okafor", updated: d(7) },
    ],
    teamwork: { dataSource: "DEMO", goal: "Q4 goal: lift checkout conversion", project: "CHECKOUT", ownerTeam: "Checkout Team", dependsOnProjects: ["PLATFORM"], decisions: [{ title: "Address provider selection", status: "decided" }] },
  };
}

/** RELEASE 2026.40: moderate evidence gaps. */
function review(): Dataset {
  return {
    dataSource: "DEMO",
    now: DEMO_NOW,
    release: {
      id: "2026.40", name: "Release 2026.40", version: "2026.40", service: "notification-service", project: "PLATFORM",
      plannedDate: d(-3), owner: "Priya Raman",
      summary: "Notification batching and delivery-status improvements.",
    },
    issues: [
      { key: "PLAT-20", summary: "Batch notification sender", type: "Story", status: "Done", priority: "High", assignee: "Dev Kofi", critical: false, isSecurity: false, component: "sender", updated: d(10), blockedBy: [], prIds: ["PR-301"] },
      { key: "PLAT-21", summary: "Delivery status tracking", type: "Story", status: "Done", priority: "Medium", assignee: "Dev Mei", critical: false, isSecurity: false, component: "status", updated: d(10), blockedBy: [], prIds: ["PR-302"] },
      { key: "PLAT-22", summary: "Template localization fixes", type: "Task", status: "Done", priority: "Low", assignee: "Dev Kofi", critical: false, isSecurity: false, component: "templates", updated: d(9), blockedBy: [], prIds: ["PR-303"] },
    ],
    pullRequests: [
      { id: "PR-301", title: "Batch sender (PLAT-20)", repo: "notify-core", service: "notification-service", issueKeys: ["PLAT-20"], merged: true, requiredApprovals: 2, reviewers: [{ name: "Mei", approved: true }, { name: "Kofi", approved: false }], filesChanged: ["src/sender/batch.ts"], touchesCriticalModule: false, commitShas: ["301aaa1"], updated: d(10) },
      { id: "PR-302", title: "Delivery status (PLAT-21)", repo: "notify-core", service: "notification-service", issueKeys: ["PLAT-21"], merged: true, requiredApprovals: 1, reviewers: [{ name: "Kofi", approved: true }], filesChanged: ["src/status/track.ts"], touchesCriticalModule: false, commitShas: ["302bbb2"], updated: d(10) },
      { id: "PR-303", title: "Localization fixes (PLAT-22)", repo: "notify-core", service: "notification-service", issueKeys: ["PLAT-22"], merged: true, requiredApprovals: 1, reviewers: [{ name: "Mei", approved: true }], filesChanged: ["src/templates/i18n.ts"], touchesCriticalModule: false, commitShas: ["303ccc3"], updated: d(9) },
    ],
    builds: [{ id: "BLD-5300", pipeline: "notify-core / release-2026.40", status: "passed", prIds: ["PR-301", "PR-302", "PR-303"], finished: d(2) }],
    tests: [
      { id: "T-3001", title: "batch sender integration suite", kind: "integration", status: "passed", issueKeys: ["PLAT-20"], prIds: ["PR-301"], finished: d(3) },
      { id: "T-3002", title: "delivery status unit suite", kind: "unit", status: "passed", issueKeys: ["PLAT-21"], prIds: ["PR-302"], finished: d(3) },
    ],
    securityFindings: [],
    incidents: [],
    docs: [{ id: "DOC-RB-40", title: "notification-service rollback procedure", kind: "rollback", service: "notification-service", verified: true, updated: d(40) }],
    dependencies: [{ id: "DEP-40", name: "message-queue cluster upgrade", ownerTeam: "Infrastructure", status: "unverified", updated: d(4) }],
    approvals: [
      { id: "APR-40-1", role: "Release Manager", approved: true, by: "Priya Raman", updated: d(2) },
      { id: "APR-40-2", role: "QA Lead", approved: true, by: "Dana Whitfield", updated: d(2) },
      { id: "APR-40-3", role: "Security Lead", approved: true, by: "Sam Okafor", updated: d(2) },
    ],
    teamwork: { dataSource: "DEMO", project: "PLATFORM", ownerTeam: "Platform Team", dependsOnProjects: [], decisions: [] },
  };
}

export function createDemoDataset(id: DemoReleaseId): Dataset {
  return structuredClone({ "2026.42": risky, "2026.41": ready, "2026.40": review }[id]());
}

export function createAllDemoDatasets(): Record<DemoReleaseId, Dataset> {
  return { "2026.42": createDemoDataset("2026.42"), "2026.41": createDemoDataset("2026.41"), "2026.40": createDemoDataset("2026.40") };
}
