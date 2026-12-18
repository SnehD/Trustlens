# Resolver contract

Created by Sneha Dalvi. Source of truth: `src/backend/index.ts`, `src/backend/service.ts`. Tested in `tests/integration/resolvers.test.ts`.

The Custom UI calls these through `@forge/bridge` `invoke(key, payload)`. All payloads and responses are plain JSON using the types in `src/core/types.ts`.

## Conventions

- **Errors never throw to the browser.** A failure returns `{ "ok": false, "error": { "code": "...", "message": "..." } }`. Codes: `INVALID_INPUT`, `NOT_FOUND`, `CONFIRMATION_REQUIRED`, `PERMISSION_REQUIRED`, `UNAVAILABLE`, `RATE_LIMITED`, `TIMEOUT`, `INTERNAL`. Messages are authored by TrustLens. Stack traces, tokens and upstream bodies are never returned. Success responses have no `ok` field, so the UI can test `"error" in response`.
- **Data source labelling.** Every response that carries data states `dataSource` (`"LIVE"` or `"DEMO"`). The backend serves `DEMO` only when the Forge environment variable `TRUSTLENS_DEMO` is `"true"`. A live failure never silently falls back to demo data.
- **Release ids.** LIVE: `PROJECTKEY:versionId` (for example `PLAT:10001`, a Jira project version). DEMO: `2026.42`. Demo ids are rejected in LIVE mode.
- **Identity.** The acting user is `context.accountId` supplied by the Forge runtime. The payload cannot choose the actor.

## getReleases

Payload: none.

Response:
```json
{ "dataSource": "LIVE", "releases": [
  { "id": "PLAT:10001", "name": "2026.9", "service": "Platform", "status": "UNKNOWN", "riskScore": 0, "riskBand": "Low",
    "version": "2026.9", "project": "PLAT", "plannedDate": "2026-12-01", "owner": "Pat Lead", "summary": "" } ],
  "truncated": true }
```
Items are a superset of the core `Release` plus `status`, `riskScore`, `riskBand`. LIVE lists up to 8 unreleased Jira versions across up to 10 readable projects, each fully assessed (bounded). `truncated` appears only when some could not be assessed.

## getAssessment

Payload: `{ releaseId: string, config?: RuleConfig, dispositions?: Record<findingId, FindingDisposition> }`

- `config`: `freshnessThresholdDays` 1..365, `severityWeights` numbers 0..100, `enabled` map of `R<n>` to boolean. Anything else is rejected.
- `dispositions`: at most 300; `state` is `open|reviewed|dismissed`; `reason` at most 300 characters. Kept client-side and sent per call (no server persistence).

Response: `{ dataset: Dataset, assessment: Assessment, graph: EvidenceGraph, ledger: LedgerSummary, plan: RemediationItem[] }`.
`dataset.unavailable` lists unreadable sources; `assessment.status` is then `UNKNOWN`. `dataset.notConfigured` lists sources with no connector (Bitbucket, CI, security-scan); `dataset.jiraNative` is true in LIVE mode, where tests, security and approvals are inferred from Jira labels, issue types and links (`assessment.coverage.inferred` counts them; see `docs/setup/JIRA_CONVENTIONS.md`). `plan[].status` is `ticketed` when a TrustLens Jira issue already exists for the item.

## askDetective

Payload: `{ releaseId, question, provider? }`. `question` 1..500 characters (control characters stripped). `provider` is one of `deterministic | rovo | forge-llm | external` (default `deterministic`). Only `deterministic` is available; other ids fall back to it and say so in `providerNote`.

Response: the `DetectiveAnswer` fields at the top level, and the same object again under `answer` (the current `forgeService.ts` reads `.answer`).

## createRemediationIssue

Payload: `{ releaseId, findingId?, item?, confirmed }`. `findingId` may be omitted if the plan `item` is sent; only `item.findingId` is read, the item is rebuilt server-side and never trusted. `confirmed` must be the boolean `true`; `"true"`, `1`, `undefined` are all refused.

Response: `CreateResult` plus `{ dataSource, audit: AuditEntry[], confirmationRequired?: true, result: CreateResult }`.

- Not confirmed: `{ created:false, issueKey:"", confirmationRequired:true }` and **no Jira call at all**.
- First confirmed call creates the issue and returns `{ created:true, issueKey, audit:[...] }`.
- Repeat calls return `{ created:false, issueKey:<existing> }`, `audit: []`.
- Needs Jira permission CREATE_ISSUES in the release's project (checked via `mypermissions`), else `PERMISSION_REQUIRED`.

Idempotency: key `trustlens:<releaseId>:<findingId>`. The issue carries labels `trustlens` and `tl-<hash of key>` and the issue property `trustlens.remediation` (`key, releaseId, findingId, actor, at, priority`), which is also the persisted audit record. Before creating, the backend searches for the label and confirms the property. Concurrent identical calls on one instance are serialised. Residual risk: two simultaneous calls on different Forge instances could both create (no distributed lock is available without a storage package).

## getIntegrationStatus

Payload: none. Response: `{ "statuses": IntegrationStatus[] }`.

NOTE (deviation from the original brief): the brief listed a bare array. The existing `forgeService.ts` reads `.statuses`, so an object wrapper is returned. To switch to a bare array change one line in `src/backend/index.ts`.

States come from real probes: Jira (`project/search`) and Confluence (CQL search) are `CONNECTED` only if the request succeeded; 401/403 -> `PERMISSION REQUIRED`; other failures -> `UNAVAILABLE`. Bitbucket, Rovo and Teamwork Graph are `NOT CONFIGURED` in LIVE mode (see FORGE_INTEGRATION.md). The AI provider status is `CONNECTED` only if the `@forge/llm` `list()` probe succeeds (never in demo mode), otherwise `NOT CONFIGURED`; that probe path is mock-tested only. In DEMO mode everything is `DEMO` or `NOT CONFIGURED` and nothing is `verified`.

## Frontend note

`src/frontend/services/forgeService.ts` (owned by the frontend) already matches this contract except it types `getReleases` items as `Release`, which the superset satisfies.
