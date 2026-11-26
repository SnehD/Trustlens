import { useEffect, useState } from "react";
import { DEFAULT_CONFIG, RULES, teamworkLabel } from "../../core";
import type { IntegrationStatus, RuleConfig } from "../../core";
import { useActions, useApp, useSelected, useService } from "../store/store";
import { EmptyState, Icon, Loading, SeverityBadge, fmtClock } from "../components/ui";

const STATE_ICON: Record<IntegrationStatus["state"], string> = { CONNECTED: "check", DEMO: "bolt", "NOT CONFIGURED": "dash", "PERMISSION REQUIRED": "shield", UNAVAILABLE: "slash" };

function IntegrationSection({ st, extra }: { st: IntegrationStatus; extra?: React.ReactNode }) {
  return (
    <section className="panel setting" data-testid={`settings-section-${st.id}`} aria-labelledby={`h-${st.id}`}>
      <div className="row between wrap">
        <h2 id={`h-${st.id}`}>{st.name}</h2>
        <span className={`state-badge sb-${st.state.replace(/\s/g, "-")}`}><Icon name={STATE_ICON[st.state]} size={12} /> <span data-testid={`integration-state-${st.id}`}>{st.state}</span></span>
      </div>
      <p>{st.detail}</p>
      {extra}
      <div className="row gap wrap small muted"><span>{st.verified ? "Verified by a live capability check" : "Not verified live"}</span></div>
      <details className="setup"><summary>Setup</summary><p>{st.setup}</p></details>
    </section>
  );
}

export function Settings() {
  const s = useApp();
  const { bundle } = useSelected();
  const act = useActions();
  const svc = useService();
  const [draft, setDraft] = useState<RuleConfig>(s.config);
  useEffect(() => { setDraft(s.config); }, [s.config]);

  if (s.phase === "loading") return <Loading label="Loading settings" />;
  const byId = (id: IntegrationStatus["id"]) => s.integrations.find((i) => i.id === id);
  const demo = svc.mode === "demo";
  const dirty = JSON.stringify(draft) !== JSON.stringify(s.config);
  const tw = teamworkLabel(bundle?.dataset.teamwork);

  const sections = (["forge", "jira", "bitbucket", "confluence", "rovo"] as const).map((id) => byId(id)).filter((x): x is IntegrationStatus => !!x);
  const twStatus = byId("teamwork-graph");
  const ai = byId("ai-provider");

  return (
    <div className="page">
      <header className="page-head"><div><h1>Settings</h1><p className="muted">Integration status is honest: nothing shows as connected unless a live capability check proved it.</p></div></header>

      {s.integrations.length === 0 && <EmptyState title="Integration status is unavailable" icon="slash">The status service did not return any integrations.</EmptyState>}

      <div className="settings-grid">
        {sections.map((st) => <IntegrationSection key={st.id} st={st} />)}
        {twStatus && (
          <IntegrationSection st={twStatus} extra={
            <p><span className={`chip tw tw-${tw.replace(/\s/g, "-")}`} data-testid="teamwork-label">{tw}</span>{bundle?.dataset.teamwork && <span className="muted small"> Project {bundle.dataset.teamwork.project}, owner {bundle.dataset.teamwork.ownerTeam}</span>}</p>
          } />
        )}
        {ai && <IntegrationSection st={ai} />}

        <section className="panel setting" data-testid="settings-section-demo" aria-labelledby="h-demo">
          <div className="row between wrap">
            <h2 id="h-demo">Demo mode</h2>
            <label className="switch"><input type="checkbox" role="switch" checked={demo} disabled aria-label="Demo mode" data-testid="demo-mode-toggle" /> <span>{demo ? "On" : "Off"}</span></label>
          </div>
          <p>{demo ? "This build uses three fictional releases from a fictional company. Nothing is read from or written to Jira, Bitbucket or Confluence. Jira issues created here are demo tickets with DEMO-REM keys." : "Demo mode is off. Data is read from your Atlassian site."}</p>
          <p className="muted small">The mode is chosen when the app is built (VITE_TRUSTLENS_MODE) so a live install can never accidentally show demo data. Use Reset demo in the demo bar to start over.</p>
        </section>

        <section className="panel setting" data-testid="settings-section-permissions" aria-labelledby="h-perm">
          <h2 id="h-perm">Permissions</h2>
          <ul>
            <li>Jira: read issues and links to build the release scope. Write access is used only to create remediation issues, and only after you confirm.</li>
            <li>Confluence: read access to find rollback procedures and runbooks.</li>
            <li>Bitbucket: read access for pull requests and reviews, where configured for your workspace.</li>
          </ul>
          <p className="muted small">The exact scopes are declared in the Forge manifest and shown to the installing admin. TrustLens never deploys, merges or approves anything.</p>
        </section>

        <section className="panel setting" data-testid="settings-section-refresh" aria-labelledby="h-refresh">
          <h2 id="h-refresh">Data refresh</h2>
          <p>Last assessment ran at <b>{fmtClock(s.lastRunAt)}</b>. {demo ? "Demo evidence is fixed to a demo clock so scores are reproducible." : "Evidence is read when you open a release or press refresh."}</p>
          <button className="btn" data-testid="refresh-data" disabled={s.busy || s.phase !== "ready"} onClick={() => void act.reassess("recalculate")}>Refresh selected release</button>
        </section>

        <section className="panel setting" data-testid="settings-section-security" aria-labelledby="h-sec">
          <h2 id="h-sec">Security</h2>
          <ul>
            <li>No API keys or tokens are stored in the browser or the app bundle.</li>
            <li>Every write needs an explicit confirmation, and issue creation is idempotent so retries never duplicate.</li>
            <li>Detection and scoring are deterministic rules. AI is optional and only explains the computed evidence.</li>
            <li>Unknown or unreadable data is shown as UNKNOWN or UNAVAILABLE, never as safe.</li>
          </ul>
        </section>
      </div>

      <section className="panel" data-testid="rule-config" aria-labelledby="rules-h">
        <div className="panel-head">
          <h2 id="rules-h">Rule configuration</h2>
          <div className="row gap wrap">
            <button className="btn ghost" data-testid="rules-reset" disabled={s.busy} onClick={() => setDraft({ ...DEFAULT_CONFIG, enabled: {} })}>Restore defaults</button>
            <button className="btn primary" data-testid="rules-apply" disabled={!dirty || s.busy} onClick={() => void act.applyConfig(draft)}>Apply and re-run rules</button>
          </div>
        </div>
        <div className="field">
          <label htmlFor="fresh-num">Freshness threshold (days). Evidence older than this is marked STALE.</label>
          <div className="row gap">
            <input id="fresh-range" type="range" min={1} max={120} value={draft.freshnessThresholdDays} aria-label="Freshness threshold slider" data-testid="freshness-range" onChange={(e) => setDraft({ ...draft, freshnessThresholdDays: Number(e.target.value) })} />
            <input id="fresh-num" type="number" min={1} max={365} value={draft.freshnessThresholdDays} data-testid="freshness-input" onChange={(e) => setDraft({ ...draft, freshnessThresholdDays: Math.max(1, Math.min(365, Number(e.target.value) || 1)) })} />
          </div>
        </div>
        <div className="table-wrap">
          <table className="table dense" data-testid="rules-table">
            <thead><tr><th>Enabled</th><th>Rule</th><th>Severity</th><th>What it detects</th><th>Sources</th></tr></thead>
            <tbody>
              {RULES.map((r) => (
                <tr key={r.id}>
                  <td><input type="checkbox" aria-label={`Enable ${r.name}`} data-testid={`rule-toggle-${r.id}`} checked={draft.enabled[r.id] !== false} onChange={(e) => setDraft({ ...draft, enabled: { ...draft.enabled, [r.id]: e.target.checked } })} /></td>
                  <td><strong>{r.id}</strong> {r.name}</td>
                  <td><SeverityBadge severity={r.severity} /></td>
                  <td className="muted">{r.description}</td>
                  <td className="muted small">{r.sources.join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted small">Applying re-runs the real assessment for every release with these rules. Disabled rules produce no findings, which can lower risk but never raises evidence coverage.</p>
      </section>

      <footer className="about" data-testid="about">
        <Logo2 /> TrustLens v0.1.0. Created by Sneha Dalvi. Built for Atlassian Codegeist 2026.
      </footer>
    </div>
  );
}

function Logo2() { return <Icon name="shield" size={14} />; }
