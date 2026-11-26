# 03 - Problem and solution

## The problem

A green CI pipeline answers one question: "did the checks we configured pass?" It says nothing about the checks nobody configured or linked. Before a release, teams still have to answer, by hand and across tools:

- Is every release issue linked to a pull request?
- Did every merged PR get its required approvals?
- Does every critical change have a *passing regression test* linked to it?
- Is there an unresolved security finding, or an unfinished security review?
- Is a dependency owned by another team verified?
- Did an earlier incident touch the same module, and was its corrective action confirmed?
- Is there a rollback procedure, and is it recent?
- Has every required approver signed off?

The evidence lives in Jira, Bitbucket, CI, scanners and Confluence. Gaps are invisible in a single status, so confidence is assumed rather than earned.

## The solution

TrustLens treats release readiness as an **evidence question** and answers it with deterministic rules.

| Principle | How TrustLens does it |
|---|---|
| Explainable | 10 rules (R1-R10). Every finding states why it was detected, the exact trigger data, the source system and the evidence ids. |
| Honest about certainty | Every record is VERIFIED, INFERRED, MISSING, STALE, FAILED or UNAVAILABLE, with a plain-language definition. |
| Unknown is not safe | If a data source cannot be read, the release is UNKNOWN, never READY. |
| Score and verdict are separate | Risk score (saturating formula) and readiness status are computed independently. Missing essential evidence can never be READY. |
| Visible gaps | The evidence graph draws dashed nodes for missing links (no PR, no regression test, no rollback document). |
| Actionable | The Remediation Center prioritizes (P0-P3), names an owner and source, and can create one Jira issue per finding after explicit confirmation, idempotently. |
| Human decides | TrustLens never deploys, merges, approves or closes tickets. |

## What this submission demonstrates

Demo mode shows the whole loop on fictional data: discover risk (2026.42, 72/100, BLOCKED despite green CI) -> investigate (drawer, graph, Detective) -> remediate (Jira issue creation with confirmation) -> change the evidence -> reassess -> readiness. The score drops because the underlying data changed, not because anyone edited a number.

What it does **not** yet demonstrate: a live run on a real Atlassian site, live Bitbucket/CI/scanner data, a working Rovo agent, or live Teamwork Graph data. See `11_SECURITY_AND_LIMITATIONS.md`.
