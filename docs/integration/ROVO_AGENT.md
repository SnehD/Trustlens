# Release Detective (Rovo agent)

Created by Sneha Dalvi.

**Status: DEFINED, not verified live.** The agent and its 9 actions are declared in `manifest.yml`, the manifest passes offline schema validation, and the action handlers are unit-tested with mocks. It has not been deployed or run in Rovo. It works only on sites where Rovo is available and enabled for the user. TrustLens reports the Rovo integration as `NOT CONFIGURED` because no documented API lets a function detect that.

Rovo vs the Forge LLM provider: Rovo chat is how users reach this agent, so Rovo is **not** a working in-app provider (the live backend reports it unavailable with that explanation; the demo UI lists it as unavailable). The separate, optional Forge LLM provider (`@forge/llm`, Preview, MOCK-TESTED / NOT VERIFIED LIVE) is documented in `docs/integration/FORGE_INTEGRATION.md`. Both wrap the same deterministic service layer.

## Behaviour (prompt in `manifest.yml`)

Release Detective investigates a release using connected evidence: identifies the release, gathers context, detects inconsistencies and missing evidence, distinguishes verified facts from inference, explains impact, cites evidence ids, and recommends prioritized steps. It never invents evidence, never calls a release safe solely because CI passed, never makes deployment decisions for a human, and asks for explicit confirmation before creating Jira issues. It must state the `dataSource` (LIVE or DEMO) and say UNKNOWN when a source is unreadable.

## Tools

| Tool (semantic) | Manifest action key | Function key | Handler export | Verb | Writes |
|---|---|---|---|---|---|
| inspect_release | inspect-release | rv-inspect | rovoInspectRelease | GET | no |
| analyze_release_risk | analyze-release-risk | rv-risk | rovoAnalyzeReleaseRisk | GET | no |
| get_release_evidence | get-release-evidence | rv-evidence | rovoGetReleaseEvidence | GET | no |
| inspect_linked_jira_issues | inspect-linked-jira-issues | rv-issues | rovoInspectLinkedJiraIssues | GET | no |
| inspect_pull_requests | inspect-pull-requests | rv-prs | rovoInspectPullRequests | GET | no |
| find_missing_evidence | find-missing-evidence | rv-missing | rovoFindMissingEvidence | GET | no |
| investigate_related_incidents | investigate-related-incidents | rv-incidents | rovoInvestigateRelatedIncidents | GET | no |
| generate_remediation_plan | generate-remediation-plan | rv-plan | rovoGenerateRemediationPlan | GET | no |
| create_remediation_issue | create-remediation-issue | rv-create | rovoCreateRemediationIssue | CREATE | yes, one Jira issue |

Inputs: `release` (string; a release id such as `PLAT:10001` or an exact version name). `create-remediation-issue` additionally takes `findingId` and `confirmed` (boolean). Each handler is a thin wrapper over the same service functions as the UI resolvers (`src/backend/rovo/actions.ts`) and returns concise JSON with evidence ids and `dataSource`. Errors are returned as `{ ok:false, error }`, never thrown.

`create_remediation_issue` refuses unless `confirmed === true` (strings are refused), performs no Jira call when unconfirmed, and is idempotent (second call returns the existing issue). Per the Atlassian docs, agents triggered by automation rules do not invoke `CREATE` actions.

## Test it (after deploy and install)

1. Confirm Rovo is enabled on the site.
2. Open Rovo and find the agent named Release Detective (the exact navigation may vary by site; not verified).
3. Ask: "Is release PLAT:10001 ready?" and "Show the remediation plan". Check that evidence ids and the data source are quoted.
4. Ask it to create an issue; it must ask you first. Confirm, then ask again to see the idempotent response.
5. Optional offline check: `npm run test:integration` exercises the handlers with mocks.

Docs consulted: https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-agent/ and https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-action/.
