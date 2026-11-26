# Teamwork Graph

Created by Sneha Dalvi.

**Status: NOT USED in live mode (reports UNAVAILABLE / NOT CONFIGURED). DEMO mode shows an isolated, clearly labelled DEMO context.** TrustLens never claims live Teamwork Graph data.

## What the docs establish

(https://developer.atlassian.com/platform/forge/call-the-teamwork-graph-api/ and the requestTeamworkGraph reference)

- The Teamwork Graph API is in Forge's Preview release phase; breaking changes are possible.
- Backend call: `api.asUser().requestTeamworkGraph(query, variables, ...)` (GraphQL). It is typed only on `asUser()` in the installed `@forge/api` 8.5.1. There is no documented as-app call.
- Each object type read needs a `read:graph:<type>:<product>` scope (for example `read:graph:issue:jira`, `read:graph:page:confluence`); an org admin must grant them. Missing scopes do not raise errors, queries just return incomplete or empty results.
- New apps cannot use raw `cypherQuery`; they use curated queries or saved Cypher queries.
- Search results disagree about whether tenant allowlisting/EAP enrolment is required; check the current docs for your tenant.

## What is not verified

No query key or query shape that returns release context (goal, owner team, dependent projects, decisions) for this app was verified, and no tenant was available to test. Any call would be a guess, so none is made.

## Implementation

`src/backend/adapters/teamwork-graph/index.ts` defines `TeamworkGraphAdapter { capability(), getContext(project) }`. The shipped adapter reports `not-enabled` and returns `{ dataSource: "UNAVAILABLE" }`. `integrationStatuses()` renders that as `NOT CONFIGURED` with `verified:false`. The manifest declares no `read:graph:*` scopes.

## To enable it for real (future work)

1. Confirm your tenant can use the Preview API and obtain/define a curated or saved query that returns the needed fields.
2. Add the needed `read:graph:*` scopes to `manifest.yml` (this changes the install consent: a major version upgrade for existing installs) and have an org admin grant them.
3. Implement `getContext` with `asUser().requestTeamworkGraph(...)`, map the answer to `TeamworkContext` with `dataSource: "LIVE"`, and return `capability() === "ok"` only after a successful probe.
4. Add tests and move the claim to "verified" only after a real-site run.
