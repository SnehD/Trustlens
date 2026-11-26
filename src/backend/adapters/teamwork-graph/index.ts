/**
 * Teamwork Graph adapter: interface + capability check ONLY. No Teamwork Graph call is made.
 *
 * What was verified (docs): the Teamwork Graph API is in Forge's Preview phase, is called as the
 * current user via `asUser().requestTeamworkGraph(...)` (GraphQL), needs `read:graph:*` scopes granted
 * by an org admin, and new apps must use curated / saved queries (raw cypherQuery is not allowed).
 * What is NOT verified: a query key and shape that returns release context for this app, and whether
 * a given tenant is enrolled. Without those, any call would be a guess, so live mode reports
 * UNAVAILABLE context. Demo mode uses the isolated DEMO context from the core demo data.
 * See docs/integration/TEAMWORK_GRAPH.md for exactly what must be enabled.
 */
import type { Capabilities, DataSource, TeamworkContext } from "../../../core";

export interface TeamworkGraphAdapter {
  capability(): NonNullable<Capabilities["teamworkGraph"]>;
  getContext(project: string): Promise<TeamworkContext>;
}

export const unavailableTeamworkGraph: TeamworkGraphAdapter = {
  capability: () => "not-enabled",
  getContext: async (project) => ({ dataSource: "UNAVAILABLE", project, ownerTeam: "", dependsOnProjects: [], decisions: [] }),
};

/** Context for a data source: demo data stays isolated from live. */
export async function teamworkFor(source: DataSource, project: string, demo?: TeamworkContext, adapter: TeamworkGraphAdapter = unavailableTeamworkGraph): Promise<TeamworkContext> {
  if (source === "DEMO" && demo) return demo;
  return adapter.getContext(project);
}
