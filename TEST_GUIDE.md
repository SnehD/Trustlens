# TrustLens test guide: run it on your own machine

Anyone can run and verify TrustLens locally in about 10 minutes. **No Atlassian account, API key or internet service is needed for the demo or the tests.** Created by Sneha Dalvi.

## What you will and will not be testing

| You can test locally | You cannot test locally (needs a deployed Forge app) |
|---|---|
| The full product UI in **demo mode** (fictional company "Northstar Digital", 3 releases) | Real Jira / Confluence / Bitbucket data |
| The rule engine, risk score, readiness, evidence graph, Confidence Ledger | The Rovo agent running inside Rovo chat |
| Release Detective (built-in deterministic investigator) | The Forge LLM provider against the real Forge LLMs service (it is tested with a mocked client only) |
| Remediation with confirmation and duplicate protection (demo ticket keys) | Teamwork Graph (reported UNAVAILABLE; demo context only) |
| All automated tests (117 unit/UI/integration + 4 browser end-to-end) | |

Demo data is fictional and is never mixed with live data. The normal app shows a **DEMO MODE** label on every screen.

## 1. Prerequisites

- **Node.js 22.12 or newer** (22 LTS recommended) and npm 10+. Check: `node -v`
- Git
- About 1.5 GB of free disk space (dependencies include the Forge CLI and Playwright)
- Windows, macOS or Linux

## 2. Get the code and install

```bash
git clone https://github.com/SnehD/Trustlens.git trustlens
cd trustlens
npm ci
```

## 3. Run the demo (2 minutes)

```bash
npm run dev
```

Open **http://localhost:5173**. (To serve the production build instead: `npm run build && npm run preview`, then open http://localhost:4173.)

### Five-minute walkthrough

1. **Release Radar** opens first. Dismiss the welcome panel. You will see three releases and their status.
2. Open **Release 2026.42**. Notice the green **"CI pipeline passed"** strip, yet the status is **BLOCKED** with a risk score of **72 (High)**. This is the core idea: a green pipeline is not release evidence.
3. Click the finding **"Unresolved high security finding"** (`R4:SF-9`). The evidence drawer shows why it was detected, the exact trigger data, the source system, the evidence records, a VERIFIED / INFERRED / MISSING / STALE / FAILED / UNAVAILABLE label, and the recommended action.
4. Open **Evidence Graph**. Click a node, press **Highlight path to release**, and look for the dashed "missing link" nodes (no PR linked, no regression test, no rollback document). Try **Show list view** (accessible fallback).
5. Open **Release Detective**. Click the suggested question **"Why is this release risky?"** (or type your own). Check the answer: direct answer, findings with evidence links, a confidence label with its basis (not a percentage), missing information and next steps. The provider list shows Rovo and Forge LLM as unavailable in the local demo, with the reason.
6. Open **Remediation**. Click **Create Jira issue** for any item and confirm. You get a demo key such as `DEMO-REM-1`. Click again and confirm: **no duplicate** is created.
7. Go back to the release. Use the demo controls: **Add test evidence**, **Complete approval**, then **Reassess**. The score drops (for example 72 to 63) because the underlying data changed. Keep resolving findings (open a finding, press **Resolve in demo**) and press **Reassess** until the release reaches **READY**.
8. Switch the release selector to **2026.41**: it is **READY** (score 0). **2026.40** is **REVIEW REQUIRED** (score 23).
9. Open **Confidence Ledger** (hover each status for its explanation) and **Settings** (every integration shows its honest state; change the freshness threshold or disable a rule and the assessment really re-runs).
10. **Reset demo** restores everything.

## 4. Run the automated checks

```bash
npm run typecheck     # TypeScript, expect: no output, exit code 0
npm run lint          # ESLint with zero warnings allowed
npm test              # all Vitest suites
```

Expected `npm test` result: **9 test files, 117 tests passed** (unit 12, UI 18, integration 87). You can run a suite alone: `npm run test:unit`, `npm run test:ui`, `npm run test:integration`.

Browser end-to-end tests (Playwright, Chromium):

```bash
npx playwright install chromium     # first time only (about 200 MB download)
npm run test:e2e
```

Expected: **4 passed**. The test builds the app, serves it on port 4173 and drives the full story: risky release, evidence drawer, Release Detective, remediation with idempotent retry, fix evidence, reassess, then the READY release. The screenshot test rewrites the images in `media/screenshots/`.

Validate the Forge manifest offline:

```bash
npm run forge:validate
```

Expected: `manifest.yml is valid (offline schema validation)`. This is a schema check only. `forge lint` needs a Forge login.

## 5. What each test suite proves

| Suite | Location | Proves |
|---|---|---|
| Unit | `tests/unit` | Scoring is monotonic and bounded; bands; all 10 rules carry metadata; every finding cites existing evidence; UNKNOWN is never SAFE; missing rollback blocks READY; stale evidence uses the threshold; fixing all findings takes 2026.42 to READY |
| UI | `tests/ui` | Dashboard, release selection, evidence drawer (Esc closes), dismiss with reason, graph selection and list fallback, Detective answers, idempotent remediation, demo controls change the score, settings and rule changes re-run the engine |
| Integration | `tests/integration` | Resolvers reject invalid input; adapters paginate and map 401/403/429/500/timeout to honest states; duplicate Jira issue prevention; confirmation required; unreadable Jira or Confluence yields UNKNOWN; live releases are judged from Jira labels, issue types and links (Jira-native evidence, always INFERRED, never VERIFIED); the sample CSV produces a BLOCKED, a READY and a REVIEW REQUIRED release; Rovo action wrappers; Forge LLM provider grounding, injection handling and fallback (all with mocks) |
| End-to-end | `tests/e2e` | The complete user story in a real browser |

## 6. Optional: try it on a real Atlassian site

Requires an Atlassian account with a Jira site and the Forge CLI. This part is **not verified yet** and cannot be done without your own login. Outline (full steps in `docs/setup/SETUP.md`):

```bash
npx forge login
npx forge register          # then put the printed app id into manifest.yml
npm run build:forge
npx forge deploy
npx forge install
```

After install, open TrustLens from the Jira apps menu. Bitbucket, CI and security-scan connectors are not implemented, so live releases are judged from **Jira labels, issue types and links** (tests, security and approvals are marked INFERRED, never VERIFIED): see [`docs/setup/JIRA_CONVENTIONS.md`](docs/setup/JIRA_CONVENTIONS.md). A project that does not follow those conventions will mostly show MISSING findings. Unreadable Jira or Confluence data gives **UNKNOWN**. To see a BLOCKED, a READY and a REVIEW REQUIRED release from real Jira data, import the sample project in [`docs/setup/JIRA_SAMPLE_PROJECT.md`](docs/setup/JIRA_SAMPLE_PROJECT.md) (fictional sample issues; the expected results were confirmed against a mocked Jira only). Set the Forge variable `TRUSTLENS_DEMO=true` to serve the labelled demo dataset inside Forge instead.

## 7. Troubleshooting

| Problem | Fix |
|---|---|
| `Unsupported engine` or Vitest/Vite errors | Upgrade Node to 22.12 or newer |
| Port 5173 or 4173 already in use | Stop the other process or change the port in `vite.config.ts` / `package.json` |
| `Executable doesn't exist` from Playwright | Run `npx playwright install chromium` |
| E2E test cannot start the server | Run `npm run build` first and make sure port 4173 is free |
| Slow first `npm ci` | The Forge CLI and Playwright are large; later runs are cached |
| Corporate proxy blocks downloads | Configure npm and Playwright proxy settings |

## 8. Where things are

- `src/core` the deterministic engine (pure TypeScript)
- `src/frontend` the React UI (demo mode and Forge mode)
- `src/backend` Forge resolvers, adapters, Rovo actions, Forge LLM provider
- `manifest.yml` the Forge app definition
- `docs/ARCHITECTURE.md` flowcharts; `docs/setup`, `docs/integration`, `docs/security` technical docs
- `submission/` the Devpost write-up, judge quick start and checklist

Atlassian, Jira, Bitbucket, Confluence, Rovo and Forge are trademarks of Atlassian. TrustLens is an independent project.
