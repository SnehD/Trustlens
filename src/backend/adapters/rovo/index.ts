/**
 * Rovo adapter: tool catalogue and capability.
 *
 * The Release Detective agent and its actions are DEFINED in manifest.yml. Whether Rovo is enabled
 * on a given site cannot be probed from a Forge function with any documented API, so the capability
 * is reported as "not-enabled" (status: NOT CONFIGURED) until a human has opened the agent in Rovo.
 * Nothing here claims the agent works live.
 */
import type { Capabilities } from "../../../core";

/** Semantic tool name -> manifest action key (kebab-case) -> manifest function key (max 23 chars) -> exported handler. */
export const ROVO_TOOLS = [
  { tool: "inspect_release", actionKey: "inspect-release", functionKey: "rv-inspect", handler: "rovoInspectRelease", verb: "GET" },
  { tool: "analyze_release_risk", actionKey: "analyze-release-risk", functionKey: "rv-risk", handler: "rovoAnalyzeReleaseRisk", verb: "GET" },
  { tool: "get_release_evidence", actionKey: "get-release-evidence", functionKey: "rv-evidence", handler: "rovoGetReleaseEvidence", verb: "GET" },
  { tool: "inspect_linked_jira_issues", actionKey: "inspect-linked-jira-issues", functionKey: "rv-issues", handler: "rovoInspectLinkedJiraIssues", verb: "GET" },
  { tool: "inspect_pull_requests", actionKey: "inspect-pull-requests", functionKey: "rv-prs", handler: "rovoInspectPullRequests", verb: "GET" },
  { tool: "find_missing_evidence", actionKey: "find-missing-evidence", functionKey: "rv-missing", handler: "rovoFindMissingEvidence", verb: "GET" },
  { tool: "investigate_related_incidents", actionKey: "investigate-related-incidents", functionKey: "rv-incidents", handler: "rovoInvestigateRelatedIncidents", verb: "GET" },
  { tool: "generate_remediation_plan", actionKey: "generate-remediation-plan", functionKey: "rv-plan", handler: "rovoGenerateRemediationPlan", verb: "GET" },
  { tool: "create_remediation_issue", actionKey: "create-remediation-issue", functionKey: "rv-create", handler: "rovoCreateRemediationIssue", verb: "CREATE" },
] as const;

export function rovoCapability(): NonNullable<Capabilities["rovo"]> {
  return "not-enabled";
}
