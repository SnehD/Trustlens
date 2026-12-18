# 02 - Devpost submission text (Codegeist 2026)

Claim markers used throughout: **[LIVE]** verified on a real Jira Cloud site; **[DEMO]** works in the local demo on fictional data and is tested; **[OPTIONAL]** available when the site enables it (Rovo, Forge LLM).

---

## Project name

TrustLens

## Tagline

Your pipeline tells you it passed. TrustLens tells you whether it should ship.

## Short pitch (<= 300 characters)

TrustLens turns release readiness into an evidence question. Ten deterministic rules (no AI scoring) find what a green pipeline can't see: untested critical changes, missing reviews, open security items, no rollback. A graph shows the gaps; nothing unknown is ever "safe". Demo mode is complete.

(Length: about 290 characters.)

## Built with

TypeScript, React, Vite, Atlassian Forge (Custom UI, resolvers, Rovo agent definition), Vitest, Testing Library, Playwright. Demo video: Playwright recording, Piper local TTS, generated music, ffmpeg.

## Longer description

A pipeline that is green only proves that the checks you configured passed. It cannot tell you that a critical payment change has no regression test, that a pull request merged with one of two required approvals, that a security finding is still open, or that no rollback document exists.

TrustLens answers "should this ship?" from evidence. For a release it assembles the records around it and runs 10 deterministic rules. It produces a saturating risk score, a separate readiness verdict, an evidence graph with dashed nodes for missing links, and a Confidence Ledger that marks every record VERIFIED, INFERRED, MISSING, STALE, FAILED or UNAVAILABLE. A rule-driven Release Detective answers plain-language questions using only the computed evidence and states its confidence with a basis. A Remediation Center prioritizes fixes and can create a Jira issue per finding, only after confirmation, and never a duplicate.

Two design decisions define it: **unknown is never safe** (an unreadable source makes the release UNKNOWN), and **no language model decides anything** (detection and scoring are auditable rules). For live Atlassian data, Release Detective can optionally use an Atlassian-hosted model through the Forge LLMs API (Preview) to *phrase* an investigation over the computed assessment: it receives a minimal evidence package, every evidence id it cites is validated against real evidence, confidence is capped at medium, and any failure falls back to the deterministic investigator. Data stays on the Atlassian platform. This provider is **[MOCK-TESTED]** only and not verified against the real Forge LLMs service.

**Status.** The complete experience runs in demo mode on three fictional releases from a fictional company [DEMO]. TrustLens is deployed with Forge and installed on Jira and Confluence, and was verified live on 18 Dec 2026 against a sample Jira project (fictional issues) with Confluence rollback pages [LIVE]: 2026.42 is BLOCKED (75/100, 13 findings), 2026.41 is READY (0) and 2026.40 is REVIEW REQUIRED (18/100). Fixing the evidence in Jira and pressing Reassess moved 2026.42 from 75 to 61. In live mode, tests, security and approvals are inferred from Jira labels, issue types and links (always labelled INFERRED, never VERIFIED), and anything unreadable makes the release UNKNOWN. The Rovo agent and the Forge LLM provider are optional extras that need to be enabled on the site [OPTIONAL].

---

## Inspiration

Most "release dashboards" repeat the pipeline's colour. The expensive release failures we recognise tend to happen *behind* a green build: an untested critical path, a skipped review, a security ticket nobody closed, a rollback plan nobody wrote. We wanted a tool whose first instinct is to show what is missing, and which refuses to call a release safe when it simply does not know.

## What it does

- Scores a release 0-100 and assigns a readiness status; the two are computed independently. **[DEMO]**
- Applies 10 explainable rules R1-R10 (unlinked work, review gaps, testing gaps, security findings, dependency risk, rollback readiness, change impact, incident history, approval gaps, stale evidence). **[DEMO]**
- Draws a release evidence graph (Jira issue -> PR -> commit -> build -> tests -> security -> release) with dashed gap nodes, path highlighting and an accessible list view. **[DEMO]**
- Labels all evidence in a Confidence Ledger with coverage of essential evidence. **[DEMO]**
- Answers questions in the Release Detective from computed evidence only, with a confidence label and a list of missing information. **[DEMO]**
- Plans remediation and creates one Jira issue per finding after confirmation (demo keys `DEMO-REM-*`). **[DEMO]**; the live create path **[MOCK-TESTED]**.
- Demo controls let a viewer add test evidence, complete approvals, resolve findings and reassess; fixing all 12 findings of release 2026.42 reaches READY. **[DEMO]**

Demo numbers: 2026.42 = 72/100 High, BLOCKED, 12 findings, CI green. 2026.41 = READY (0). 2026.40 = REVIEW REQUIRED, 23/100 Moderate.

## How we built it

A pure TypeScript core (`src/core`) holds the rules, scoring, readiness, graph, ledger, remediation plan and Detective. The same core is used by the React UI (demo mode, in-browser) and by the Forge backend (live mode). The mode is fixed at build time, so a live install cannot accidentally show demo data. The project was built with the assistance of Claude Code (an AI coding assistant) directed by the creator; see `18_AI_USAGE_DISCLOSURE.md`. The product's own scoring uses no AI.

Quality work: 12 unit, 18 UI, 87 integration (mock-based, including 9 for the Forge LLM provider with a mocked client, 15 for Jira-native evidence and 4 that check the sample project CSV against a mocked Jira) and 4 Playwright end-to-end tests. Last local runs on the developer machine: `tsc --noEmit` clean; `eslint` clean; `vitest run` 117 of 117 passed (unit 12, UI 18, integration 87 using mocks, not a real Atlassian site); Playwright end-to-end 4 of 4 passed (Chromium against the local demo build); `npm run forge:validate` passed (offline manifest schema check only). `forge lint` reports no issues. The app was deployed and run on a real Jira Cloud site with Confluence (18 Dec 2026).

## How it uses Atlassian Forge

- A `jira:globalPage` module with Custom UI and a resolver function (`getReleases`, `getAssessment`, `askDetective`, `createRemediationIssue`, `getIntegrationStatus`). **[LIVE]**
- All product calls use `asUser()` so the signed-in user's Jira/Confluence permissions apply. A CREATE_ISSUES check precedes any write. **[LIVE]**
- Least-privilege scopes: `read:jira-work`, `write:jira-work`, `search:confluence`. No external egress is declared.
- An `llm` module (`trustlens-llm`, `model: claude`) for the optional Forge LLM provider, using the official `@forge/llm` package (Preview API). Adding it is a major version upgrade that site admins must approve. **[OPTIONAL]**: needs Preview eligibility and site-admin approval.
- Registered app ID; `forge lint` reports no issues; deployed with `forge deploy` and installed on Jira and Confluence (production). **[LIVE]**

Details: `06_FORGE_INTEGRATION.md`.

## Atlassian integrations

| Product | In this submission |
|---|---|
| Jira | Live reads of versions, issues, remote links, permissions and confirmed issue creation: implemented, **[MOCK-TESTED]**. Demo uses fictional issues **[DEMO]** |
| Confluence | CQL search for rollback/runbook pages (titles, ids, dates, labels only): **[MOCK-TESTED]** |
| Bitbucket | **NOT CONFIGURED.** PR ids parsed from Jira remote links only; review state is unknown, never invented. Demo shows fictional PRs **[DEMO]** |
| Rovo | Agent defined, **not verified running** **[NOT LIVE]** |
| Forge LLMs (`@forge/llm`, Preview) | Optional phrasing provider for Release Detective, live data only: **[MOCK-TESTED]**, not verified against the real service |
| Teamwork Graph | Adapter and honest UNAVAILABLE state; DEMO-labelled isolated context only **[NOT LIVE]** |

## Rovo agent

"Release Detective" is declared in `manifest.yml` with nine actions: eight read-only (inspect release, analyze risk, get evidence, inspect issues, inspect pull requests, find missing evidence, investigate incidents, generate remediation plan) and one write (`create-remediation-issue`, which refuses unless `confirmed === true` and is idempotent). The action handlers are mock-tested. The agent has **not** been deployed or exercised in Rovo, so we do not claim it works there. Rovo chat is how users reach the agent, so Rovo is not an in-app provider. In the demo app, the Detective runs on the built-in deterministic investigator; the Rovo agent and Forge LLM phrasing need a deployed Forge site. Details: `07_ROVO_AGENT.md`.

## Teamwork Graph integration

Not a working live integration, and we do not claim the Teamwork Graph bonus. What exists: an adapter interface, a capability probe that honestly reports UNAVAILABLE, rule R5 (dependency risk) wired to list `teamwork-graph` as a possible source, and an isolated DEMO context (owner team, dependent projects, unresolved decisions) that is labelled DEMO everywhere. No query was made because no query shape or tenant could be verified. Details: `08_TEAMWORK_GRAPH.md`.

## Challenges

- Making "unknown" a first-class result, so missing connectors cannot produce a falsely green release.
- Choosing a score aggregation that resists inflation (saturating formula) while staying explainable.
- Forge constraints: function key length limits, `asUser()` calls, no verified Bitbucket path from a Jira-installed app, Teamwork Graph being a Preview API.
- Verifying live behaviour: we built a fictional sample Jira project and Confluence rollback pages, installed the app, and confirmed the results on a real Jira Cloud site (18 Dec 2026), with mocks covering the edge cases (permissions, pagination, errors).
- Producing a narrated demo video fully locally, from recordings of the real app.

## Accomplishments

- A complete, tested demo of the discover -> investigate -> remediate -> reassess loop, where scores change only because evidence changed.
- A design where every statement is traceable to an evidence id, and every uncertainty is labelled.
- 121 automated tests (12 unit + 18 UI + 87 integration + 4 Playwright; 117 of them Vitest) around the engine, UI, backend contracts and the end-to-end flow.
- Strict honesty: a status for every integration, and no fabricated PRs, builds, tests or URLs in live mode.

## What we learned

- A single readiness colour hides more than it shows; separating *score* from *verdict* from *evidence quality* makes discussions concrete.
- Deterministic rules are easier to trust, test and explain than a model-generated score.
- Verifying integrations is a project of its own: documenting what is NOT verified was as valuable as the code.

## What's next

1. Register, deploy and install on a real Atlassian site; run the live path end to end.
2. Verify the Rovo agent in Rovo, and the Forge LLM provider against the real Forge LLMs service (after admin approval of the `llm` module).
3. Real Bitbucket, CI and security-scan connectors (until then live releases rely on Jira-inferred evidence).
4. Evaluate a verified Teamwork Graph query and the `read:graph:*` scopes.
5. Durable audit storage (`@forge/kvs`) and a distributed lock for idempotent creation across instances.
6. Accessibility audit and per-team rule configuration.

---

## Instructions for judges

1. Open `submission/JUDGE_QUICK_START.md` (60 seconds).
2. Install and launch the demo locally (below), or watch the demo video: `TrustLens_Demo.mp4`: 4:50 (290 s), 1920x1080, 30 fps, H.264 video + AAC audio (48 kHz mono), 33.5 MB. Narration is a local neural voice (Piper, en_US-lessac-high); the background music is original and generated in code; English subtitles are burned in and also provided as `subtitles.srt`. The footage is a recording of the real local demo app on a **fictional demo dataset**, opened in presentation mode (`?present=1`), which hides the "DEMO MODE" labels for the recorded video only; the normal app always labels demo data, and the narration says the data is a fictional demo dataset.
3. Open release **2026.42**; use the demo controls to add evidence; press **Reassess**.
4. The local demo uses fictional data. The live version runs inside Jira on a fictional sample project (`docs/setup/JIRA_SAMPLE_PROJECT.md`).

## Installation instructions (demo, local)

Requires Node.js 22.x or 24.x.

```bash
npm install
npm run dev                     # http://localhost:5173 (Vite default)
# or a production-style preview:
npx vite build && npx vite preview --port 4173   # http://localhost:4173
```

To use it inside Jira: `forge login`, `forge register`, `forge deploy`, `forge install` (all done for this submission). See `09_SETUP_AND_INSTALLATION.md`.

---

Atlassian, Jira, Bitbucket, Confluence, Rovo and Forge are trademarks of Atlassian; TrustLens is an independent project. Created by Sneha Dalvi.


