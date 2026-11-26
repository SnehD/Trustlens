# 08 - Teamwork Graph

**Status: NOT a working live integration. We do not claim the Teamwork Graph bonus.** What exists is architecture plus an honest fallback. Source: `docs/integration/TEAMWORK_GRAPH.md`.

## What exists

| Item | Status |
|---|---|
| `TeamworkGraphAdapter { capability(), getContext(project) }` in `src/backend/adapters/teamwork-graph/index.ts` | Implemented. Reports `not-enabled` and returns `{ dataSource: "UNAVAILABLE" }` |
| Integration status | `NOT CONFIGURED`, `verified: false` in live mode |
| Manifest | Declares **no** `read:graph:*` scopes |
| Rule R5 (dependency risk) | Lists `teamwork-graph` as a possible source; in practice reads dependency records |
| Demo context | An isolated `teamwork` block on each demo release (goal, project, owner team, dependent projects, decisions), labelled **DEMO** everywhere (Settings chip "DEMO DATA", evidence record "DEMO DATA."). Used to show how the context would look |
| Evidence record | Teamwork context is stored as an `INFERRED`, low-confidence record |

## What the docs establish

- The Teamwork Graph API is in Forge's Preview phase; breaking changes are possible.
- Backend call: `api.asUser().requestTeamworkGraph(query, variables, ...)` (GraphQL), typed only on `asUser()` in `@forge/api` 8.5.1.
- Each object type needs a `read:graph:<type>:<product>` scope granted by an org admin; missing scopes do not raise errors, queries return incomplete or empty results.
- New apps cannot use raw `cypherQuery`; they use curated or saved queries.

## What is NOT verified

No query that returns release context (goal, owner team, dependent projects, decisions) was verified, and no tenant was available. Any call would be a guess, so none is made.

## How the intended integration would work (future work)

1. Confirm the tenant can use the Preview API and define a curated/saved query.
2. Add `read:graph:*` scopes (this changes install consent: a major version upgrade for existing installs).
3. Implement `getContext` with `requestTeamworkGraph`, map to `TeamworkContext` with `dataSource: "LIVE"`, report `ok` only after a successful probe.
4. Add tests and call it verified only after a real-site run.

## Wording to use in the submission

"TrustLens is architected to consume Teamwork Graph context and shows, honestly, that it is UNAVAILABLE. The context displayed in the demo is fictional and labelled DEMO."
