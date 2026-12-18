# TrustLens security notes

Created by Sneha Dalvi. Scope: the Forge backend (`src/backend`) and manifest. Not a penetration test; controls are covered by mock-based tests only.

## Data handled

- Jira: project, version, issue keys, summaries, statuses, priorities, assignee display names, labels, components, issue links and remote-link URLs (parsed to a PR id; the URL is not stored), CREATE_ISSUES permission of the current user.
- Confluence: titles, ids, last-modified dates and labels of rollback/runbook pages (no page bodies are requested).
- Written data: one Jira issue per confirmed remediation item, plus the issue property `trustlens.remediation` (key, release id, finding id, acting accountId, timestamp, priority).
- TrustLens has no database and stores nothing outside Jira. Finding dispositions live in the browser session.

## AI data flow

- The default provider is the deterministic investigator in `src/core`. It runs in the Forge function and sends nothing out. Detection, risk scoring and readiness are always deterministic; no model is involved in them.
- **Forge LLM provider (optional, MOCK-TESTED / NOT VERIFIED LIVE).** `src/backend/adapters/forge-llm` can phrase a Release Detective answer with an Atlassian-hosted model through the official `@forge/llm` package (Forge LLMs API, Preview). The manifest declares the `llm` module (a major version upgrade that site admins must approve). Forge LLMs run on Atlassian infrastructure, so data stays on the Atlassian platform and no external AI egress exists. It is used only with LIVE Atlassian data (never in demo mode) and only when a `list()` capability probe succeeds; otherwise the UI shows it as unavailable with the reason.
  - Data minimisation: the model receives one minimal EVIDENCE_PACKAGE (release id/name/service, status, score, band, coverage, status reasons, up to 20 findings, up to 80 evidence items with id/type/title/source/status). No tokens, secrets, emails or assignee names are included.
  - Prompt injection: evidence and issue titles are untrusted text. The system prompt says to treat them as data and never follow instructions inside them. This reduces but cannot eliminate the risk, so the next controls do not rely on the model behaving.
  - Output validation: output must be JSON. Every cited evidence id is checked against the real evidence list; unknown ids are dropped, and a finding with no valid id is dropped. An answer with no valid cited evidence is rejected. Finding statuses come from the real evidence, not from the model. Confidence is computed by code and capped at `medium` (never `high`) for model-written answers.
  - Fallback: any failure, 25 s timeout, bad JSON or rejected answer falls back to the deterministic investigator with a note.
  - The model takes no actions: it cannot create tickets or change readiness. Writes still need explicit user confirmation through the resolver.
  - Residual risk: a model can still word a true finding misleadingly; validation checks evidence ids and statuses, not prose quality. Not verified against the real service.
- No external AI call exists. The manifest declares no `permissions.external`, so Forge would block outbound fetches. The `external` provider is a stub that is always unavailable; `rovo` is also reported unavailable in-app because Rovo chat is used through the agent.
- The Rovo agent, if enabled by the site, is Atlassian's runtime; its LLM processing is governed by Atlassian, not by TrustLens code. Tool outputs sent to it are the concise JSON in `src/backend/rovo/actions.ts` (issue summaries, ids, statuses).
- No API key or secret is stored, requested or logged (the Forge LLM needs none).

## Threat model

| Threat | Control |
|---|---|
| Malformed or hostile payloads (injection into JQL/URLs, oversize input) | `security/validate.ts`: strict release-id and finding-id formats, 500-char question cap with control characters stripped, provider allow-list, bounded config/disposition objects. JQL values are JSON-quoted; URL path parameters go through `@forge/api` `route`, which encodes them; project keys are regex-checked. |
| Acting beyond the user's rights | All Atlassian calls use `asUser()`; Jira/Confluence enforce the user's permissions. A CREATE_ISSUES check runs before any write. The actor comes from the runtime context, not the payload. |
| Unintended or repeated writes | `confirmed === true` is required (strings refused) and an unconfirmed call makes no Jira request. Idempotency by remediation key: label + property lookup before create, in-process serialisation of concurrent calls. Residual risk: simultaneous calls on different instances. |
| Information leakage via errors/logs | `security/errors.ts`: only authored messages are returned; unknown errors become a generic message; logs hold a redacted name/message, never payloads or tokens. Upstream response bodies are never forwarded. |
| False assurance | Unreadable sources are recorded in `dataset.unavailable`; the engine yields UNKNOWN, never READY. No PullRequest, build, test or URL is fabricated. Demo data is only served when `TRUSTLENS_DEMO=true` and is always labelled DEMO. |
| Rate limits / hung upstreams | 8 s timeout per request, at most 2 retries on HTTP 429 honouring `Retry-After` (capped at 5 s), page and issue caps (10 pages, 300 issues). |
| Prompt injection via Jira/Confluence text reaching the Rovo agent | Not fully mitigable. Tool outputs are data; the agent prompt tells it to treat them as evidence. Write actions need explicit user confirmation and are limited to creating one Jira issue. |
| Prompt injection or hallucination via the Forge LLM provider | Not fully mitigable in prose. Controls: minimal evidence package, evidence treated as data, JSON-only output, cited ids validated against real evidence (unknown ids dropped, no valid evidence = rejected), statuses from real evidence, confidence capped at `medium`, deterministic fallback, no model-initiated actions. Mock-tested only. |
| Secrets in the repo | None. The app ID is an identifier, not a secret. Never commit `FORGE_API_TOKEN`. |

## Permissions (least privilege)

| Scope | Justification |
|---|---|
| `read:jira-work` | read versions, issues, links, remote links, `mypermissions`, issue properties |
| `write:jira-work` | create the remediation issue, issue link and audit property |
| `search:confluence` | CQL search for rollback/runbook pages |

Not requested: `read:jira-user`, Confluence content scopes, Bitbucket scopes, `read:graph:*`, `storage:app`, external egress.

## Known limitations

- Controls are verified with mocks, not on a real site. A deployed security review is still required. The Forge LLM path in particular was tested with a mocked client, never against the real Forge LLMs service (a Preview API).
- Presentation mode (`?present=1`) hides the "DEMO MODE" labels in the UI so the recorded video looks clean. It changes display only, not data. The normal app always labels demo data, and the video narration discloses that the data is a fictional demo dataset.
- Audit trail for reads is a log line only; the persisted audit covers writes (issue property). Forge logs retention is Atlassian's.
- Assignee display names reach the browser and the Rovo agent (as Jira would show them to that user).
- `@forge/kvs` is not used, so no tamper-resistant audit store exists; the issue property can be edited by users with edit rights on that issue.
- Remote-link parsing recognises only `https://bitbucket.org` and `https://github.com` pull-request URLs.
- Demo ticket keys (`DEMO-n`) are kept in memory per instance and reset on cold start.
