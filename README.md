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

## Live on Atlassian

TrustLens is deployed with Forge and installed on Jira and Confluence (open it from **Apps, then TrustLens**). It was verified live on a real Jira Cloud site on 18 Dec 2026, using a fictional sample project (`docs/setup/JIRA_SAMPLE_PROJECT.md`: 20 issues plus two Confluence rollback pages). `forge lint` reports no issues.

| Release | Live result |
|---|---|
| 2026.42 | BLOCKED, 75/100 (High), 13 findings |
| 2026.41 | READY, 0/100 (Low) |
| 2026.40 | REVIEW REQUIRED, 18/100 (Low), 3 findings |

After fixing the evidence in Jira (PAY-7 Done, the Highest-priority issues labelled `tested`), **Reassess** moved 2026.42 from 75 to 61. In live mode, tests, security and approvals are inferred from Jira labels, issue types and links (always labelled INFERRED), and anything unreadable makes the release UNKNOWN. The Rovo agent and the Forge LLM provider are optional extras that need to be enabled on the site.

- Installation link: provided to the judges in the Devpost submission form (the app is shared via the Atlassian Developer Console distribution link)
- Demo video: [add video link]
- Screenshots of the live app: [`media/screenshots/live-01-release-blocked.jpg`](media/screenshots/live-01-release-blocked.jpg), [graph](media/screenshots/live-02-evidence-graph.jpg), [ledger](media/screenshots/live-03-confidence-ledger.jpg), [after reassess](media/screenshots/live-04-after-reassess.jpg)

Tests: 117 Vitest tests (12 unit, 18 UI, 87 integration with mocks) plus 4 Playwright e2e, and a live run on a real Jira Cloud site. Commands: `npm test`, `npm run test:e2e`, `npm run typecheck`, `npm run lint`, `npm run forge:validate`.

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
manifest.yml     Forge manifest (registered app.id)
```

## More

- Setup and Forge steps: [`docs/setup/SETUP.md`](docs/setup/SETUP.md)
- Security: [`docs/security/SECURITY.md`](docs/security/SECURITY.md)
- Submission pack index: [`submission/README.md`](submission/README.md)
- AI usage: [`submission/18_AI_USAGE_DISCLOSURE.md`](submission/18_AI_USAGE_DISCLOSURE.md)

## Licence

Released under the MIT licence. See [`LICENSE`](LICENSE). Copyright (c) 2026 Sneha Dalvi.

## Trademarks

Atlassian, Jira, Bitbucket, Confluence, Rovo and Forge are trademarks of Atlassian; TrustLens is an independent project. No Atlassian logos are used.

Created by Sneha Dalvi.
