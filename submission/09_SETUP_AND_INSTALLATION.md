# 09 - Setup and installation

## A. Run the demo locally (verified path)

Prerequisite: Node.js 22.x (22.23.4 or later) or 24.x.

```bash
npm install
npm run dev                                       # http://localhost:5173 (strict port)
```

Production-style preview:

```bash
npx vite build && npx vite preview --port 4173    # http://localhost:4173
```

No Atlassian account, login or network access to Atlassian is needed. All data is fictional ("Northstar Digital") and labelled DEMO MODE. Use **Reset demo** in the demo bar to restore the three releases.

Checks:

```bash
npm run typecheck && npm run lint && npm test     # unit + UI + integration (Vitest)
npm run test:e2e                                  # Playwright (needs the app built/served per playwright.config.ts)
npm run forge:validate                            # offline manifest validation
```

## B. Run inside Atlassian

```bash
npm install -g @forge/cli          # or: npx forge
forge login                        # Atlassian API token (create at id.atlassian.com, choose Forge)
forge register                     # ONCE; writes the real app.id into manifest.yml
npm run forge:validate
npm run forge:lint                 # needs login
npm run build:forge                # VITE_TRUSTLENS_MODE=forge vite build -> dist/frontend
forge deploy
forge install                      # choose Jira + your site; approve read:jira-work, write:jira-work, search:confluence
forge tunnel                       # optional
```

After scope or module changes: `forge deploy`, then `forge install --upgrade`.

Prerequisites on the site: a Jira Cloud site you can install apps on; Rovo enabled if you want the agent.

### Demo data inside Forge (optional)

`forge variables set TRUSTLENS_DEMO true`, then `forge deploy`. Everything is labelled DEMO. Remove the variable and redeploy for live data.

### Live data conventions

- Release scope: issues whose `fixVersion` equals the version name.
- Incidents: issues labelled `incident`.
- Verified runbooks: Confluence pages labelled `rollback-verified`; rollback/runbook pages need `rollback` or `runbook` plus the project or version name in the title.

### Expected live behaviour

Bitbucket, CI and security-scan have no connector, so live releases are judged from **Jira labels, issue types and links** (tests, security and approvals are INFERRED, never VERIFIED); see `docs/setup/JIRA_CONVENTIONS.md`. A project that does not follow them shows mostly MISSING findings. Unreadable Jira or Confluence gives **UNKNOWN**. To see BLOCKED, READY and REVIEW REQUIRED releases, import the sample project from `docs/setup/JIRA_SAMPLE_PROJECT.md` (expected results confirmed against a mocked Jira only).

### Permissions

| Need | Why |
|---|---|
| `read:jira-work` | projects, versions, issues, links, remote links, permissions, issue properties |
| `write:jira-work` | remediation issue, link and audit property (only after confirmation) |
| `search:confluence` | CQL search for rollback and runbook pages |
| User permission CREATE_ISSUES | checked before any create |
| Rovo entitlement | only for the agent |
| Forge LLMs (Preview eligibility; site-admin approval of the `llm` module, a major version upgrade) | only for the optional Forge LLM provider (MOCK-TESTED / NOT VERIFIED LIVE). To test after deploy: pick "Forge LLM" in Release Detective with live data; expected answer says "Written by Forge LLM". See `docs/setup/SETUP.md` |

No external egress, no Bitbucket or Teamwork Graph scopes, no storage scope.

## C. Status of section B

The steps in B were executed for this submission: the app is registered, `forge lint` reports no issues, and it is deployed and installed on Jira and Confluence (production).
