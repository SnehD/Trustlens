# 06 - Forge integration

**Status: built for Forge; registered, deployed and installed on Jira and Confluence (production); verified live on a real Jira Cloud site (18 Dec 2026).** Source documents: `docs/integration/FORGE_INTEGRATION.md`, `docs/setup/SETUP.md`.

## Manifest summary (`manifest.yml`)

| Item | Value |
|---|---|
| UI module | `jira:globalPage` key `trustlens-release-intelligence`, title TrustLens, `resource: main` (`dist/frontend`), `resolver.function: resolver`, `layout: blank` |
| Functions | 10: `resolver` (`backend/index.handler`) and nine `rv-*` handlers for Rovo actions |
| Rovo actions | 9 (8 `GET`, 1 `CREATE`) |
| Rovo agent | 1 (`release-detective`) |
| LLM module | 1 (`llm`, key `trustlens-llm`, `model: claude`) for the optional Forge LLM provider. Adding it is a major version upgrade: site admins must approve it. Forge LLMs API is Preview |
| Scopes | `read:jira-work`, `write:jira-work`, `search:confluence` |
| Runtime | `nodejs22.x` |
| External egress | none declared (`permissions.external` absent) |
| `app.id` | real id written by `forge register` (`ari:cloud:ecosystem::app/dd2bc907-9ed7-4559-853e-9ebac8449cba`); the id is not a secret |

Function keys are kept short (`rv-*`) because the manifest validator limits function keys to 23 characters.

## Identity and permissions

All Atlassian calls use `asUser()`, so Jira/Confluence enforce the signed-in user's rights. (The bare `requestJira` export in `@forge/api` 8.5.1 is wired to an unauthenticated provider, so it is not used.) The actor recorded for writes comes from the runtime context, never from the payload. A CREATE_ISSUES permission check (`/rest/api/3/mypermissions`) runs before any write.

## Jira and Confluence REST endpoints used

| Purpose | Endpoint | Scope |
|---|---|---|
| Projects | `GET /rest/api/3/project/search` | read:jira-work |
| Versions | `GET /rest/api/3/project/{key}/version`, `GET /rest/api/3/version/{id}` | read:jira-work |
| Release issues, incidents, duplicate lookup | `POST /rest/api/3/search/jql` (`nextPageToken`) | read:jira-work |
| PR links | `GET /rest/api/3/issue/{key}/remotelink` | read:jira-work |
| Permission check | `GET /rest/api/3/mypermissions` | read:jira-work |
| Create, link, audit property | `POST /rest/api/3/issue`, `POST /rest/api/3/issueLink`, `PUT/GET /rest/api/3/issue/{key}/properties/trustlens.remediation` | write:jira-work |
| Rollback/runbook pages | `GET /wiki/rest/api/search` (CQL) | search:confluence |

The legacy `/rest/api/3/search` was removed by Atlassian, so only `/search/jql` is used (partly verified from KB/community statements).

## Live data mapping

- Release = Jira project version (`PROJECT:versionId`); scope = issues with `fixVersion` equal to the version name.
- Critical issue = priority Highest/Blocker or label `critical`; security issue = type `Security` or label `security`.
- Incidents = issues labelled `incident` in the last 90 days.
- Rollback/runbook docs = Confluence pages with `rollback` or `runbook` plus the project or version name in the title; verified only when labelled `rollback-verified`.
- PR ids come from Jira remote links to `bitbucket.org` or `github.com` pull-request URLs. **No PullRequest, build, test or URL is fabricated.**
- `dataset.notConfigured` contains `bitbucket`, `ci`, `security-scan`; tests, security findings and approvals are **inferred from Jira labels, issue types and links** (INFERRED, never VERIFIED; `docs/setup/JIRA_CONVENTIONS.md`). `dataset.unavailable` lists Jira or Confluence when they cannot be read, and then the release is **UNKNOWN**. Mock-tested only; not run on a real site.

## Forge LLM provider (MOCK-TESTED / NOT VERIFIED LIVE)

Uses the official `@forge/llm` package (Forge LLMs API, documented by Atlassian as Preview: https://developer.atlassian.com/platform/forge/runtime-reference/forge-llms-api-reference/ ). `chat()` is called with an Atlassian-hosted model picked from `list()` (prefers an active sonnet-class model). The model only phrases an investigation over the deterministic assessment; it never scores risk, sets readiness or takes actions. It receives a minimal evidence package (no secrets, emails or assignee names); evidence text is treated as untrusted data; output must be JSON; every cited evidence id is validated against the real evidence; confidence is computed by code and capped at medium; any failure falls back to the deterministic investigator with a note. Data stays on the Atlassian platform; no external AI egress. Used only with LIVE data and only when a `list()` probe succeeds; otherwise the UI shows it unavailable with the reason. Tested with a mocked client only (9 tests). Verifying it needs a deployed app (`forge login`, `deploy`, `install`) and Preview eligibility. Rovo is unchanged (agent defined, not verified running; reached through Rovo chat, not an in-app provider).

## Resilience and safety

8 s timeout per request, at most 2 retries on HTTP 429 honouring `Retry-After` (capped at 5 s), caps of 10 pages and 300 issues (truncation marks Jira unavailable), upstream bodies never forwarded, errors sanitised. All **mock-tested**.

## VERIFIED / NOT VERIFIED

| Claim | Status |
|---|---|
| `jira:globalPage`, `rovo:agent`, `action` module fields; `nodejs22.x`; scope names | VERIFIED in Atlassian docs / installed `@forge/manifest` 13.9.1 |
| `manifest.yml` (including the `llm` module) passes the CLI schema validation | VERIFIED offline (`npm run forge:validate`) |
| `@forge/llm` calls and the Forge LLM provider against the real service | MOCK-TESTED / NOT VERIFIED LIVE (Preview API; needs deploy, install, admin approval, eligibility) |
| `forge lint` | VERIFIED: "No issues found" (local run, 18 Dec 2026) |
| `app.id` and `forge register` | VERIFIED: registered; real id in `manifest.yml` |
| `handler: backend/index.<export>` resolves to `src/backend/index.ts` | VERIFIED: deployed, and the app answers from Jira |
| Backend bundles with the Forge bundler (TypeScript, `../core` imports) | VERIFIED: `forge deploy` succeeded |
| Custom UI renders inside Jira | NOT VERIFIED |
| Resolver/adapter behaviour, pagination, 401/403/429/500/timeout mapping, idempotent create, confirmation gate | MOCK-TESTED, plus live reads VERIFIED on a real site |
| Live Jira reads (JQL, fix versions, labels) and Confluence search (rollback pages) | **VERIFIED live** (18 Dec 2026, PAY sample project) |
| Bitbucket from a Jira-installed app | NOT VERIFIED, not implemented |

## Known limitations

- R1 in live mode reads Jira remote links only; a PR attached only through the development panel appears unlinked.
- No `@forge/kvs`: write audit is an issue property (editable by users with edit rights on that issue).
- Idempotency across two simultaneous calls on *different* Forge instances is not guaranteed (no distributed lock).
