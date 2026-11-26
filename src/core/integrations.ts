/** Integration status model. Honest by construction: nothing is CONNECTED unless a capability check proved it. */
import type { IntegrationStatus, TeamworkContext } from "./types";

export interface Capabilities {
  mode: "demo" | "forge";
  jira?: "ok" | "denied" | "error";
  bitbucket?: "ok" | "denied" | "error" | "not-configured";
  confluence?: "ok" | "denied" | "error";
  rovo?: "ok" | "not-enabled";
  teamworkGraph?: "ok" | "denied" | "error" | "not-enabled";
  llm?: "ok" | "not-enabled";
}

export const DEMO_CAPS: Capabilities = { mode: "demo" };

const st = (c: Capabilities, v: string | undefined, fallbackDemo = true): IntegrationStatus["state"] =>
  c.mode === "demo" ? (fallbackDemo ? "DEMO" : "NOT CONFIGURED") : v === "ok" ? "CONNECTED" : v === "denied" ? "PERMISSION REQUIRED" : v === "error" ? "UNAVAILABLE" : "NOT CONFIGURED";

export function integrationStatuses(c: Capabilities): IntegrationStatus[] {
  const demo = c.mode === "demo";
  return [
    { id: "forge", name: "Forge environment", state: demo ? "DEMO" : "CONNECTED", verified: !demo, detail: demo ? "Running as a local demo outside Forge. All data is fictional demo data." : "Running inside an Atlassian Forge installation.", setup: "Install the Forge CLI, run `forge login`, then `forge deploy` and `forge install` (see docs/setup)." },
    { id: "jira", name: "Jira", state: st(c, c.jira), verified: !demo && c.jira === "ok", detail: demo ? "Demo issues only." : c.jira === "ok" ? "Reading issues via the Jira REST API as the current user." : "Jira could not be read.", setup: "Install the app on a Jira site and approve the read:jira-work and write:jira-work scopes." },
    { id: "bitbucket", name: "Bitbucket", state: st(c, c.bitbucket), verified: !demo && c.bitbucket === "ok", detail: demo ? "Demo pull requests only." : c.bitbucket === "ok" ? "Pull request data readable." : "Bitbucket is not configured for this install. PR links fall back to the Jira development panel where available.", setup: "Connect Bitbucket to Jira and grant the app access; Bitbucket Cloud API access from Forge must be confirmed for your workspace." },
    { id: "confluence", name: "Confluence", state: st(c, c.confluence), verified: !demo && c.confluence === "ok", detail: demo ? "Demo rollback docs only." : c.confluence === "ok" ? "Searching runbooks and rollback pages." : "Confluence could not be read.", setup: "Approve the Confluence read scope when installing." },
    { id: "rovo", name: "Rovo agent", state: demo ? "NOT CONFIGURED" : c.rovo === "ok" ? "CONNECTED" : "NOT CONFIGURED", verified: !demo && c.rovo === "ok", detail: demo ? "The Release Detective agent is defined in the manifest but is not active in the local demo." : c.rovo === "ok" ? "Release Detective agent is installed." : "Rovo is not enabled for this site, so the agent is not active.", setup: "Requires Rovo on the site. After install, open Rovo, find Release Detective and test it (see docs/integration)." },
    { id: "teamwork-graph", name: "Teamwork Graph", state: demo ? "DEMO" : c.teamworkGraph === "ok" ? "CONNECTED" : c.teamworkGraph === "denied" ? "PERMISSION REQUIRED" : c.teamworkGraph === "error" ? "UNAVAILABLE" : "NOT CONFIGURED", verified: !demo && c.teamworkGraph === "ok", detail: demo ? "Isolated DEMO context. Not a live Teamwork Graph call." : c.teamworkGraph === "ok" ? "Live Teamwork Graph context." : "Teamwork Graph API access has not been verified, so TrustLens does not use it.", setup: "API availability must be confirmed for your tenant; until then the app shows UNAVAILABLE." },
    { id: "ai-provider", name: "AI provider", state: demo ? "DEMO" : c.llm === "ok" ? "CONNECTED" : "NOT CONFIGURED", verified: !demo && c.llm === "ok", detail: "The deterministic investigator is always available. No API key is stored in the app.", setup: "Optional: enable a Forge-supported LLM capability. No secrets are ever sent to or stored in the client." },
  ];
}

export function teamworkLabel(t?: TeamworkContext): "LIVE TEAMWORK GRAPH DATA" | "DEMO DATA" | "UNAVAILABLE" {
  if (!t || t.dataSource === "UNAVAILABLE") return "UNAVAILABLE";
  return t.dataSource === "LIVE" ? "LIVE TEAMWORK GRAPH DATA" : "DEMO DATA";
}
