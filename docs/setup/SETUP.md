# Setup, deploy and verification status

Created by Sneha Dalvi.

## Prerequisites

- Node.js 22.x (22.23.4 or later) or 24.x, per the Forge getting-started page.
- An Atlassian account and a Jira Cloud site you can install apps on (a free developer site works; `forge install --demo-site` can provision a demo site).
- Rovo enabled on the site if you want to use the Release Detective agent.

## Steps

```bash
# 1. dependencies (already installed in this repo; otherwise)
npm install
npm install -g @forge/cli          # or use `npx forge`; verify with: forge --version

# 2. log in with an Atlassian API token (create it at id.atlassian.com, choose Forge)
forge login                        # or set FORGE_EMAIL and FORGE_API_TOKEN for CI

# 3. register the app (writes the real app.id into manifest.yml)
forge register                     # run it ONCE; re-running disconnects the app from earlier storage/variables

# 4. validate
npm run forge:validate             # offline schema validation of manifest.yml (no login needed)
npm run forge:lint                 # `forge lint`, needs login
npm run typecheck && npm run lint && npm test

# 5. build the Custom UI in forge mode (live data via resolvers, no demo data)
npm run build:forge                # same as VITE_TRUSTLENS_MODE=forge npx vite build; output: dist/frontend

# 6. deploy and install
forge deploy                       # development environment by default
forge install                      # choose Jira and your site; approve read:jira-work, write:jira-work, search:confluence
forge tunnel                       # optional: hot reload and logs in development
```

After changing scopes or modules, `forge deploy` then `forge install --upgrade`.

### Forge LLM (optional, MOCK-TESTED / NOT VERIFIED LIVE)

- `manifest.yml` declares the `llm` module (key `trustlens-llm`, `model: claude`). Adding it is a **major version upgrade**, so site admins must approve it at install/upgrade time (`forge install --upgrade`).
- The Forge LLMs API is a **Preview** feature. Your app/site must be eligible for it (https://developer.atlassian.com/platform/forge/runtime-reference/forge-llms-api-reference/ ). If it is not enabled, the provider reports itself unavailable with the reason and the built-in investigator answers. Nothing breaks.
- It is used only with LIVE Atlassian data, never when `TRUSTLENS_DEMO` is true.
- How to test it after deploy: open TrustLens in Jira with live data, go to Release Detective, pick **Forge LLM** as the provider and ask a question. Expected: the answer says "Written by Forge LLM (<model>)", cites evidence ids, and confidence is at most `medium`. If the provider is greyed out, read the reason shown. If the answer says it fell back to the deterministic investigator, the call failed or the output was rejected.
- This has not been done: the code is tested only with a mocked client.

### Using it

- Jira: open the app named TrustLens from the apps menu (a Jira global page). In LIVE mode releases are Jira versions of your projects.
- Demo data inside Forge: `forge variables set TRUSTLENS_DEMO true`, `forge deploy`. Everything is then labelled DEMO. Remove the variable and redeploy for live data.
- Live data conventions: release scope = issues whose `fixVersion` equals the version name; incidents = issues labelled `incident`; verified runbooks = Confluence pages labelled `rollback-verified`; rollback/runbook pages need `rollback` or `runbook` in the title (or the label `rollback`) plus the project name or version name in the title. Tests, security and approvals use more labels (`tested`, `security`, `approved`, `release-approval`, `security-review`, `no-code-change`): see [JIRA_CONVENTIONS.md](JIRA_CONVENTIONS.md).
- Rovo: see `docs/integration/ROVO_AGENT.md`.

### Expected LIVE behaviour (by design)

LIVE releases are judged from **Jira-native evidence**: Bitbucket, CI and security-scan have no connector (recorded in `dataset.notConfigured`), so tests, security and approvals are inferred from Jira labels, issue types and links and marked INFERRED, never VERIFIED. See [JIRA_CONVENTIONS.md](JIRA_CONVENTIONS.md). A project that does not follow those conventions will mostly show MISSING findings and BLOCKED. If Jira or Confluence cannot be read (or the issue list is truncated), the release is UNKNOWN: unknown is never shown as safe. A sample project with a BLOCKED, a READY and a REVIEW REQUIRED release is in [JIRA_SAMPLE_PROJECT.md](JIRA_SAMPLE_PROJECT.md). This behaviour is mock-tested only; it has not been run on a real site.

### Permissions and entitlements

| Need | Why |
|---|---|
| `read:jira-work` | read projects, versions, issues, links, remote links, permissions, issue properties |
| `write:jira-work` | create the remediation issue, its link and its audit property (only after confirmation) |
| `search:confluence` | CQL search for rollback and runbook pages |
| User permission CREATE_ISSUES in the project | checked before any create |
| Rovo (site entitlement) | only for the agent; not needed for the Jira page |
| Forge LLMs (Preview eligibility + admin approval of the `llm` module) | only for the optional Forge LLM provider; not needed for the Jira page |

No external egress, no Bitbucket or Teamwork Graph scopes, no storage scope.

## VERIFIED / NOT VERIFIED

| Claim | Status | Evidence |
|---|---|---|
| `jira:globalPage` fields (key, title, resource, resolver.function, layout blank for Custom UI) | VERIFIED in docs | https://developer.atlassian.com/platform/forge/manifest-reference/modules/jira-global-page/ |
| `rovo:agent` fields (key, name <=30 chars, description, prompt, conversationStarters, actions) | VERIFIED in docs | https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-agent/ |
| `action` module (key, name, function, actionVerb GET/CREATE/UPDATE/DELETE/TRIGGER, inputs string/integer/number/boolean, return string or JSON object) | VERIFIED in docs | https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-action/ |
| `app.runtime.name` allows nodejs20.x, nodejs22.x, nodejs24.x | VERIFIED in docs | https://developer.atlassian.com/platform/forge/manifest-reference/ |
| Scope names read:jira-work, write:jira-work, search:confluence exist | VERIFIED in the installed `@forge/manifest` 13.9.1 scope lists; `search:confluence` is the classic scope listed for CQL search in the Confluence REST docs | https://developer.atlassian.com/cloud/confluence/rest/v1/api-group-search/ |
| manifest.yml passes the CLI's schema validation (function key length, module shapes, scopes) | VERIFIED by running the validator offline (`npm run forge:validate`) | local run |
| `forge lint` | VERIFIED: "No issues found" | local run, 18 Dec 2026 |
| `forge register` writes the real `app.id` into manifest.yml | VERIFIED: registered | https://developer.atlassian.com/platform/forge/cli-reference/register/ |
| Env vars via `forge variables set` and `process.env` | VERIFIED in docs | https://developer.atlassian.com/platform/forge/environments-and-versions/ |
| Legacy Jira `/rest/api/3/search` removed; `/rest/api/3/search/jql` with `nextPageToken` is current | PARTLY VERIFIED: Atlassian KB/community statements via search; the REST reference page itself could not be fully read | search results |
| `@forge/api` has no `storage` export in 8.5.1; `@forge/kvs` is the recommended package | VERIFIED locally (index.d.ts) and in docs | https://developer.atlassian.com/platform/forge/runtime-reference/storage-api/ |
| Bitbucket from a Jira-installed app | NOT VERIFIED, not implemented. `requestBitbucket` exists; docs address workspace-installed apps | https://developer.atlassian.com/platform/forge/apis-reference/fetch-api-product.requestbitbucket/ |
| Teamwork Graph API | NOT IMPLEMENTED (Preview; needs scopes and curated queries; no verified query) | https://developer.atlassian.com/platform/forge/call-the-teamwork-graph-api/ |
| `handler: backend/index.<export>` resolves to `src/backend/index.ts` | VERIFIED: deployed and running | local run |
| Backend bundles with the Forge bundler (TypeScript, `../core` imports) | VERIFIED: `forge deploy` succeeded | local run |
| Resolver and Rovo action behaviour, adapters, pagination, 401/403/429/500/timeout mapping, idempotent create, confirmation gate, unavailable -> UNKNOWN | UNIT/INTEGRATION TESTED WITH MOCKS only (`tests/integration`, 87 tests, including 9 for the Forge LLM provider with a mocked client, 15 for Jira-native evidence and 4 that check the sample CSV against a mocked Jira) | `npm run test:integration` |
| `llm` module (key, `model: claude`) passes offline manifest validation | VERIFIED by running the validator offline (`npm run forge:validate`) | local run |
| `@forge/llm` `chat()` / `list()` usage and the Forge LLM provider's behaviour | MOCK-TESTED / NOT VERIFIED LIVE: Forge LLMs API is Preview; no deployed app, no real model call, no admin approval flow run | https://developer.atlassian.com/platform/forge/runtime-reference/forge-llms-api-reference/ |
| Local test totals | unit 12, UI 18, integration 87 = 117 passed; Playwright 4 passed; `tsc` and `eslint` clean; `forge:validate` OK | last local runs |
| Live Jira reads (JQL, fix versions, labels) and Confluence search (rollback pages) on a real site | VERIFIED live, 18 Dec 2026, PAY sample project | local run |
| Rovo agent visible and working in Rovo | NOT VERIFIED (defined only) | none |
| Custom UI renders in Jira | NOT VERIFIED here (frontend owned separately; `dist/frontend` not built by this task) | none |
