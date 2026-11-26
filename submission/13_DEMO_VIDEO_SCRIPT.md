# 13 - Demo video script (narration, verbatim)

Source: `media/src/narration.json`; timings from `media/voiceover/timeline.json` (narration clock, seconds, 22.05 kHz Piper local neural TTS, total narration 281.1 s). The video adds a ~3 s branded title pre-roll before narration starts and holds the closing card to land near the 4:50 target (the exact offset is stored in `media/video/capture.json` after recording). Video file: `TrustLens_Demo.mp4`: 4:50 (290 s), 1920x1080, 30 fps, H.264 video + AAC audio (48 kHz mono), 33.5 MB. Narration is a local neural voice (Piper, en_US-lessac-high); the background music is original and generated in code; English subtitles are burned in and also provided as `subtitles.srt`. The footage is a recording of the real local demo app on a fictional demo dataset, opened in **presentation mode** (`?present=1`), which hides the "DEMO MODE" labels for the recorded video only; the normal app always labels demo data. The narration still discloses that the data is a fictional demo dataset (l05), and Devpost and any other public text must say so too.

Timing note: all times below are narration-clock seconds taken from `media/voiceover/timeline.json` for the final recording; the video adds about 4.7 s of branded title sting before the narration starts and a short closing hold.

Where a line has a separate spoken form (`say`), the displayed subtitle text is shown and the spoken wording is noted.

## Scene 1 - The green pipeline illusion (0.0 - 18.4 s)

| ID | Start - End | Narration |
|---|---|---|
| l01 | 0.0 - 7.7 | Your CI pipeline is green. Your pull requests are merged. Jira says everything is done. So the release is safe, right? |
| l02 | 8.4 - 9.5 | Not necessarily. |
| l03 | 10.0 - 18.4 | A green pipeline can't tell you what it doesn't know. Was the security review completed? Are the changes tested? Is the rollback plan documented? |

## Scene 2 - Introducing TrustLens (19.8 - 34.7 s)

| ID | Start - End | Narration |
|---|---|---|
| l04 | 19.8 - 28.8 | This is TrustLens. It connects the evidence behind your release, so teams can see not just whether a pipeline passed, but whether the release is actually ready. |
| l05 | 29.5 - 34.7 | The data on screen is a fictional demo dataset from an invented company, not a live Jira site. |

## Scene 3 - Release risk discovery (36.1 - 99.6 s)

| ID | Start - End | Narration |
|---|---|---|
| l06 | 36.1 - 44.8 | Here is release 2026.42. The pipeline passed. But TrustLens scores it 72 out of 100, high risk, and blocked. *(spoken: "twenty twenty-six point forty-two ... seventy-two out of one hundred")* |
| l07 | 45.5 - 52.9 | That score is not a language model's opinion. Ten deterministic rules check the evidence, and every finding explains itself. |
| l08 | 53.6 - 60.2 | Open a finding. You see why it was detected, the exact data that triggered it, and the system it came from. |
| l09 | 60.9 - 70.9 | An unresolved security finding in the token refresh change. A critical payment change with no regression test. A pull request merged with one of two required approvals. |
| l10 | 71.6 - 78.2 | An unverified dependency. A related past incident in the same module. And no documented rollback. |
| l11 | 78.9 - 84.6 | Each finding is labelled verified, inferred, or missing, so nothing looks more certain than it is. |
| l12 | 85.3 - 93.2 | Readiness is judged separately from the score. A release with missing essential evidence can never be ready, and unknown is never treated as safe. |
| l13 | 93.9 - 99.6 | The score saturates, so piling up small issues cannot inflate it beyond what the evidence supports. |

## Scene 4 - Evidence graph (101.0 - 139.8 s)

| ID | Start - End | Narration |
|---|---|---|
| l14 | 101.0 - 105.3 | Instead of one status, TrustLens builds a release evidence graph. |
| l15 | 106.0 - 112.8 | Jira issues connect to pull requests, commits, builds, tests, security findings, and the release itself. |
| l16 | 113.5 - 118.1 | Highlight the path from any issue to the release, and see exactly how it connects. |
| l17 | 118.8 - 128.1 | Now look at the dashed nodes. These are missing links: an issue with no pull request, a critical change with no regression test, a release with no rollback document. |
| l18 | 128.8 - 132.3 | Select any node to read its details and its evidence status. |
| l19 | 133.0 - 139.8 | Where a link is missing, TrustLens shows the gap instead of hiding it. There is also a plain list view, for accessibility. |

## Scene 5 - Release Detective (141.2 - 187.1 s)

| ID | Start - End | Narration |
|---|---|---|
| l20 | 141.2 - 144.6 | Next, Release Detective. Ask it in plain language. |
| l21 | 145.3 - 147.0 | Why is this release risky? |
| l22 | 147.7 - 155.4 | It answers only from the computed evidence: a direct answer, a summary, the findings, and links to the evidence behind each one. |
| l23 | 156.1 - 163.1 | It reports confidence as a label with a stated basis, not a made-up percentage, and it lists what information is missing. |
| l24 | 163.8 - 166.7 | It ends with prioritized next steps and owners. |
| l25 | 167.4 - 180.0 | Release Detective is also built as a Rovo agent, and to phrase answers with Atlassian's hosted language models through Forge. Both need a deployed Forge site, so in this local demo the built-in investigator answers. |
| l26 | 180.7 - 187.1 | It can investigate and recommend, but it never deploys, closes tickets, or invents evidence. |

## Scene 6 - Remediation and reassessment (188.5 - 240.8 s)

| ID | Start - End | Narration |
|---|---|---|
| l27 | 188.5 - 195.0 | Now fix it. The Remediation Center turns every finding into a prioritized action, with an owner and a source. |
| l28 | 195.7 - 201.5 | Creating a Jira issue always asks for confirmation first, and retrying never creates a duplicate. |
| l29 | 202.2 - 205.7 | Back on the release, we add the missing regression test evidence. |
| l30 | 206.4 - 211.6 | Then record the review approval, verify the dependency, and complete the security approval. |
| l31 | 212.3 - 219.0 | Reassess, and the risk drops, because the underlying evidence changed, not because anyone edited a number. |
| l32 | 219.7 - 225.8 | Fix the problem, verify the evidence, and reassess. TrustLens makes the path to readiness visible. |
| l33 | 231.3 - 240.8 | And here is release 2026.41, which is ready: verified tests, completed approvals, a documented rollback, and fresh evidence. *(spoken: "twenty twenty-six point forty-one")* |

## Scene 7 - Confidence Ledger (242.2 - 266.7 s)

| ID | Start - End | Narration |
|---|---|---|
| l34 | 242.2 - 244.6 | The Confidence Ledger is the differentiator. |
| l35 | 245.3 - 251.4 | It separates verified evidence from inference, missing context, stale records, and failed checks. |
| l36 | 252.1 - 258.3 | Each status explains itself, and coverage shows how much of the essential evidence is actually verified. |
| l37 | 259.0 - 266.7 | TrustLens distinguishes verified evidence from inference and missing context, because confidence should be earned, not assumed. |

## Scene 8 - Closing (268.1 - 278.6 s, then a 2.5 s pause and the closing hold)

| ID | Start - End | Narration |
|---|---|---|
| l38 | 268.1 - 273.6 | TrustLens. Your pipeline tells you it passed. TrustLens tells you whether it should ship. |
| l39 | 274.3 - 278.6 | Built for Atlassian Codegeist 2026, by Sneha Dalvi. *(spoken: "twenty twenty-six")* |

## Truthfulness check of the script

- Line l25 says the Rovo agent and Forge-LLM phrasing are built but need a deployed Forge site, so the local demo uses the built-in investigator. That is accurate: the Rovo agent is defined but not verified running, and the Forge LLM provider is MOCK-TESTED / NOT VERIFIED LIVE. The video does not show either working.
- Line l05 discloses that the data is a fictional demo dataset. Presentation mode hides the on-screen DEMO MODE labels, so the narration (and the Devpost text) carries that disclosure.
- Line l07 says "Ten deterministic rules"; the engine has exactly R1-R10.
- The video shows demo mode only. It makes no claim that the app was run against a real Atlassian site.


