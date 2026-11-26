# 10 - Testing report

Honest scope: every test runs locally against the demo data or against **mocked** Atlassian responses. **No test touched a real Atlassian site.** Playwright runs the built demo app in Chromium.

## Final results

Last local runs on the developer machine: `tsc --noEmit` clean; `eslint` clean; `vitest run` 97 of 97 passed (unit 12, UI 18, integration 67 using mocks, not a real Atlassian site); Playwright end-to-end 4 of 4 passed (Chromium against the local demo build); `npm run forge:validate` passed (offline manifest schema check only, including the new `llm` module). `forge lint` could not run because it requires `forge login`. Nothing has been deployed or run against a real Jira, Bitbucket, Confluence or Forge LLMs service.

Counts (verified by the lead): unit 12, UI 18, integration 67 (58 earlier + 9 new for the Forge LLM provider) = **97 Vitest tests passed**, plus Playwright e2e 4.

## Commands

```bash
npm run test:unit          # tests/unit
npm run test:ui            # tests/ui (jsdom + Testing Library)
npm run test:integration   # tests/integration (mocked Atlassian)
npm test                   # all Vitest suites
npm run test:e2e           # Playwright (starts vite build + preview on :4173)
npm run typecheck && npm run lint
npm run forge:validate     # offline manifest validation
```

## Suites

### Unit - `tests/unit/engine.test.ts` (12)

- Assessment of the three demo releases: 2026.42 is BLOCKED and High despite a passing pipeline; 2026.41 READY, low risk; 2026.40 REVIEW REQUIRED, moderate.
- Scoring is monotonic, bounded, with diminishing returns; bands match the spec; there are 10 rules, each with required metadata.
- Every finding references existing evidence; UNKNOWN is never SAFE; a missing rollback blocks readiness even with zero other findings; stale evidence respects the configured threshold; dismissed findings leave the score but stay in the findings list.
- State transitions: fixing every finding takes 2026.42 to READY.

### UI - `tests/ui/app.test.tsx` (18)

Dashboard KPIs, release table, demo label and creator credit; filters/search and remembered onboarding; release selection, status, band, CI strip and score; evidence drawer (why, trigger data, Escape); dismissing a finding requires a reason and lowers the score; graph node selection, path highlight and list fallback; Detective answers with evidence, confidence label and provider honesty, fallback when Rovo is unavailable, and opening from the drawer; remediation creation after confirmation with no duplicate on retry, and cancel creates nothing; demo controls (score does not move until Reassess; Recalculate, Complete approval, Resolve selected, Reset; fixing blockers lowers the band); Settings (honest integration states, teamwork label, rule toggles and freshness threshold re-run the assessment); Confidence Ledger (counts, coverage, sources, drawer); forge mode never shows demo controls or the DEMO MODE label and labels the data source.

### Integration (mocks, not a real site) - `tests/integration/*.test.ts` (67)

- `adapters.test.ts`: pagination (project versions, issue search with `nextPageToken`, Confluence offsets); failure mapping (403 -> PERMISSION REQUIRED, 500 -> UNAVAILABLE, 429 retry with `Retry-After`, bounded retries, timeout, no retry on other errors, no upstream body leakage, network failure); live dataset (labelled LIVE, never invents URLs, unavailable sources -> UNKNOWN never READY, Jira search failure or truncation marks Jira unavailable, unreadable release fails rather than fabricating, rejects versions from another project); honest capabilities for Bitbucket, Rovo, Teamwork Graph, LLM.
- `resolvers.test.ts`: DEMO response shapes for `getReleases`, `getAssessment`, `askDetective`, `createRemediationIssue`, `getIntegrationStatus` (7 statuses, none verified in demo); UI payload compatibility; LIVE mode with mocked Atlassian (labelled LIVE, never READY while sources are unavailable, demo ids rejected, 403 mapped safely, internal errors hidden, statuses from probes).
- `remediation.test.ts`: confirmation required and no Jira call otherwise; create once then return existing (one Jira create for two calls); concurrent double-click serialised; duplicate already in Jira (label + property) detected; "ticketed" status in the plan; refusal without CREATE_ISSUES; upstream failure mapped safely; unknown findings and malformed ids rejected; demo creation idempotent and never calls Jira.
- `rovo.test.ts`: every tool has an exported handler and matching manifest action and function; concise JSON with evidence ids and data-source label; lookup by exact name; input validation; `create_remediation_issue` needs `confirmed:true` and is idempotent; secret redaction and error sanitising.

- `forge-llm.test.ts` (9, **mocked LLM client only; MOCK-TESTED / NOT VERIFIED LIVE**): the capability probe is available only when `list()` answers with an active model and ignores deprecated models; the evidence package is minimal (no secrets, emails or assignee names, bounded size); a grounded answer is accepted, evidence refs resolved and confidence capped below high; invented evidence ids are dropped and an answer with no valid citation is rejected; non-JSON is rejected and fenced JSON tolerated; prompt-injection text inside evidence is treated as data and the output is still validated; the Detective falls back to the deterministic investigator, saying so, when the model fails; demo mode never uses the LLM and live mode uses it only when the probe is ok. None of this touched the real Forge LLMs service.

### End-to-end - `tests/e2e/*.spec.ts` (Playwright, Chromium, 4)

- Risky release 2026.42 -> investigate -> create ticket -> fix evidence -> reassess -> 2026.41 is READY.
- Evidence graph: select a node, highlight the path, switch to list view.
- Settings and Ledger reachable and honest.
- A screenshot-capture spec that visits every main screen (used for marketing screenshots in `media/screenshots`).

## Other verification

| Check | Result |
|---|---|
| Manifest schema validation (offline, `@forge/manifest` `validate()`) | passes |
| `forge lint` | **NOT RUN** (needs `forge login`) |
| Real-site run, `forge deploy`, Custom UI in Jira, Rovo agent | **NOT RUN** |
| Forge LLM provider against the real Forge LLMs service (Preview) | **NOT RUN** (mock-tested only) |

## Gaps in testing

- No tests against a real Atlassian site; mock fidelity is only as good as our reading of the docs.
- No formal accessibility audit and no load testing.
- Detective intent matching is keyword-based; unusual phrasing falls to a low-confidence "unknown" answer.
- Validation of model output checks evidence ids, statuses and confidence, not the quality of the prose; the mocked tests cannot show how a real model behaves.
- Presentation mode (`?present=1`, hides DEMO MODE labels for the recorded video only) is a display switch; the normal app always labels demo data.

