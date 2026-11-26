# 15 - Project pitch

## One line

Your pipeline tells you it passed. TrustLens tells you whether it should ship.

## 30 seconds

A green pipeline only proves the checks you configured passed. It can't see the critical change with no regression test, the pull request merged with one of two reviews, the open security finding, or the missing rollback plan. TrustLens gathers that evidence, runs ten deterministic rules and shows a risk score, a separate readiness verdict and a graph with the gaps drawn in. If it can't read a source, the answer is UNKNOWN, never "safe". No AI decides the score.

## 2 minutes

**The problem.** Release confidence is assumed from a pipeline colour. The evidence that matters lives across Jira, Bitbucket, CI, scanners and Confluence, and gaps are invisible in a single status.

**The idea.** Treat readiness as an evidence question and answer it with rules a human can read. TrustLens applies ten rules (unlinked work, review gaps, testing gaps, security findings, dependency risk, rollback readiness, change impact, incident history, approval gaps, stale evidence). Each finding says why it fired, which data triggered it and which system it came from.

**What you see.** In the demo, release 2026.42 has a green pipeline, yet TrustLens scores it 72/100 High and BLOCKED with 12 findings. The evidence graph shows dashed nodes where links are missing. The Confidence Ledger labels each record VERIFIED, INFERRED, MISSING, STALE or FAILED. The Release Detective answers "Why is this release risky?" from the computed evidence, with a confidence label and a list of what is missing. The Remediation Center prioritizes fixes and can create one Jira issue per finding, after confirmation, never twice. Add the missing evidence, press Reassess, and the score drops because the data changed. Fix everything and the release becomes READY.

**Principles.** Unknown is never safe. Score and verdict are separate. Every claim carries an evidence id. A human decides; TrustLens never deploys.

**Where it stands, honestly.** The full experience works in demo mode on fictional data, backed by 101 automated tests (97 Vitest plus 4 Playwright). The Forge backend for live Jira and Confluence reads is implemented and mock-tested, but has not been deployed to or run on a real Atlassian site. The Rovo agent is defined, not verified. An optional Forge LLM provider (Atlassian-hosted model, Preview API) that only phrases validated answers is written and mock-tested, not verified against the real service. Bitbucket, CI and scanner connectors and live Teamwork Graph data are not built, so live releases show UNKNOWN today by design.

**What's next.** Deploy and verify on a real site, verify the Rovo agent and the Forge LLM provider, build the connectors, evaluate Teamwork Graph, add durable audit storage.

Created by Sneha Dalvi.

## Taglines and phrases that are safe to reuse

- "Confidence should be earned, not assumed."
- "Unknown is never treated as safe."
- "The score drops because the evidence changed, not because anyone edited a number."

## Phrases to avoid (not true)

"Live on Atlassian", "uses Teamwork Graph", "AI-powered risk scoring", "Rovo agent verified", "Forge LLM verified" or "powered by Claude" as a live feature, "production ready". Any text that uses the demo footage must say the data is fictional demo data (the recorded video hides the on-screen DEMO MODE labels).
