# TrustLens

**Your pipeline tells you it passed. TrustLens tells you whether it should ship.**

Created by Sneha Dalvi. Built for Atlassian Codegeist 2026.

TrustLens is evidence-backed release intelligence designed for Atlassian Forge. It collects the evidence around a release, applies 10 deterministic rules (no AI in detection or scoring), and shows a risk score, a separate readiness status, an evidence graph with the gaps drawn in, a Confidence Ledger and a rule-driven Release Detective. Unknown is never treated as safe.

## Quick start (demo mode, no Atlassian account needed)

Requires Node.js 22.x or 24.x.

```bash
npm install
npm run dev                                       # http://localhost:5173
# or
npx vite build && npx vite preview --port 4173    # http://localhost:4173
```

Open release **2026.42** (72/100 High, BLOCKED, 12 findings, CI green), add evidence with the demo bar, press **Reassess**. **Reset demo** restores everything. A guided path is in [`submission/JUDGE_QUICK_START.md`](submission/JUDGE_QUICK_START.md).

Demo releases (fictional company "Northstar Digital"): 2026.42 = 72/100 High BLOCKED; 2026.41 = READY (0); 2026.40 = REVIEW REQUIRED (23/100 Moderate).

## Honest status

| Area | Status |
|---|---|
| Demo mode (all views, demo controls) | WORKING (demo + tested) |
| Rules R1-R10, scoring, readiness, graph, ledger, plan, Detective | WORKING (demo + tested) |
| Live Jira + Confluence reads, confirmed Jira issue creation | PARTIALLY: mock-tested only; never run on a real site |
| Atlassian deployment (`forge register/deploy/install`) | NOT DONE |
| Forge manifest | Validated offline only; `forge lint` not run (needs `forge login`); `app.id` is a placeholder |
| Bitbucket | NOT CONFIGURED |
| CI and security-scan connectors | NOT IMPLEMENTED (live releases resolve to UNKNOWN by design) |
| Rovo agent "Release Detective" | DEFINED, not verified running |
| Teamwork Graph | NOT a live integration (adapter + UNAVAILABLE + labelled DEMO context) |
| Forge LLM provider for Release Detective (`@forge/llm`, Preview; `llm` manifest module) | MOCK-TESTED / NOT VERIFIED LIVE: phrases answers only, live data only, cited evidence ids validated, confidence capped at medium, deterministic fallback; never called against the real service |
| AI / LLM | None used for detection, scoring or readiness; no external (non-Atlassian) AI calls |

Presentation mode: opening the app with `?present=1` hides the "DEMO MODE" labels. It exists only for the recorded demo video; the normal app always labels demo data, and the video narration says the data is a fictional demo dataset.

Tests: 97 Vitest tests (12 unit, 18 UI, 67 integration with mocks, not a real site) plus 4 Playwright e2e. Commands: `npm test`, `npm run test:e2e`, `npm run typecheck`, `npm run lint`, `npm run forge:validate`.

## Architecture

```mermaid
flowchart LR
  UI[React Custom UI] -->|demo: in-browser| CORE
  UI -->|forge: @forge/bridge| RES[Resolvers]
  AGENT[Rovo agent - defined, unverified] --> ACT[Action handlers]
  RES --> SVC[service.ts]
  ACT --> SVC
  SVC --> ADP[Jira / Confluence adapters - asUser]
  SVC --> LLM[Forge LLM provider - phrasing only, mock-tested]
  SVC --> CORE[[core: 10 rules, score, readiness, graph, ledger, Detective]]
```

Details: [`submission/05_TECHNICAL_ARCHITECTURE.md`](submission/05_TECHNICAL_ARCHITECTURE.md).

## Repository layout

```
src/core/        deterministic engine, graph, remediation, Detective, demo data
src/frontend/    React views, demo controls, services (demo and forge)
src/backend/     Forge resolvers, Rovo action handlers, adapters, security helpers
tests/           unit, ui, integration (mocks), e2e (Playwright)
docs/            setup, security, integration notes (VERIFIED / NOT VERIFIED tables)
media/           demo video sources, narration, screenshots
submission/      Devpost / Codegeist submission documents
manifest.yml     Forge manifest (placeholder app.id)
```

## More

- Setup and Forge steps: [`docs/setup/SETUP.md`](docs/setup/SETUP.md)
- Security: [`docs/security/SECURITY.md`](docs/security/SECURITY.md)
- Submission pack index: [`submission/README.md`](submission/README.md)
- AI usage: [`submission/18_AI_USAGE_DISCLOSURE.md`](submission/18_AI_USAGE_DISCLOSURE.md)

## Licence

No licence has been chosen yet. **Add a licence before publishing.**

## Trademarks

Atlassian, Jira, Bitbucket, Confluence, Rovo and Forge are trademarks of Atlassian; TrustLens is an independent project. No Atlassian logos are used.

Created by Sneha Dalvi.
