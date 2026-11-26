# 14 - Demo video scene plan

Produced by `media/src/*` from a real-time Playwright recording of the actual local demo app (1920x1080, 30 fps), not mock-ups:

- `media/src/tts.py`: Piper local neural TTS (voice `en_US-lessac-high`) -> `media/voiceover/*.wav`, `timeline.json`.
- `media/src/capture.mjs`: drives the built app at `http://localhost:4173` following the timeline; adds a visible cursor and click ripples; first a 3 s branded title sting, then the hook/title/closing cards from `media/src/scenes/cards.html`.
- `media/src/music.py`: original generated music bed.
- `media/src/assemble.py`: ffmpeg mix (music ducked under narration, loudness-normalised), H.264 + AAC, burned-in subtitles plus separate `trustlens.srt`. Output: `TrustLens_Demo.mp4`: 4:50 (290 s), 1920x1080, 30 fps, H.264 video + AAC audio (48 kHz mono), 33.5 MB. Narration is a local neural voice (Piper, en_US-lessac-high); the background music is original and generated in code; English subtitles are burned in and also provided as `subtitles.srt`. The footage is a recording of the real local demo app on a fictional demo dataset. `capture.mjs` opens the app at `http://localhost:4173/?present=1` (presentation mode), which hides the "DEMO MODE" labels for the recorded video only; the normal app always labels demo data.

Timings below are on the narration clock (see `13_DEMO_VIDEO_SCRIPT.md`) and come from the earlier render; lines l05 and l25 were reworded and `timeline.json` should be consulted for the final values. Test ids are the `data-testid` values used by the capture script.

| Scene | Time | On screen and UI actions |
|---|---|---|
| **1. The green pipeline illusion** | 0.0 - 18.4 s | Full-screen hook card in three phases: *green* (pipeline passed), *reveal* ("Not necessarily."), *sources* (security review, tests, rollback questions). No app UI yet. |
| **2. Introducing TrustLens** | 19.8 - 34.7 s | Title card (about 4.3 s), then the app opens in demo data with presentation mode on (`?present=1`, so no DEMO MODE label on screen; the narration says the data is a fictional demo dataset); onboarding dismissed. Cursor moves over the KPI strip (average risk, coverage), the release table, rows 2026.41 and 2026.42. |
| **3. Release risk discovery** | 36.1 - 99.6 s | Open release 2026.42: CI-passed strip, risk score 72/100, BLOCKED badge. Hover status reasons and scroll the findings table. Open finding `R4:SF-9` (security) in the evidence drawer: why, trigger data, source; scroll it. Close; scroll findings (token refresh security finding, payment change with no regression test, merged PR with 1 of 2 approvals; then dependency, incident, rollback). Open `R8:INC-118` to show the verified/inferred/missing label. Return to top, hover status badge and reasons (status vs score). Hover the score breakdown. |
| **4. Evidence graph** | 101.0 - 139.8 s | Open Evidence Graph, fit to view. Hover nodes `PAY-101`, `PR-83`; toggle details. Select `AUTH-77` and press Highlight path. Show the missing-links panel (dashed gap nodes) and scroll. Select security finding node `SF-9` and show node detail. Toggle the list (fallback) view and back. |
| **5. Release Detective** | 141.2 - 187.1 s | Open Release Detective. Click the input and type "Why is this release risky?" (typed on camera); press Ask. Show the direct answer, the confidence label and basis, missing information (scroll), prioritized next steps. Scroll up to the provider options: Rovo and Forge LLM are shown as unavailable with the fallback note (they need a deployed Forge site; the built-in investigator answers). Hover the answer for the boundary line. |
| **6. Remediation and reassessment** | 188.5 - 240.8 s | Open Remediation: prioritized table (P0-P3, owner, source), hover `R4:SF-9`. Create a Jira issue for `R3:PR-81`: confirmation dialog -> confirm -> toast (demo key); click again and confirm to show no duplicate. Back to the release: **Add test evidence**; pending-change banner. Open `R2:PR-83` and `R5:DEP-1`, **Resolve** each; **Complete approval**. **Reassess**: score delta appears (72 -> lower). Resolve the remaining findings (`R4:SF-9`, `R4:SEC-142`, `R6:payment-service`, `R8:INC-118`, `R1:PAY-106`, `R10:DOC-RB-OLD`), complete the last approval, **Reassess**: status badge changes. Switch the release selector to 2026.41: READY. |
| **7. Confidence Ledger** | 242.2 - 266.7 s | Open Confidence Ledger (release 2026.42 selected). Hover the counts in turn: VERIFIED, INFERRED, MISSING, STALE, FAILED. Hover INFERRED (tooltip), then the coverage figure, then the ledger table. |
| **8. Closing** | 268.1 - 278.6 s + hold | Fade to the closing card: tagline "Your pipeline tells you it passed. TrustLens tells you whether it should ship." and the credit "Built for Atlassian Codegeist 2026, by Sneha Dalvi." The last frame is held so the video lands near 4:50. |

## Notes for accuracy

- The recording uses the demo's fictional data only; no live Atlassian screen is shown.
- Where the narration says the Rovo agent and Forge-LLM phrasing need a deployed Forge site, the screen shows those providers as unavailable. Neither is shown working; the Forge LLM provider is MOCK-TESTED / NOT VERIFIED LIVE and the Rovo agent is not verified running.
- Atlassian logos are not used anywhere in the video; product names appear only as spoken words and text.
- If the capture script logs an action error or drift, regenerate (`node media/src/capture.mjs`, then `python media/src/assemble.py`). `FAST=1 node media/src/capture.mjs` performs a dry run without recording.


