# 16 - FAQ and judge Q&A

Honest answers. Status vocabulary as in `04_FEATURES.md`.

**1. Is any of this live?**
Yes. TrustLens is deployed with Forge and installed on Jira and Confluence, and it was verified live on 18 Dec 2026 on a fictional sample project: 2026.42 BLOCKED (75), 2026.41 READY (0), 2026.40 REVIEW REQUIRED (18). The Rovo agent and the Forge LLM provider are optional and need to be enabled on the site.

**2. Is the Rovo agent working?**
Not verified. "Release Detective" and its nine actions are defined in `manifest.yml`; the manifest passes offline schema validation and the handlers are mock-tested. It has never run in Rovo, so we do not claim it works. Rovo chat is how users reach the agent, so Rovo is not an in-app provider. In the demo, the Detective runs on the built-in deterministic investigator; the Rovo agent needs a deployed Forge site.

**3. Do you use Teamwork Graph?**
No, not as a working integration. There is an adapter that reports UNAVAILABLE and a fictional DEMO context labelled DEMO. We could not verify a query or a tenant, so we make no calls and do not claim the bonus.

**4. Why not use an LLM for scoring?**
Release gating must be explainable, repeatable and testable. Rules give identical results for identical evidence, can be audited line by line, send nothing out of the function and cannot hallucinate. A model is used, optionally, only to *phrase* computed evidence, never to decide it (see questions 23 to 25).

**5. What stops false confidence?**
(a) Unreadable sources make the release UNKNOWN, never READY. (b) Readiness is separate from the score and requires 100% essential-evidence coverage plus zero active findings. (c) Every record is labelled VERIFIED/INFERRED/MISSING/STALE/FAILED/UNAVAILABLE. (d) Inferred findings (R7, R8) say they are inferred. (e) Nothing is fabricated in live mode. (f) The Detective reports a confidence label with its basis.

**6. What happens when Bitbucket is unavailable?**
Bitbucket is currently NOT CONFIGURED in live mode. TrustLens records `bitbucket` in `dataset.notConfigured`. PR ids are taken from Jira remote links only; review and merge state are unknown, not guessed. If Jira or Confluence themselves cannot be read, the release is UNKNOWN.

**7. So what does live mode show without Bitbucket, CI or a scanner?**
It reads Jira conventions: labels such as `tested`, `security`, `approved`, issue types such as Test and Approval, linked issues, and Confluence rollback pages (`docs/setup/JIRA_CONVENTIONS.md`). Those records are marked INFERRED, never VERIFIED, and the Detective says so. A project that does not follow the conventions mostly shows MISSING findings. This is mock-tested only; it has not been run on a real site.

**8. Is the 72/100 score arbitrary?**
It follows a published formula: `100 * (1 - exp(-sum(weights)/150))` with weights critical 30, high 20, medium 10, low 5. For 2026.42 the active weights sum to 190, giving 72. The constants are our choice and are configurable (weights); they are not calibrated against real incident data.

**9. Why a saturating formula?**
So many small findings cannot inflate the score beyond what the evidence supports, while the score still rises monotonically with more or heavier findings.

**10. Are the demo results hard-coded?**
The data are fixed fictional records, but the findings, score and status are recomputed by the real engine from them. Changing the data (add test evidence, approve, resolve, Reassess) changes the output; a unit test fixes all 12 findings of 2026.42 and reaches READY.

**11. What does TrustLens write to Jira?**
Only one issue per finding the user confirms (plus an issue link and an audit issue property), with `write:jira-work`, after a CREATE_ISSUES permission check. Unconfirmed calls make no request. Repeated calls return the existing issue. This is mock-tested, not run on a real site.

**12. Can two people create duplicate issues at once?**
Within one Forge instance concurrent calls are serialised. Across different instances there is no distributed lock, so a simultaneous double create is a documented residual risk.

**13. What data does it read, and does it leave Atlassian?**
Jira issue metadata and Confluence page titles/labels (no bodies). It declares no external egress and calls no external AI. Rovo, if enabled, is Atlassian's own runtime. The optional Forge LLM provider would send a minimal evidence package (no secrets, emails or assignee names) to an Atlassian-hosted model on Atlassian infrastructure; it is mock-tested only.

**14. How do the rules handle things they cannot know?**
R7 (change impact) and R8 (incident history) infer from file paths and mark themselves INFERRED with medium confidence, and the Detective says so. R1 in live mode can misreport a PR attached only through the development panel as unlinked (documented).

**15. Did you test against a real Jira?**
No. 87 integration tests use mocked Atlassian responses (and a mocked Forge LLM client). A real-site run (JQL, issue type "Task", "Relates" link, issue property API, consent) is on the to-do list.

**16. Did `forge lint` pass?**
Yes. `forge lint` reports "No issues found". The manifest is also validated with `@forge/manifest` (`npm run forge:validate`).

**17. Is `app.id` real?**
Yes. The app is registered with `forge register`, and the real app ID is in `manifest.yml` (`dd2bc907-9ed7-4559-853e-9ebac8449cba`).

**18. How was it built? Did AI write it?**
Created and directed by Sneha Dalvi, built with the assistance of Claude Code (an AI coding assistant). The product's own scoring uses no AI. See `18_AI_USAGE_DISCLOSURE.md`.

**19. Is the demo video real?**
It is a real-time recording of the actual local demo app, narrated with a local synthetic voice (Piper) and original generated music. It shows demo mode only. It was recorded with the app in presentation mode (`?present=1`), which hides the on-screen "DEMO MODE" labels for the video only; the normal app always labels demo data, and the narration says the data is a fictional demo dataset.

**20. What would you build next?**
Deploy and verify on a real site; verify Rovo and the Forge LLM provider; Bitbucket, CI and scanner connectors; a verified Teamwork Graph query; durable audit storage; per-team rule configuration; accessibility audit.

**21. Why should this win?**
We would rather you trust a smaller, honest tool than a bigger claim. The distinctive part is the model of confidence: score vs verdict vs evidence quality, with unknown never safe. The weaknesses are listed in `12_JUDGING_CRITERIA_MAPPING.md`.

**22. Licence?**
MIT. See the `LICENSE` file in the repository root.

**23. Does Release Detective use an LLM?**
By default no: the built-in investigator is deterministic rule-driven code. Optionally, with LIVE Atlassian data on a deployed site, it can use an Atlassian-hosted model through the Forge LLMs API (`@forge/llm`, documented by Atlassian as Preview) to phrase an investigation. The model only words what the deterministic assessment already computed; it never scores risk, sets readiness or takes actions. It is not used in demo mode and not used unless a capability probe succeeds. Data stays on the Atlassian platform; there is no external AI egress. Status: MOCK-TESTED / NOT VERIFIED LIVE.

**24. Why can the LLM not hallucinate evidence?**
It can still write wrong prose, so we limit what a wrong answer can do. The model gets only a minimal EVIDENCE_PACKAGE and is told to cite evidence ids; evidence text is treated as untrusted data. Output must be JSON. Every cited id is checked against the real evidence: unknown ids are dropped, a claim with no valid id is dropped, and an answer with no valid cited evidence is rejected. Finding statuses come from the real evidence, not from the model. Confidence is computed by code and capped at medium, never high, for model-written answers. Any failure, timeout or invalid output falls back to the deterministic investigator with a note. Remaining risk: a true finding can be worded misleadingly, since validation checks ids and statuses, not prose. These controls are covered by tests with a mocked client only.

**25. Is Forge LLM live?**
No, not verified live. The provider is written and tested with a mocked LLM client only (9 tests). It has not been called against the real Forge LLMs service, because that needs a deployed app (`forge login`, `forge deploy`, `forge install`), site-admin approval of the new `llm` module (a major version upgrade) and eligibility for the Preview API. The recorded demo video does not show it working: the narration says the Rovo agent and Forge-LLM phrasing need a deployed Forge site, so in the local demo the built-in investigator answers.
