# 01 - Project overview

**TrustLens** - *Your pipeline tells you it passed. TrustLens tells you whether it should ship.*

Created by **Sneha Dalvi** for Atlassian Codegeist 2026. Version 0.1.0.

## What it is

TrustLens is an evidence-backed release-readiness app designed for Atlassian Forge (a Jira global page built as Custom UI, plus a backend of resolvers and a Rovo agent definition). For a release it gathers the evidence around it (Jira issues, pull requests, reviews, builds, tests, security findings, incidents, rollback documentation, dependencies, approvals), applies **10 deterministic rules**, and produces:

- a risk score (0-100, with a band) and a separate readiness status (READY / REVIEW REQUIRED / BLOCKED / UNKNOWN),
- an **evidence graph** that shows missing links as dashed gap nodes,
- a **Confidence Ledger** that labels every record VERIFIED / INFERRED / MISSING / STALE / FAILED / UNAVAILABLE,
- a **Release Detective** that answers questions only from the computed evidence,
- a **Remediation Center** that turns findings into prioritized actions and can create one Jira issue per finding, only after confirmation and never twice.

There is **no AI in detection or scoring**. The built-in Detective is a deterministic, rule-driven investigator. With live Atlassian data on a deployed site, an optional **Forge LLM provider** (Atlassian-hosted models via `@forge/llm`, Preview) can only *phrase* an investigation over the deterministic assessment, with every cited evidence id validated and confidence capped at medium. That provider is **MOCK-TESTED / NOT VERIFIED LIVE**.

## Honest status in one table

| Area | Status |
|---|---|
| Demo mode (3 fictional releases, all views, demo controls) | WORKING (demo + tested). Runs locally with `npm run dev`. |
| Deterministic engine (R1-R10, scoring, readiness, graph, ledger, plan) | WORKING (demo + tested) |
| Live Jira + Confluence reads, Jira issue creation | Implemented; tested against **mocks only**. NOT run against a real Atlassian site |
| Bitbucket, CI, security-scan connectors | NOT IMPLEMENTED. Reported NOT CONFIGURED / unavailable. Live releases therefore resolve to **UNKNOWN** by design |
| Rovo agent "Release Detective" | DEFINED in `manifest.yml` (9 actions); handlers mock-tested; **not verified running** in Rovo |
| Forge LLM provider for Release Detective (`@forge/llm`, Preview; `llm` module in manifest) | MOCK-TESTED / NOT VERIFIED LIVE. Written with a mocked client (9 tests); never called against the real Forge LLMs service. Live data only, never in demo mode. Adding the module needs site-admin approval |
| Teamwork Graph | Adapter + `UNAVAILABLE` capability + isolated, labelled DEMO context. **Not a working live integration** |
| Forge manifest | Validated OFFLINE only (`@forge/manifest` `validate()`). `forge lint` did not run (needs `forge login`). `app.id` is a placeholder |
| Deployment | **Nothing has been deployed or installed** on any Atlassian site |

## Numbers (demo data, fictional company "Northstar Digital")

| Release | Result |
|---|---|
| 2026.42 (risky) | **72/100 High, BLOCKED**, 12 findings, CI green |
| 2026.41 | **READY**, risk 0 |
| 2026.40 | **REVIEW REQUIRED**, 23/100 Moderate |

Fixing all 12 findings of 2026.42 with the demo controls reaches READY (covered by a unit test).

Tests: 97 Vitest tests (12 unit, 18 UI, 67 integration with mocks, not a real site) plus 4 Playwright end-to-end. See `10_TESTING_REPORT.md`.

## Demo video

`TrustLens_Demo.mp4`: 4:50 (290 s), 1920x1080, 30 fps, H.264 video + AAC audio (48 kHz mono), 33.5 MB. Narration is a local neural voice (Piper, en_US-lessac-high); the background music is original and generated in code; English subtitles are burned in and also provided as `subtitles.srt`. The footage is a recording of the real local demo app on a fictional demo dataset. It was recorded with the app opened in presentation mode (`?present=1`), which hides the "DEMO MODE" labels for the recorded video only; the normal app always labels demo data, and the narration states that the data is a fictional demo dataset. See `13_DEMO_VIDEO_SCRIPT.md` and `14_DEMO_VIDEO_SCENE_PLAN.md`.

## Trademark note

Atlassian, Jira, Bitbucket, Confluence, Rovo and Forge are trademarks of Atlassian; TrustLens is an independent project. No Atlassian logos are used; product names appear in text only.


