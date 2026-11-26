# 17 - Final submission checklist

Tick items as they are actually done. Items marked **NOT DONE** are not done as of writing.

## Done (verified locally)

- [x] Demo mode complete: 3 releases, 7 views, demo controls (2026.42 = 72/100 High BLOCKED, 12 findings; 2026.41 READY; 2026.40 REVIEW REQUIRED 23/100)
- [x] Unit 12, UI 18, integration 67 (mocks; 97 Vitest total), Playwright e2e 4 passing - confirm final output below
- [x] Forge manifest (including the new `llm` module) validated offline (`npm run forge:validate`)
- [x] Forge LLM provider written and tested with a mocked client (9 tests): MOCK-TESTED / NOT VERIFIED LIVE
- [x] Documentation set `submission/01` to `18`, `JUDGE_QUICK_START.md`, root `README.md`
- [x] Demo video produced from the real demo app: `TrustLens_Demo.mp4`: 4:50 (290 s), 1920x1080, 30 fps, H.264 video + AAC audio (48 kHz mono), 33.5 MB. Narration is a local neural voice (Piper, en_US-lessac-high); the background music is original and generated in code; English subtitles are burned in and also provided as `subtitles.srt`. The footage is a recording of the real local demo app on a fictional demo dataset, recorded in presentation mode (`?present=1`), which hides the on-screen "DEMO MODE" labels for the video only; the narration (line l05) states the data is a fictional demo dataset.
- [x] Honest status wording consistent across documents

Final test output to paste/confirm:

Last local runs on the developer machine: `tsc --noEmit` clean; `eslint` clean; `vitest run` 97 of 97 passed (unit 12, UI 18, integration 67 using mocks, not a real Atlassian site); Playwright end-to-end 4 of 4 passed (Chromium against the local demo build); `npm run forge:validate` passed (offline manifest schema check only). `forge lint` could not run because it requires `forge login`. Nothing has been deployed or run against a real Jira, Bitbucket, Confluence or Forge LLMs service. Re-run the suites after any further change and update these numbers.

## NOT DONE - needed for a real Atlassian submission

- [ ] **NOT DONE** `forge login` (Atlassian API token)
- [ ] **NOT DONE** `forge register` - replaces the placeholder `app.id` (`ari:cloud:ecosystem::app/REPLACE_WITH_REGISTERED_APP_ID`) in `manifest.yml`. Run once; never commit someone else's app id
- [ ] **NOT DONE** `npm run forge:lint` (needs login)
- [ ] **NOT DONE** `npm run build:forge`, then `forge deploy`
- [ ] **NOT DONE** `forge install` on a Jira site; approve `read:jira-work`, `write:jira-work`, `search:confluence`; the new `llm` module is a major version upgrade that site admins must approve
- [ ] **NOT DONE** verify the Forge LLM provider on a deployed site (needs Preview API eligibility): pick "Forge LLM" in Release Detective; expected answer says "Written by Forge LLM" and cites real evidence ids with confidence at most medium
- [ ] **NOT DONE** open TrustLens from Jira; confirm Custom UI renders; confirm `handler: backend/index.<export>` resolves and the backend bundles
- [ ] **NOT DONE** real-site run of the live path (JQL, issue type "Task", "Relates" link, issue property API, consent flow)
- [ ] **NOT DONE** enable Rovo and verify Release Detective (visible, answers, asks before creating an issue)
- [ ] **NOT DONE** decide whether to pursue a verified Teamwork Graph query (otherwise keep "not claimed")
- [ ] **NOT DONE** if the above are completed, update every file that says "not verified" (see grep list below)

## Repository

- [ ] **NOT DONE** choose and add a licence file (the README says "add a licence before publishing")
- [ ] **NOT DONE** make the repository public and record the link: ______________________
- [ ] Confirm no secrets, tokens or personal data in the repo (`app.id` is a placeholder; no `.env` committed)
- [ ] Confirm `.tools/` (local Node and Piper binaries, ~200 MB) and `node_modules/` are excluded from the published repo
- [ ] Confirm no Atlassian logos are in the repo or the video; trademark note present

## Video

- [ ] Upload `TrustLens_Demo.mp4` (delivered outside the repository, not committed) to a public video host and record the link: ______________________
- [ ] Confirm duration is within the current Devpost/Codegeist limit (check the rules page; target was 4:50)
- [ ] Attach `subtitles.srt` / `media/subtitles/trustlens.srt` where the host supports captions
- [ ] Watch the final video once end to end for audio sync and caption accuracy; confirm it matches the reworded narration lines l05 and l25 and re-check the duration and file size quoted in these docs if the video was re-rendered
- [ ] In the Devpost text and video description, say that the data in the demo is fictional demo data (the video was recorded in presentation mode, so the on-screen DEMO MODE labels are hidden)

## Devpost fields (copy from `02_DEVPOST_SUBMISSION.md`)

- [ ] Project name: TrustLens
- [ ] Tagline
- [ ] Short pitch (<= 300 characters; re-count in the Devpost form)
- [ ] Inspiration / What it does / How we built it / Challenges / Accomplishments / What we learned / What's next
- [ ] Atlassian-specific sections (Forge, integrations, Rovo agent, Teamwork Graph) - keep the honest status wording
- [ ] Built with tags
- [ ] Demo video link
- [ ] Public repository link
- [ ] Screenshots (from `media/screenshots`: 01-radar to 09-release-ready)
- [ ] Instructions for judges and installation instructions
- [ ] Re-read the current official rules and required fields on the hackathon page (this checklist does not restate official requirements)
- [ ] Add the trademark note and "Created by Sneha Dalvi"
- [ ] Final read: every claim marked live vs demo; no "live", "Rovo works", "Forge LLM works" or "Teamwork Graph" claims unless verified

## Files that contain "not verified / not deployed" wording to revisit after real verification

`README.md`, `submission/01`, `02`, `04`, `06`, `07`, `08`, `10`, `11`, `12`, `15`, `16`, `JUDGE_QUICK_START.md`, `docs/setup/SETUP.md`, `docs/integration/*.md`, `docs/security/SECURITY.md`.



