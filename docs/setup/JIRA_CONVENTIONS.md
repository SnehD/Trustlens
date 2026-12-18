# Jira conventions: how TrustLens judges a real release

Created by Sneha Dalvi. Status of this feature: **implemented, tested, and verified on a real Jira Cloud site (18 Dec 2026, PAY sample project).**

## Why conventions exist

TrustLens has no Bitbucket, CI or security-scanner connector. Without them, a live release has no test results, no scan results and no review state to read. Instead of showing UNKNOWN forever, TrustLens reads the same facts from Jira, **if your team records them with a few labels, issue types and links**.

Everything TrustLens derives from these conventions is labelled **INFERRED**. It means "Jira says so", not "a CI system, scanner or reviewer proved it". The app never marks convention-derived evidence VERIFIED.

## The conventions

Applies to the issues whose **Fix version** is the release being assessed, plus one Confluence page type.

| You record in Jira / Confluence | TrustLens reads it as | Evidence status |
|---|---|---|
| Issue has **no linked pull request** (Jira remote link to a GitHub or Bitbucket PR URL) | Rule R1 "Unlinked work" | MISSING |
| Issue has label **`no-code-change`** | You declare there is nothing to link, so R1 does not fire | INFERRED |
| Issue is **High, Highest priority, or labelled `critical`**, and has label **`tested`** | Test evidence present | INFERRED |
| Same issue is **linked to an issue of type `Test` whose status is Done** | Test evidence present | INFERRED |
| Same issue has neither of the two above | Rule R3 "Testing gaps" (high if critical/Highest, otherwise medium) | MISSING |
| Issue labelled **`security`** (or type Security), status **not Done** | Open security finding. Rule R4 (severity from priority: Highest = critical, High = high, Medium = medium, Low = low) | FAILED |
| Issue labelled **`security`**, status **Done** | Resolved security finding | INFERRED |
| Issue of type **`Approval`**, or labelled **`release-approval`**, status **Done** or labelled **`approved`** | Release manager approval given | INFERRED |
| Issue labelled **`security-review`**, status **Done** or labelled **`approved`** | Security reviewer approval given | INFERRED |
| An approval issue exists but is not Done and not `approved` | Rule R9 "Approval gaps" | MISSING |
| **No approval issue at all** in the release | "Release manager approval is missing" (absence is never treated as approval) | MISSING |
| Pull request links | Still read from **Jira remote links** (not the development panel) | VERIFIED (a real Jira fact) |
| Confluence page whose **title contains the release name or the project name** and either mentions "rollback"/"runbook" or has label **`rollback`** | A rollback plan exists but is not marked rehearsed. Rule R6 raises a medium "unverified" finding | INFERRED |
| That page also has label **`rollback-verified`** | Rollback was rehearsed | VERIFIED (the label is a real fact read from Confluence) |
| No such page | Rule R6 "Rollback readiness" (high) | MISSING |
| Issues labelled `incident` created in the last 90 days | Incident records (R8 needs pull request file data, which does not exist in this mode, so it stays quiet) | n/a |

Issues of type `Test` and `Approval` are not expected to have a pull request, and are not asked for test evidence.

Evidence older than the freshness threshold (14 days by default) raises rule R10 (low). This applies to the rollback page and to approval issues, using their last-updated time. Editing the page or issue resets it, or change the threshold in Settings.

## How readiness is decided in this mode

1. If Jira or Confluence cannot be read, or the issue list is truncated at 300 issues, the release is **UNKNOWN**. This is unchanged, and UNKNOWN is never shown as safe.
2. An empty release is UNKNOWN.
3. Any active critical or high finding makes it **BLOCKED**. Any other finding makes it **REVIEW REQUIRED**.
4. **READY** needs zero active findings **and** every essential record present: either VERIFIED or INFERRED from Jira. The app shows both numbers ("2 verified, 5 inferred from Jira labels and links") so the difference is visible. The plain "verified coverage" percentage does not count inferred records.

Bitbucket, CI and security-scan are listed as **not configured** (`dataset.notConfigured`). They are no longer reported as unreadable (`dataset.unavailable`), because nothing was attempted and failed.

## Trade-offs you should know

- **A project that does not follow the conventions will usually come out BLOCKED, not UNKNOWN.** TrustLens found no test, approval or rollback evidence, and says so as MISSING findings. That is accurate for "no evidence recorded in Jira", but it is not a sign that the code is bad.
- Labels are written by people. A `tested` label proves nothing about the tests themselves. This is why those records are INFERRED and why the Release Detective states that tests, security and approvals are inferred.
- No pull request review state, merge state or CI result is read. Rules R2 (review gaps), R7 (change impact) and R8 (incident history) need Bitbucket data and produce nothing in this mode.
- Demo mode is unchanged and still uses its own labelled fictional dataset.

## Quick checklist for a team

Per release (Jira Fix version): tag unlinked-by-design work `no-code-change`; label tested High/Highest work `tested` (or link a Done Test issue); label security work `security` and close it when fixed; create one approval issue (type Approval, or label `release-approval`) and move it to Done or add `approved`; create a Confluence rollback page titled with the release name, label it `rollback`, and add `rollback-verified` after rehearsing it.

A ready-made sample project that demonstrates a BLOCKED, a READY and a REVIEW REQUIRED release is in [JIRA_SAMPLE_PROJECT.md](JIRA_SAMPLE_PROJECT.md).
