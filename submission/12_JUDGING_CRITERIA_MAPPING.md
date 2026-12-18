# 12 - Judging criteria mapping

Criteria: Technological implementation, Design, Potential impact, Innovation, Presentation. Evidence points to files in this repository; weaknesses are stated plainly.

## Technological implementation

**Evidence**
- Pure TypeScript core with 10 rules, saturating score and readiness logic (`src/core/engine.ts`), graph, ledger, plan, Detective.
- Forge-shaped backend: `jira:globalPage` + resolvers, nine Rovo actions, adapters using `asUser()`, bounded retries/timeouts, error sanitising, confirmation gate and idempotent creation (`src/backend`, `manifest.yml`).
- Optional Forge LLM provider (`@forge/llm`, `llm` module) that can only phrase answers: minimal evidence package, cited ids validated against real evidence, confidence capped at medium, deterministic fallback (`src/backend/adapters/forge-llm`). MOCK-TESTED / NOT VERIFIED LIVE.
- Least-privilege scopes (3), no egress.
- 121 automated tests (12 unit, 18 UI, 87 integration with mocks, 4 e2e; 117 of them Vitest). Offline manifest validation.
- Honest integration model: every integration has a state, and none shows as connected unless a probe proved it.

**Honest weaknesses**
- Rovo agent, Forge LLM provider and Teamwork Graph are optional and were not part of the live verification; Bitbucket, CI and scanner connectors are not included.
- No Bitbucket/CI/scan connectors: live mode infers tests, security and approvals from Jira labels, issue types and links (INFERRED only, mock-tested).
- Rovo agent not verified running; Forge LLM provider never called against the real service (Preview API, needs deploy and admin approval); Teamwork Graph not integrated.
- Integration tests use mocks; fidelity to real APIs is unproven.

## Design

**Evidence**
- Seven views with a consistent vocabulary (VERIFIED / INFERRED / MISSING / STALE / FAILED / UNAVAILABLE) and plain-language tooltips.
- Evidence graph with dashed gap nodes and an accessible list fallback; evidence drawer answering "why was this detected, from what data, from which system".
- Score and verdict shown separately; DEMO labelling everywhere; confirmation dialogs for writes.
- Demo controls let a judge change the evidence and watch the score change by recomputation.

**Honest weaknesses**
- No formal accessibility audit or usability study.
- Graph layout is custom and has only been tested on the three small demo releases.
- Never rendered inside Jira, so Jira-theme fit is unknown.

## Potential impact

**Evidence**
- Targets a common, costly blind spot: shipping behind a green pipeline with missing reviews, tests, security closure or rollback.
- Fits where release data already lives (Jira, Confluence, Bitbucket) and produces Jira remediation work items.
- Rule-based output is explainable to engineers, release managers and auditors.

**Honest weaknesses**
- No real user, customer or pilot evidence; impact is argued, not measured.
- Real value depends on connectors (Bitbucket, CI, scanners) that do not exist yet.
- Rules reflect our assumptions about release hygiene and need per-team configuration beyond the toggles and threshold provided.

## Innovation

**Evidence**
- "Unknown is never safe" as a first-class result, and separation of score, verdict and evidence quality.
- Confidence Ledger: an explicit status for every piece of evidence plus essential-evidence coverage.
- A Detective that cites evidence ids, labels confidence with a basis (not a made-up percentage) and lists missing information.
- Deliberately no LLM in scoring: auditable rules. The optional Forge LLM provider is limited to phrasing, and its output is validated against the real evidence (mock-tested only).

**Honest weaknesses**
- Individual ideas (rule-based risk checks, traceability graphs) exist in other tools; the novelty is the combination and the honesty model.
- The Detective is keyword-driven, not a conversational AI.

## Presentation

**Evidence**
- Narrated demo video recorded from the real local app: `TrustLens_Demo.mp4`: 4:50 (290 s), 1920x1080, 30 fps, H.264 video + AAC audio (48 kHz mono), 33.5 MB. Narration is a local neural voice (Piper, en_US-lessac-high); the background music is original and generated in code; English subtitles are burned in and also provided as `subtitles.srt`. The footage is a recording of the real local demo app on a fictional demo dataset, opened in presentation mode (`?present=1`, hides the DEMO MODE labels for the recorded video only; the normal app always labels demo data; the narration discloses the data is fictional). Script and scene plan in `13_*.md` and `14_*.md`; burned-in and separate SRT subtitles.
- Judge quick start understandable in 60 seconds; FAQ with hard questions; explicit live-vs-demo markers on every claim.
- Created by Sneha Dalvi credit in the app and the video.

**Honest weaknesses**
- Voice is local synthetic speech (Piper), not a human voice.
- The video shows demo mode only; it cannot show a real Atlassian install because none exists yet.
- We say "not verified" often; that is intentional but may read as less polished than a claim-heavy pitch.


