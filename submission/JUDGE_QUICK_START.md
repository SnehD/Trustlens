# TrustLens - judge quick start (60 seconds)

*Your pipeline tells you it passed. TrustLens tells you whether it should ship.* Created by Sneha Dalvi.

## 1. Install and launch (needs Node.js 22.x or 24.x)

```bash
npm install
npm run dev          # open http://localhost:5173
```

No Atlassian account needed. Or watch the demo video: `TrustLens_Demo.mp4`: 4:50 (290 s), 1920x1080, 30 fps, H.264 video + AAC audio (48 kHz mono), 33.5 MB. Narration is a local neural voice (Piper, en_US-lessac-high); the background music is original and generated in code; English subtitles are burned in and also provided as `subtitles.srt`. The footage is a recording of the real local demo app on a fictional demo dataset, made in presentation mode (`?present=1`), which hides the "DEMO MODE" labels for the recorded video only. The normal app you launch below always labels demo data.

## 2. Try this (about 3 minutes)

1. Dismiss the onboarding. The **DEMO MODE** bar is on top: all data is fictional.
2. Open release **2026.42** (Release Radar row, or the Release page). The pipeline strip says CI passed, yet the score is **72/100 High** and the status is **BLOCKED** with 12 findings.
3. Click a finding, for example **R4:SF-9** (open security finding): the drawer shows why it fired, the exact trigger data, the source system and evidence ids.
4. **Evidence Graph**: select `AUTH-77`, press *Highlight path*; look at the dashed nodes (missing links); switch to the list view.
5. **Release Detective**: ask the suggested questions *Why is this release risky?*, *What is blocking deployment?*, *Which changes have no test evidence?*, *What must we fix first?* Check the confidence label and the "missing information" list. The Rovo and Forge LLM providers show as unavailable: they need a deployed Forge site, so the built-in investigator answers.
6. **Remediation**: press *Create* on `R3:PR-81`, confirm in the dialog (a demo `DEMO-REM` key appears), press again: no duplicate.
7. Back on the **Release** page use the demo bar: **Add test evidence**, **Complete approval**, open findings (R2:PR-83, R5:DEP-1, ...) and **Resolve selected finding**, then **Reassess**. The score changes because the data changed. Resolving all 12 findings reaches **READY**.
8. **Confidence Ledger**: counts per status (VERIFIED, INFERRED, MISSING, STALE, FAILED) and essential-evidence coverage. Compare releases **2026.41** (READY, 0) and **2026.40** (REVIEW REQUIRED, 23/100).

**Reset:** press **Reset demo** in the demo bar to restore all three releases.

## 3. What is live and what is demo

| Item | Status |
|---|---|
| Demo mode (local) | **DEMO** data (fictional company "Northstar Digital"), runs with `npm run dev` |
| Live Jira / Confluence | **Verified on a real Jira Cloud site (18 Dec 2026)** with a fictional sample project (`docs/setup/JIRA_SAMPLE_PROJECT.md`) |
| Atlassian deployment | Deployed with Forge; installed on Jira and Confluence (production environment). Installation link: given in the Devpost submission form (Developer Console distribution link) |
| Bitbucket, CI, security scanners | Not included; in live mode tests, security and approvals are inferred from Jira labels and links (INFERRED) |
| Rovo agent | Defined in the manifest; needs Rovo enabled on the site |
| Forge LLM provider (Atlassian-hosted model, Preview; live data only) | Optional; needs Preview eligibility and admin approval. Not used in the demo |
| Teamwork Graph | Labelled DEMO context only |
| AI in scoring | **None** (deterministic rules). A model, if enabled, only phrases answers and every cited evidence id is validated |

**Live results on the sample project:** 2026.42 BLOCKED (75/100, 13 findings); 2026.41 READY (0); 2026.40 REVIEW REQUIRED (18/100, 3 findings). After fixing the evidence in Jira, Reassess moved 2026.42 from 75 to 61.

## 4. What to look for

- The score is **recomputed from evidence**; nothing is hard-coded to move.
- **Unknown is never safe**: missing or unreadable evidence blocks READY.
- Every finding is **labelled** VERIFIED / INFERRED / MISSING and cites evidence.
- Writes need **confirmation** and are **idempotent**.
- The app is honest about what it has not verified (Settings page, integration states).

## 5. Tests (optional)

```bash
npm test             # 12 unit + 18 UI + 87 integration (mocks) = 117
npm run test:e2e     # 4 Playwright tests
```

Last local runs on the developer machine: `tsc --noEmit` clean; `eslint` clean; `vitest run` 117 of 117 passed (unit 12, UI 18, integration 87 using mocks, not a real Atlassian site); Playwright end-to-end 4 of 4 passed (Chromium against the local demo build); `npm run forge:validate` passed (offline manifest schema check only). `forge lint` reports no issues; the app was deployed and verified live on a real Jira Cloud site (18 Dec 2026).

More: `submission/16_FAQ_AND_JUDGE_QA.md`, `submission/11_SECURITY_AND_LIMITATIONS.md`.

Atlassian, Jira, Bitbucket, Confluence, Rovo and Forge are trademarks of Atlassian; TrustLens is an independent project.


