# Forge integration

Created by Sneha Dalvi.

## Architecture

```
Jira global page (Custom UI, dist/frontend)  --invoke-->  resolver function  (src/backend/index.ts `handler`)
Rovo agent "Release Detective" --actions-->  9 action functions (src/backend/index.ts `rovo*`)
                                   both call src/backend/service.ts
                                         |-- adapters/jira        (asUser().requestJira)
                                         |-- adapters/confluence  (asUser().requestConfluence)
                                         |-- adapters/bitbucket   (NOT CONNECTED, no calls)
                                         |-- adapters/teamwork-graph (interface only, UNAVAILABLE)
                                         |-- adapters/rovo        (tool catalogue, capability)
                                         |-- adapters/forge-llm   (@forge/llm provider for Release Detective, MOCK-TESTED / NOT VERIFIED LIVE)
                                         `-- core (pure TS): assess(), graph, remediation plan, detective
```

All Atlassian calls use `asUser()` so Jira/Confluence permissions of the signed-in user apply. (The bare `requestJira` export of `@forge/api` 8.5.1 is wired to an unauthenticated provider, so it is not used.)

## Manifest (`manifest.yml`)

Modules: `jira:globalPage` (Custom UI `resource: main` -> `dist/frontend`, `resolver.function: resolver`, `layout: blank`), `function` x10, `action` x9, `rovo:agent` x1, `llm` x1 (key `trustlens-llm`, `model: claude`). Scopes: `read:jira-work`, `write:jira-work`, `search:confluence`. Runtime `nodejs22.x`. No `permissions.external` (no egress).

## Forge LLM provider (Release Detective) - MOCK-TESTED / NOT VERIFIED LIVE

Files: `src/backend/adapters/forge-llm/index.ts` (provider, probe, validation) and `real-client.ts` (the only file that imports `@forge/llm`, loaded lazily so a missing or unapproved module cannot crash the resolvers).

- Uses the official `@forge/llm` package (Forge LLMs API, documented by Atlassian as **Preview**: https://developer.atlassian.com/platform/forge/runtime-reference/forge-llms-api-reference/ ). It calls `chat()` with an Atlassian-hosted model picked from `list()` (prefers an active sonnet-class model, then haiku, then any active model).
- The model only **phrases** an investigation over the deterministic assessment. It never scores risk, never sets readiness, never takes actions.
- Availability: a capability probe (`list()`, 5 s timeout) runs in `providers()` (`src/backend/service.ts`) and in the capabilities check (`src/backend/adapters/live.ts`). If it fails, the UI shows "Forge LLM" as unavailable with the reason. The provider is never used in demo mode, only with LIVE Atlassian data.
- Answer pipeline: minimal EVIDENCE_PACKAGE in -> JSON out -> every cited evidence id validated -> confidence computed by code and capped at `medium`. Any failure, 25 s timeout or invalid output falls back to the deterministic investigator with a note. Details: `docs/security/SECURITY.md`.
- Adding the `llm` module is a **major version upgrade**; site admins must approve it (per Atlassian docs).
- Status: written and tested with a **mocked** LLM client only (9 tests in `tests/integration/forge-llm.test.ts`). **Not verified against the real Forge LLMs service**: that needs `forge login`, `forge deploy`, `forge install` and eligibility for the Preview API.
- Rovo is unchanged: the Release Detective Rovo agent and its 9 actions wrap the same service layer. Rovo chat is how users reach the agent, so Rovo is not an in-app provider.

`app.id` was written by `forge register` (the app is registered; the id is not a secret). To use your own copy, re-run `forge register`.

Function keys are limited to 23 characters by the manifest validator, hence `rv-*` keys. Semantic tool names map as listed in ROVO_AGENT.md.

## Jira REST endpoints used

| Purpose | Endpoint | Scope |
|---|---|---|
| list projects | `GET /rest/api/3/project/search` (startAt, maxResults, isLast) | read:jira-work |
| versions | `GET /rest/api/3/project/{key}/version`, `GET /rest/api/3/version/{id}` | read:jira-work |
| release issues, incidents, duplicate lookup | `POST /rest/api/3/search/jql` (enhanced search, `nextPageToken`) | read:jira-work |
| PR links | `GET /rest/api/3/issue/{key}/remotelink` | read:jira-work |
| permission check | `GET /rest/api/3/mypermissions` | read:jira-work |
| create | `POST /rest/api/3/issue`, `POST /rest/api/3/issueLink`, `PUT/GET /rest/api/3/issue/{key}/properties/trustlens.remediation` | write:jira-work |
| Confluence | `GET /wiki/rest/api/search` (CQL) | search:confluence |

The legacy `/rest/api/3/search` has been removed by Atlassian, so only `/search/jql` is used.

## How LIVE data maps to the core Dataset

- Release = Jira project version (`PROJECT:versionId`). Scope = issues with `fixVersion = <version name>`.
- Issue.critical = priority Highest/Blocker or label `critical`. isSecurity = issue type `Security` or label `security`. blockedBy = "is blocked by" issue links. Unknown priority names become `Medium`.
- Incidents = issues in the project labelled `incident` created in the last 90 days.
- Docs = Confluence pages whose title contains `rollback` or `runbook` AND the service (project name) or release name. `verified` only if the page has the label `rollback-verified`. No page URL is attached (core `DocRecord` has none).
- PR ids come from Jira remote links to `bitbucket.org` or `github.com` pull request URLs. No PullRequest records are created (reviews/merge state are unknown, never invented).
- `dataset.notConfigured` contains `bitbucket`, `ci`, `security-scan` (no connector). They are not "unreadable": in LIVE mode (`dataset.jiraNative = true`) tests, security findings and approvals are **inferred from Jira labels, issue types and links** and marked INFERRED, never VERIFIED (see `docs/setup/JIRA_CONVENTIONS.md`).
- `dataset.unavailable` contains `jira` / `confluence` when a read fails or the issue list was truncated (300 issues). Then the release is `UNKNOWN`, never `READY`. A release can reach `READY` only with zero active findings and every essential record either VERIFIED or INFERRED from Jira. Mock-tested only; not run on a real site.

## Known limitations

- R1 ("unlinked work") in LIVE reads Jira remote links only. An issue whose PR is attached only through the Jira development panel will appear unlinked. The dev-status API has no documented Forge-callable contract, so it is not used.
- Bitbucket: `requestBitbucket` exists in `@forge/api` 8.5.1 and calls the Bitbucket Cloud REST API, but the documentation describes apps installed in a Bitbucket workspace (route needs `workspaceId`; `asUser` only in UI Kit modules). TrustLens is a Jira app, so no verified path exists; reported `NOT CONFIGURED`.
- Persistence: `@forge/api` 8.5.1 exports no `storage`; the supported package is `@forge/kvs`, which is not installed (and `npm install` was off limits for this task). TrustLens stores its write audit as a Jira issue property and derives the ticket map from Jira itself (label + property), so no KVS is needed. Dispositions live in the UI.
- Environment: set `forge variables set TRUSTLENS_DEMO true` (then redeploy) to serve fictional demo data labelled DEMO. Unset for live.
