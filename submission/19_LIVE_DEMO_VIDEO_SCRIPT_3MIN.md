# 19 - Live demo video script (3:00, real Jira, not demo mode)

Status: Release numbers confirmed on the live site on 18 Dec 2026 (2026.42 BLOCKED 75, 2026.41 READY 0, 2026.40 REVIEW REQUIRED 18). The "before/after" scores in the reassessment scene are still [brackets]: fill them from the screen during rehearsal.

Setup: Jira site with the PAY sample project (see docs/setup/JIRA_SAMPLE_PROJECT.md), two Confluence rollback pages, TrustLens installed, Forge variable TRUSTLENS_DEMO not "true". Refresh the rollback pages and the two approval issues on the day (14-day freshness rule R10).

| Time | On screen (real site) | Narration |
|---|---|---|
| 0:00-0:15 | Jira board of PAY, most issues Done | "The pipeline is green and the tickets say Done. Is this release actually safe to ship?" |
| 0:15-0:35 | Jira, Apps, TrustLens: three releases listed | "TrustLens is a Forge app. It reads this Jira project and checks the evidence behind each release. The project is sample data I created in my own Jira. It is fictional." |
| 0:35-1:15 | Open 2026.42. Show status and score 75, then open one finding (PAY-7) | "2026.42 is BLOCKED, score 75. There is an open critical security bug, high-priority work with no test evidence, and no rollback page. Each finding names the Jira issue it came from and says whether it is verified, inferred or missing." |
| 1:15-1:40 | Open 2026.41 | "2026.41 is READY: security issue Done, both approvals Done, and a rollback page labelled verified. Some of this is inferred from Jira labels and links, and the screen says so." |
| 1:40-2:00 | Open 2026.40 | "2026.40 is REVIEW REQUIRED: the rollback page exists but is not marked verified, so a person has to decide." |
| 2:00-2:35 | In Jira set PAY-7 to Done and add the tested label to the High and Highest issues. Reload TrustLens, show new score | "Now I fix the evidence in Jira. Reload, and the score moves from [before] to [after]. Nobody edited a number. The Jira data changed." |
| 2:35-2:50 | Remediation: start creating an issue, show the confirmation, then cancel or confirm | "Remediation turns a finding into a Jira issue, but it always asks first and never creates a duplicate." |
| 2:50-3:00 | Closing card | "Your pipeline tells you it passed. TrustLens tells you whether it should ship." |

Do not say or show: Rovo agent or Forge LLM working (not verified live), pull-request evidence (the sample has no linked pull requests), or any number you did not see.
