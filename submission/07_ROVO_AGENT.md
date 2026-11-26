# 07 - Rovo agent: Release Detective

**Status: DEFINED, NOT VERIFIED RUNNING.** The agent and its nine actions are declared in `manifest.yml`; the manifest passes offline schema validation; the action handlers are tested with mocks. The agent has not been deployed or run in Rovo, and it works only on sites where Rovo is available and enabled for the user. TrustLens reports Rovo as NOT CONFIGURED because no documented API lets a function detect it. Source: `docs/integration/ROVO_AGENT.md`.

## Behaviour (prompt in `manifest.yml`)

Investigate a release using connected evidence: identify the release, gather context, detect inconsistencies and missing evidence, separate verified facts from inference, explain impact, cite evidence ids, recommend prioritized next steps. Rules baked into the prompt:

- Never invent evidence; never call a release safe solely because CI passed; never make deployment decisions for a human.
- Always cite evidence ids, state the `dataSource` (LIVE or DEMO) and say UNKNOWN when a source could not be read.
- Creating a Jira issue requires showing the exact item and getting explicit confirmation before passing `confirmed=true`.

Conversation starters: "Is release 2026.42 ready to ship?", "What evidence is missing for this release?", "Which pull requests or issues have no linked code or tests?", "Give me a prioritized remediation plan for this release".

## Tools

| Tool | Action key | Function key | Verb | Writes |
|---|---|---|---|---|
| inspect_release | inspect-release | rv-inspect | GET | no |
| analyze_release_risk | analyze-release-risk | rv-risk | GET | no |
| get_release_evidence | get-release-evidence | rv-evidence | GET | no |
| inspect_linked_jira_issues | inspect-linked-jira-issues | rv-issues | GET | no |
| inspect_pull_requests | inspect-pull-requests | rv-prs | GET | no |
| find_missing_evidence | find-missing-evidence | rv-missing | GET | no |
| investigate_related_incidents | investigate-related-incidents | rv-incidents | GET | no |
| generate_remediation_plan | generate-remediation-plan | rv-plan | GET | no |
| create_remediation_issue | create-remediation-issue | rv-create | CREATE | one Jira issue |

Inputs: `release` (release id such as `PLAT:10001`, or an exact version name); `create-remediation-issue` also takes `findingId` and `confirmed` (boolean). Handlers are thin wrappers over the same service functions as the UI resolvers and return concise JSON with evidence ids and `dataSource`. Errors return `{ ok:false, error }` and are never thrown.

## Write safety

`create_remediation_issue` refuses unless `confirmed === true` (the string `"true"` is refused), makes no Jira call when unconfirmed, and is idempotent. Per the Atlassian docs, agents triggered by automation rules do not invoke `CREATE` actions.

## What is tested

`tests/integration/rovo.test.ts` (mocks): every tool has an exported handler plus a matching manifest action and function; read tools return concise JSON with evidence ids and the data-source label; release lookup by exact name; input validation and no throwing; confirmation gate and idempotency; secret redaction and error sanitising.

## What is NOT verified

Agent visibility in Rovo, real conversations, tool-call behaviour, and the effect of prompt injection through Jira/Confluence text (not fully mitigable; tool outputs are treated as data and writes need confirmation).

## In the demo app

The Release Detective view runs on the built-in deterministic investigator. The Rovo agent and Forge-LLM phrasing need a deployed Forge site, so the demo shows both as unavailable. Rovo chat is how users reach the agent, so Rovo is not a working in-app provider; selecting it falls back to the deterministic investigator with a visible note. The separate optional Forge LLM provider (`@forge/llm`, Preview) is MOCK-TESTED / NOT VERIFIED LIVE; see `06_FORGE_INTEGRATION.md`.

## Test it after deploy (not yet done)

1. Confirm Rovo is enabled on the site. 2. Find Release Detective in Rovo. 3. Ask "Is release PLAT:10001 ready?" and check that evidence ids and data source are quoted. 4. Ask it to create an issue: it must ask first; confirm; repeat to see the idempotent answer.
