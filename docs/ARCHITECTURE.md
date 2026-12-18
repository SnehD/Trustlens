# TrustLens architecture and flowcharts

Created by Sneha Dalvi. Mermaid sources live in `docs/diagrams/*.mmd` (GitHub renders the blocks below); PNG exports are next to them for Devpost.

Legend: solid teal boxes are implemented and tested in this repository. Dashed amber boxes are optional paths (Rovo, Forge LLM, Teamwork Graph, Bitbucket) that need extra setup on the site. The Jira and Confluence paths were verified live on 18 Dec 2026.

## 1. System architecture

![System architecture](diagrams/01-architecture.png)

```mermaid
flowchart LR
  U["Engineer / release manager"] --> JP["Jira global page<br/>Custom UI (React)"]
  U --> RV["Rovo chat: Release Detective agent<br/>(defined, not verified live)"]
  JP --> RS["Resolvers + Rovo action handlers<br/>validation + audit"]
  RV --> RS
  RS --> SV["Service layer"]
  SV --> AD["Adapters: Jira, Confluence,<br/>Bitbucket (not configured),<br/>Teamwork Graph (unavailable),<br/>Forge LLM (mock-tested)"]
  AD --> EV["Evidence model"]
  DEMO["Local demo mode<br/>fictional dataset"] -.-> EV
  EV --> RL["10 deterministic rules"]
  RL --> SC["Risk score"]
  RL --> RD["Readiness"]
  RL --> GR["Evidence graph"]
  RL --> DT["Release Detective"]
  RL --> RM["Remediation plan"]
```

The core (`src/core`) is pure TypeScript with no I/O, so the same engine produces the same result in the Forge backend, the browser demo and the tests.

## 2. How a release is assessed

![Assessment flow](diagrams/02-assessment-flow.png)

Key properties: risk score and readiness are computed separately; an unreadable essential source gives UNKNOWN (never safe); a finding must cite evidence records; creating a Jira issue needs explicit human confirmation and is idempotent.

## 3. How Release Detective stays trustworthy

![Detective trust flow](diagrams/03-detective-trust-flow.png)

The built-in investigator answers only from the computed findings. The optional Forge LLM provider only rephrases an investigation over that evidence: every cited id is validated, statuses come from the real evidence, confidence is capped at medium, and any failure falls back to the deterministic investigator. The model never sets risk or readiness and never acts.

## Scoring formula

`risk = round(100 x (1 - exp(-sum(weights) / 150)))`, weights critical 30, high 20, medium 10, low 5. It is monotonic, bounded below 100 and has diminishing returns, so many small findings cannot inflate the score. Bands: 0-19 Low, 20-39 Moderate, 40-59 Elevated, 60-79 High, 80-100 Critical.
