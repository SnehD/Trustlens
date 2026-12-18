# TrustLens submission pack

Created by Sneha Dalvi for Atlassian Codegeist 2026.

## Index

| File | Purpose |
|---|---|
| `JUDGE_QUICK_START.md` | 60-second guide for judges |
| `01_PROJECT_OVERVIEW.md` | What TrustLens is, status table, numbers |
| `02_DEVPOST_SUBMISSION.md` | Text to paste into Devpost (pitch, sections, judge and install instructions) |
| `03_PROBLEM_AND_SOLUTION.md` | Problem, principles, solution |
| `04_FEATURES.md` | Feature-by-feature status |
| `05_TECHNICAL_ARCHITECTURE.md` | Layers, mermaid diagram, scoring |
| `06_FORGE_INTEGRATION.md` | Manifest, scopes, endpoints, VERIFIED / NOT VERIFIED |
| `07_ROVO_AGENT.md` | Release Detective agent (defined, not verified); the Forge LLM provider is in `06` |
| `08_TEAMWORK_GRAPH.md` | Architecture and honest fallback (not claimed) |
| `09_SETUP_AND_INSTALLATION.md` | Demo run steps and Forge deploy steps |
| `10_TESTING_REPORT.md` | Test suites and what they cover |
| `11_SECURITY_AND_LIMITATIONS.md` | Threat model and limitations |
| `12_JUDGING_CRITERIA_MAPPING.md` | Evidence and weaknesses per criterion |
| `13_DEMO_VIDEO_SCRIPT.md` | Narration, verbatim, with timings |
| `14_DEMO_VIDEO_SCENE_PLAN.md` | Scene-by-scene screen actions |
| `15_PROJECT_PITCH.md` | 30-second and 2-minute pitch |
| `16_FAQ_AND_JUDGE_QA.md` | Hard questions, honest answers |
| `17_FINAL_SUBMISSION_CHECKLIST.md` | What is done, and what is left to fill in |
| `18_AI_USAGE_DISCLOSURE.md` | How AI was and was not used |

## What to upload or link on Devpost

| Devpost item | Source |
|---|---|
| Description sections, pitch, tagline, judge and install instructions | Copy from `02_DEVPOST_SUBMISSION.md` |
| Demo video | Upload `TrustLens_Demo.mp4` (delivered outside the repository, because binary video files are not committed; see the final submission folder) to a public video host and paste the link; captions: `subtitles.srt` (`media/subtitles/trustlens.srt`) |
| Image gallery | `media/screenshots/01-radar.png` ... `09-release-ready.png` |
| Public repository link | https://github.com/SnehD/Trustlens (make sure it is public) |
| Judge guide | Link `submission/JUDGE_QUICK_START.md` in the repo |
| Optional extra reading | `05`, `06`, `11`, `12`, `16` |

Check the current official rules for required fields and limits; this pack does not restate them.

## Placeholders for the lead to fill

The documents quote the demo video facts (`TrustLens_Demo.mp4`: 4:50 (290 s), 1920x1080, 30 fps, H.264 + AAC, 33.5 MB) and the last local test output (117 Vitest tests = unit 12 + UI 18 + integration 87, plus 4 Playwright; `tsc` and `eslint` clean; `forge:validate` OK) in `01`, `02`, `10`, `12`, `13`, `14`, `17` and `JUDGE_QUICK_START.md`. If the video is re-rendered or the tests change, update those values before publishing. The video was recorded in presentation mode (`?present=1`), which hides the on-screen DEMO MODE labels for the video only; Devpost text must still say the demo data is fictional.

## Status in one sentence

Demo mode is complete and tested. TrustLens is deployed with Forge, installed on Jira and Confluence, and verified live on a fictional sample project (2026.42 BLOCKED 75, 2026.41 READY 0, 2026.40 REVIEW REQUIRED 18). The Rovo agent and the Forge LLM provider are optional extras.

Atlassian, Jira, Bitbucket, Confluence, Rovo and Forge are trademarks of Atlassian; TrustLens is an independent project.


