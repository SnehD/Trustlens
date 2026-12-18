# 11 - Security and limitations

Scope: the Forge backend (`src/backend`) and manifest. This is **not** a penetration test; controls are covered by mock-based tests only. Source: `docs/security/SECURITY.md`.

## Data handled (live mode, if deployed)

- Jira: project, version, issue keys, summaries, statuses, priorities, assignee display names, labels, components, issue links, remote-link URLs (parsed to a PR id; the URL is not stored), the current user's CREATE_ISSUES permission.
- Confluence: titles, ids, last-modified dates and labels of rollback/runbook pages. No page bodies are requested.
- Written: one Jira issue per confirmed remediation item plus the issue property `trustlens.remediation` (key, release id, finding id, acting accountId, timestamp, priority).
- TrustLens has no database and stores nothing outside Jira. Finding dispositions live in the browser session.

## AI data flow

- Detection, scoring, readiness and the built-in Detective are deterministic code in `src/core`; they send nothing out.
- **Optional Forge LLM provider (MOCK-TESTED / NOT VERIFIED LIVE).** With live Atlassian data only (never in demo mode), and only if a `list()` probe of the Forge LLMs API (Preview, `@forge/llm`) succeeds, Release Detective can have an Atlassian-hosted model phrase an answer. The `llm` module is declared in the manifest (major version upgrade; site admins must approve). Forge LLMs run on Atlassian infrastructure, so data stays on the Atlassian platform.
  - Data minimisation: one minimal evidence package; no tokens, secrets, emails or assignee names.
  - Prompt injection: evidence text is passed as untrusted data and never as instructions; because that cannot be fully guaranteed, outputs are validated.
  - Validation: JSON only; every cited evidence id checked against real evidence (unknown ids dropped; no valid evidence = rejected); statuses from real evidence; confidence computed by code and capped at medium.
  - Fallback: any failure, timeout or invalid output falls back to the deterministic investigator with a note.
  - The model never scores risk, sets readiness or takes actions.
- No external (non-Atlassian) AI call exists; the manifest declares no `permissions.external`. The `external` provider is always unavailable.
- If the Rovo agent is enabled by a site, its model processing is Atlassian's runtime, governed by Atlassian, not by TrustLens code.
- No API key or secret is stored, requested or logged (the Forge LLM needs none).

## Threat model

| Threat | Control (mock-tested) |
|---|---|
| Malformed/hostile payloads | Strict release-id and finding-id formats, 500-character question cap with control characters stripped, provider allow-list, bounded config/disposition objects; JQL values JSON-quoted; URL path parameters via `route`; project keys regex-checked |
| Acting beyond the user's rights | `asUser()` for all calls; CREATE_ISSUES check before writes; actor from runtime context |
| Unintended or repeated writes | `confirmed === true` required (strings refused); no Jira request when unconfirmed; idempotency by key (label + property lookup) and in-process serialisation |
| Information leakage via errors/logs | Authored messages only; unknown errors become a generic message; logs hold redacted names/messages; upstream bodies never forwarded |
| False assurance | Unreadable sources recorded in `dataset.unavailable`, yielding UNKNOWN; nothing fabricated; demo data only when `TRUSTLENS_DEMO=true`, always labelled |
| Rate limits / hung upstreams | 8 s timeout, <= 2 retries on 429 with capped `Retry-After`, page and issue caps |
| Prompt injection via Jira/Confluence text reaching the Rovo agent | **Not fully mitigable.** Outputs are data; the prompt says to treat them as evidence; writes need confirmation and are limited to creating one Jira issue |
| Prompt injection or hallucination via the Forge LLM provider | **Not fully mitigable in prose.** Minimal package, evidence as data, JSON-only, cited ids validated, statuses from evidence, confidence capped at medium, deterministic fallback, no model-initiated actions. Mock-tested only |
| Secrets in the repo | None. The app ID in `manifest.yml` is an identifier, not a secret |

## Permissions (least privilege)

`read:jira-work`, `write:jira-work`, `search:confluence`. Not requested: `read:jira-user`, Confluence content scopes, Bitbucket scopes, `read:graph:*`, `storage:app`, external egress.

## Known limitations (consolidated)

1. **Nothing is deployed or verified on a real Atlassian site.** All live-path behaviour is mock-tested.
2. **No Bitbucket, CI or security-scan connector exists.** Live releases are judged from Jira labels, issue types and links, so tests, security and approvals are only INFERRED (a `tested` label proves nothing about the tests), and projects that do not follow the conventions show MISSING findings. Review state, merge state and CI results are not read at all (rules R2, R7 and R8 stay quiet). Mock-tested only.
3. Bitbucket is reported NOT CONFIGURED; PR links come only from Jira remote links (`bitbucket.org`, `github.com` pull-request URLs); a PR attached only via the development panel looks unlinked (R1).
4. The Rovo agent is defined but not verified running; Rovo detection is not possible, so it is always shown NOT CONFIGURED.
5. Teamwork Graph: not a working live integration; DEMO context only.
6. Rule R7 and R8 are *inferred* from file paths (module/critical-path matching); they are leads, not facts, and are labelled INFERRED with medium confidence.
7. Idempotent creation is not guaranteed across simultaneous calls on different Forge instances (no distributed lock).
8. The audit trail for writes is an issue property that users with edit rights on that issue could modify; no `@forge/kvs`. Read audit is a log line only.
9. Assignee display names reach the browser and the Rovo agent as Jira would show them to that user.
10. Demo ticket keys (`DEMO-n`) are kept in memory per instance (resets on cold start).
11. Live releases list is bounded: up to 8 unreleased versions across up to 10 projects; issue scope capped at 300.
12. The Detective answers from keyword-matched intents, not free-form reasoning.
13. No formal accessibility audit has been done.
14. A deployed security review is still required before real use.
15. The Forge LLM provider is mock-tested only. It depends on a Preview API (behaviour, availability and eligibility may change), needs admin approval of the `llm` module, and a model can still word a true finding misleadingly (validation checks evidence ids and statuses, not prose).
16. Presentation mode (`?present=1`) hides the DEMO MODE labels for the recorded video only; the normal app always labels demo data. Any public text using the demo must still say the data is fictional demo data.
