# 05 - Technical architecture

## Layers

| Layer | Path | Role |
|---|---|---|
| Core (pure TypeScript, no I/O) | `src/core` | Types, 10 rules and scoring (`engine.ts`), evidence graph (`graph.ts`), remediation plan, idempotent ticket logic and ledger (`remediation.ts`), deterministic Detective (`detective.ts`), integration status model (`integrations.ts`), demo state transitions (`actions.ts`), fictional demo data (`demoData.ts`) |
| Frontend (React + Vite) | `src/frontend` | Seven views (Radar, Release, Evidence Graph, Release Detective, Remediation, Confidence Ledger, Settings), demo controls, overlays, store, and two services: `demoService` (in-browser, uses the core directly) and `forgeService` (calls resolvers through `@forge/bridge`) |
| Backend (Forge functions) | `src/backend` | Resolver handler, nine Rovo action handlers, `service.ts`, Jira / Confluence / Bitbucket / Teamwork Graph / Rovo / Forge LLM adapters, validation, error sanitising, audit |
| Manifest | `manifest.yml` | `jira:globalPage`, 10 functions, 9 Rovo actions, 1 Rovo agent, 1 `llm` module, 3 scopes, `nodejs22.x` |

## Diagram

```mermaid
flowchart LR
  subgraph Browser["Custom UI (React) - dist/frontend"]
    UI[Views and demo controls]
    DS[demoService - in-browser]
    FS[forgeService - @forge/bridge invoke]
  end
  subgraph Forge["Forge backend (src/backend)"]
    RES[resolver handler]
    ROVO[9 Rovo action handlers]
    SVC[service.ts]
    JA[Jira adapter - asUser]
    CA[Confluence adapter - asUser]
    BA[Bitbucket adapter - NOT CONFIGURED]
    TG[Teamwork Graph adapter - UNAVAILABLE]
    LLM[Forge LLM provider - phrasing only, MOCK-TESTED / NOT VERIFIED LIVE]
  end
  CORE[[core: rules R1-R10, score, readiness, graph, ledger, plan, Detective - pure TS, no AI]]
  UI --> DS --> CORE
  UI --> FS --> RES --> SVC
  AGENT[Rovo agent Release Detective - defined, not verified] --> ROVO --> SVC
  SVC --> JA
  SVC --> CA
  SVC --> BA
  SVC --> TG
  SVC --> LLM
  LLM -. "@forge/llm chat() on Atlassian-hosted model" .-> ATLLM[(Forge LLMs - Atlassian infrastructure, Preview)]
  SVC --> CORE
  JA -. REST as user .-> JIRA[(Jira Cloud)]
  CA -. CQL search .-> CONF[(Confluence)]
```

Solid arrows are implemented code paths. Dotted arrows are optional paths (Rovo, Forge LLM, Teamwork Graph) that need to be enabled on the site. The Jira and Confluence paths were verified live on 18 Dec 2026.

## Data model and flow

1. A `Dataset` (release, issues, pull requests, builds, tests, security findings, incidents, docs, dependencies, approvals, optional teamwork context, `dataSource`, `unavailable[]`) is built either from demo data or by the live adapters.
2. `assess()` evaluates enabled rules -> findings; builds evidence records (each with a status); computes coverage of *essential* evidence; scores the active findings; derives readiness.
3. `buildGraph()`, `ledger()`, and `generateRemediationPlan()` derive the graph, the Confidence Ledger and the prioritized plan from the assessment.
4. The Detective classifies a question into an intent and answers from the assessment only.
5. Optional Forge LLM path (live data only, never demo): `providers()` in `service.ts` probes `@forge/llm` `list()`; if it answers, the provider is offered. For a question, a minimal EVIDENCE_PACKAGE (no secrets, emails or assignee names) goes to `chat()`; the JSON reply is validated (every cited evidence id must exist, statuses come from real evidence, confidence computed by code and capped at medium). Any failure, timeout or invalid output falls back to the deterministic Detective with a note. The model never scores risk, sets readiness or takes actions. MOCK-TESTED / NOT VERIFIED LIVE.

## Scoring and readiness

- Weights: critical 30, high 20, medium 10, low 5 (configurable 0-100).
- `risk = round(100 * (1 - exp(-sum(weights) / 150)))`: monotonic, bounded below 100, diminishing returns.
- Bands: Low <20, Moderate <40, Elevated <60, High <80, Critical >=80.
- Readiness order: any unavailable source -> UNKNOWN; no issues -> UNKNOWN; any active critical/high finding -> BLOCKED; any other finding -> REVIEW REQUIRED; coverage <100% -> REVIEW REQUIRED; else READY. In LIVE (Jira-native) mode, "coverage" counts essential records that are VERIFIED or INFERRED from Jira labels, issue types and links; READY then says how many were inferred.
- Worked example, 2026.42: weights sum to 190 -> 100*(1-e^(-190/150)) = 72 -> High; blockers exist -> BLOCKED.

## Mode selection

The frontend mode is fixed at build time (`VITE_TRUSTLENS_MODE`; default demo, `forge` for live), so a live install cannot show demo data by accident. The backend serves demo data only when the Forge variable `TRUSTLENS_DEMO=true`, always labelled DEMO. A live failure never silently falls back to demo.

## Resolver contract

`getReleases`, `getAssessment`, `askDetective`, `createRemediationIssue`, `getIntegrationStatus`. Failures return `{ ok:false, error:{code,message} }` with codes `INVALID_INPUT`, `NOT_FOUND`, `CONFIRMATION_REQUIRED`, `PERMISSION_REQUIRED`, `UNAVAILABLE`, `RATE_LIMITED`, `TIMEOUT`, `INTERNAL`. Source: `docs/integration/RESOLVER_CONTRACT.md`.

## Design choices

- **Deterministic core**: auditable, testable, no data leaves the function. A model, if used, only phrases the result and is validated against it.
- **Presentation mode**: `?present=1` hides the DEMO MODE labels (display only, for the recorded video); the normal app always labels demo data.
- **One core, two hosts**: the same logic runs in the browser demo and in the Forge function, so demo behaviour matches the code the backend would run.
- **Unknown as a value**: `dataset.unavailable` (an unreadable Jira or Confluence) forces UNKNOWN. Sources with no connector go to `dataset.notConfigured` and are replaced by Jira conventions (`src/core/jiraConventions.ts`, `docs/setup/JIRA_CONVENTIONS.md`), always INFERRED.
- **No storage dependency**: the write audit is a Jira issue property; the ticket map is derived from Jira (label + property).
