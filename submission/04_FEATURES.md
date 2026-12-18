# 04 - Features and status

Status vocabulary (used in every document):

- **WORKING (demo + tested)**: runs in the local demo app and is covered by automated tests.
- **PARTIALLY**: implemented, but only exercised against mocks or with documented limits.
- **NOT CONFIGURED**: the app reports honestly that the integration is not connected.
- **NOT IMPLEMENTED**: no code path exists.
- **MOCK-TESTED / NOT VERIFIED LIVE**: implemented and tested with a mocked dependency only (used for the Forge LLM provider).
- Nothing is verified against a real Atlassian site.

| Feature | Status | Notes |
|---|---|---|
| Release Radar (KPIs, release table, filter and search, onboarding) | WORKING (demo + tested) | 3 fictional releases |
| Release detail (status badge, risk score, CI-passed strip, status reasons, findings table, score breakdown) | WORKING (demo + tested) | |
| Evidence drawer (why detected, trigger data, source, evidence ids, labels) | WORKING (demo + tested) | Closes with Escape |
| 10 deterministic rules R1-R10 | WORKING (demo + tested) | Unlinked work, Review gaps, Testing gaps, Security findings, Dependency risk, Rollback readiness, Change impact, Incident history, Approval gaps, Stale evidence |
| Saturating risk score and bands (Low/Moderate/Elevated/High/Critical) | WORKING (demo + tested) | `100*(1-exp(-sum/150))`; weights critical 30, high 20, medium 10, low 5 |
| Readiness status (READY / REVIEW REQUIRED / BLOCKED / UNKNOWN) | WORKING (demo + tested) | UNKNOWN is never treated as safe |
| Evidence coverage | WORKING (demo + tested) | Share of essential evidence that is VERIFIED |
| Evidence graph (select node, highlight path to release, dashed gap nodes, list fallback) | WORKING (demo + tested) | |
| Confidence Ledger (6 statuses, tooltips, coverage, sources) | WORKING (demo + tested) | |
| Release Detective, deterministic provider (11 suggested questions, evidence refs, confidence label + basis, missing info, next steps) | WORKING (demo + tested) | Keyword-intent based; answers only from computed assessment |
| Detective provider list (Rovo / Forge LLM / external) | WORKING (demo + tested) | In the demo, Rovo and Forge LLM show unavailable with a reason and the built-in investigator answers. Rovo chat is how users reach the Rovo agent, so Rovo is not a working in-app provider (the live backend reports it unavailable); the `external` provider id is always unavailable (no external AI egress) |
| Forge LLM provider for Release Detective (`@forge/llm`, Atlassian-hosted model, Preview) | MOCK-TESTED / NOT VERIFIED LIVE | Phrases an investigation over the deterministic assessment only. Minimal evidence package, untrusted-text handling, JSON output, cited evidence ids validated, confidence capped at medium, deterministic fallback on any failure. Live data only (never demo); used only if a `list()` probe succeeds. 9 tests with a mocked client; not run against the real service |
| `llm` manifest module (`trustlens-llm`, `model: claude`) | OPTIONAL | Passes manifest validation; adding it is a major version upgrade needing site-admin approval |
| Remediation Center (P0-P3 plan, owner, source) | WORKING (demo + tested) | |
| Jira issue creation: confirmation, idempotency, no duplicates | WORKING | Always asks first; label + issue-property dedup, audit property; the confirmation dialog was shown on the live site |
| Demo controls (Add test evidence, Complete approval, Resolve selected finding, Recalculate, Reassess, Reset demo) | WORKING (demo + tested) | Fixing all 12 findings of 2026.42 reaches READY |
| Dismiss a finding with reason | WORKING (demo + tested) | Leaves the score, stays in findings list |
| Settings: rule toggles, freshness threshold, honest integration status | WORKING (demo + tested) | Re-runs the real assessment |
| Accessibility aids (skip link, list fallback for graph, aria labels) | PARTIALLY | Present; no formal audit performed |
| Live Jira reads (versions, issues, remote links, permissions) | WORKING | Verified live on a real Jira Cloud site (18 Dec 2026) |
| Live Confluence reads (rollback/runbook search by CQL) | WORKING | Verified live: rollback pages found and judged (verified vs unverified) |
| Jira custom UI global page | WORKING | Deployed and rendering inside Jira (Apps, then TrustLens) |
| Rovo agent Release Detective + 9 actions | PARTIALLY | Defined in manifest; handlers mock-tested; not verified running |
| Bitbucket connector | NOT CONFIGURED | PR links from Jira remote links only; reviews/merge state unknown |
| CI connector | NOT IMPLEMENTED | Reported unavailable in live mode |
| Security-scan connector | NOT IMPLEMENTED | Reported unavailable in live mode |
| Teamwork Graph live data | NOT IMPLEMENTED | Adapter reports UNAVAILABLE; DEMO context is isolated and labelled |
| LLM in detection, scoring or readiness | NOT IMPLEMENTED (by design) | Rules decide; a model can only phrase answers (see Forge LLM provider above) |
| External AI (non-Atlassian) | NOT IMPLEMENTED (by design) | No external egress is declared |
| Presentation mode (`?present=1`) | WORKING (implemented; exercised in the recording, not covered by an automated test) | Hides the DEMO MODE labels for the recorded video only; normal app always labels demo data |
| Persistent storage (KVS) | NOT IMPLEMENTED | Audit is a Jira issue property; dispositions live in the browser session |
| Deploy / merge / approve / close tickets | NOT IMPLEMENTED (by design) | TrustLens never does these |

