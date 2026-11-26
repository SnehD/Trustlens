import { useMemo, useState } from "react";
import { SEVERITY_ORDER } from "../../core";
import type { ReleaseStatus } from "../../core";
import { useActions, useApp, useService } from "../store/store";
import { DataSourceChip, EmptyState, Icon, MiniBar, Pager, SeverityBadge, SortHeader, StatusBadge, Tip, bandColor, fmtClock, fmtDate, fmtDateTime, statusLabel, usePaged, useSort } from "../components/ui";

export function Onboarding() {
  const s = useApp();
  const act = useActions();
  const svc = useService();
  const [showLive, setShowLive] = useState(false);
  if (s.onboardingDismissed) return null;
  return (
    <section className="panel onboarding" data-testid="onboarding" aria-label="Welcome to TrustLens">
      <div className="grow">
        <h2>Welcome to TrustLens</h2>
        <p>
          A green pipeline is not proof a release is safe. TrustLens connects Jira issues, pull requests, tests, security findings,
          dependencies and approvals, then shows what is verified, what is only inferred and what is missing.
        </p>
        {svc.mode === "demo" ? (
          <p className="muted">You are looking at Demo Mode: three fictional releases from a fictional company. Nothing is read from Jira or Bitbucket.</p>
        ) : (
          <p className="muted">Data is read from your Atlassian site. Sources that cannot be read are shown as UNAVAILABLE, never as safe.</p>
        )}
        <div className="row gap wrap">
          <button className="btn primary" data-testid="onboarding-demo" onClick={act.dismissOnboarding}>{svc.mode === "demo" ? "Explore with Demo Mode" : "Get started"}</button>
          {svc.mode === "demo" && <button className="btn" aria-expanded={showLive} onClick={() => setShowLive((v) => !v)}>How do I use live data?</button>}
          <button className="btn ghost" data-testid="onboarding-dismiss" onClick={act.dismissOnboarding}>Dismiss</button>
        </div>
        {showLive && (
          <p className="note" data-testid="onboarding-live-help">
            Live data needs the app installed on an Atlassian site through Forge: run <span className="mono">forge deploy</span> and <span className="mono">forge install</span>,
            approve the Jira, Confluence and Bitbucket permissions, then open TrustLens from inside Jira. See Settings for the status of each integration.
          </p>
        )}
      </div>
    </section>
  );
}

const STATUS_ORDER: Record<ReleaseStatus, number> = { BLOCKED: 0, REVIEW_REQUIRED: 1, UNKNOWN: 2, READY: 3 };
type SortKey = "name" | "service" | "owner" | "date" | "status" | "risk" | "findings" | "coverage";

export function Radar() {
  const s = useApp();
  const act = useActions();
  const svc = useService();
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | ReleaseStatus>("ALL");
  const { sort, onSort } = useSort<SortKey>("risk", -1);

  const rows = useMemo(() => s.releases.map((r) => {
    const b = s.bundles[r.id];
    return b ? { r, b, a: b.assessment } : null;
  }).filter((x): x is NonNullable<typeof x> => !!x), [s.releases, s.bundles]);

  const kpi = useMemo(() => {
    const counts: Record<ReleaseStatus, number> = { READY: 0, REVIEW_REQUIRED: 0, BLOCKED: 0, UNKNOWN: 0 };
    rows.forEach((x) => { counts[x.a.status]++; });
    const avg = rows.length ? Math.round(rows.reduce((t, x) => t + x.a.riskScore, 0) / rows.length) : 0;
    const crit = rows.reduce((t, x) => t + x.a.activeFindings.filter((f) => f.severity === "critical" || f.severity === "high").length, 0);
    const cov = rows.length ? Math.round(rows.reduce((t, x) => t + x.a.coverage.percent, 0) / rows.length) : 0;
    return { counts, avg, crit, cov };
  }, [rows]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const f = rows.filter((x) => (statusFilter === "ALL" || x.a.status === statusFilter) && (!needle || `${x.r.name} ${x.r.service} ${x.r.owner} ${x.r.project}`.toLowerCase().includes(needle)));
    const val = (x: (typeof rows)[number]): string | number => ({
      name: x.r.name, service: x.r.service, owner: x.r.owner, date: x.r.plannedDate, status: STATUS_ORDER[x.a.status],
      risk: x.a.riskScore, findings: x.a.activeFindings.length, coverage: x.a.coverage.percent,
    }[sort.key]);
    return [...f].sort((m, n) => { const A = val(m), B = val(n); return (A < B ? -1 : A > B ? 1 : 0) * sort.dir; });
  }, [rows, q, statusFilter, sort]);
  const paged = usePaged(filtered);

  const priority = useMemo(() => rows.flatMap((x) => x.a.activeFindings.map((f) => ({ f, r: x.r })))
    .sort((m, n) => SEVERITY_ORDER[m.f.severity] - SEVERITY_ORDER[n.f.severity] || m.r.id.localeCompare(n.r.id) || m.f.id.localeCompare(n.f.id)).slice(0, 8), [rows]);
  const activity = useMemo(() => [...s.audit].reverse().slice(0, 8), [s.audit]);
  const assessedAt = rows[0]?.a.assessedAt;
  const src = rows[0]?.b.dataset.dataSource;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Release Radar</h1>
          <p className="muted">Every release, ranked by evidence-backed risk. {svc.mode === "demo" ? "Demo clock keeps scores deterministic." : ""}</p>
        </div>
        <div className="fresh" data-testid="freshness">
          {src && <DataSourceChip source={src} />}
          <span className="muted small">Evidence as of {fmtDateTime(assessedAt)}</span>
          <span className="muted small">Last assessed {fmtClock(s.lastRunAt)}</span>
        </div>
      </header>

      <Onboarding />

      <div className="kpis" data-testid="kpis">
        <div className="kpi">
          <span className="kpi-label">Releases</span>
          <span className="kpi-num num" data-testid="kpi-releases">{rows.length}</span>
          <div className="kpi-sub chips">
            {(["BLOCKED", "REVIEW_REQUIRED", "READY", "UNKNOWN"] as ReleaseStatus[]).filter((k) => kpi.counts[k] || k !== "UNKNOWN").map((k) => <span key={k} className={`chip st-${k}`}>{kpi.counts[k]} {statusLabel(k)}</span>)}
          </div>
        </div>
        <div className="kpi">
          <span className="kpi-label">Average risk</span>
          <span className="kpi-num num" data-testid="kpi-avg-risk">{kpi.avg}<small>/100</small></span>
          <MiniBar value={kpi.avg} tone="amber" label={`Average risk ${kpi.avg} of 100`} />
        </div>
        <div className="kpi">
          <span className="kpi-label">Open critical / high findings</span>
          <span className="kpi-num num" data-testid="kpi-crit-high">{kpi.crit}</span>
          <span className="kpi-sub muted small">Across all releases, excluding dismissed</span>
        </div>
        <div className="kpi">
          <span className="kpi-label">Evidence coverage</span>
          <span className="kpi-num num" data-testid="kpi-coverage">{kpi.cov}<small>%</small></span>
          <MiniBar value={kpi.cov} tone="teal" label={`Evidence coverage ${kpi.cov} percent`} />
        </div>
      </div>

      <section className="panel" aria-labelledby="rel-h">
        <div className="panel-head">
          <h2 id="rel-h">Releases</h2>
          <div className="row gap wrap">
            <label className="field inline"><span className="sr-only">Search releases</span>
              <span className="input-icon"><Icon name="search" size={14} /><input data-testid="release-search" type="search" placeholder="Search release, service, owner" value={q} onChange={(e) => setQ(e.target.value)} /></span>
            </label>
            <label className="field inline"><span className="sr-only">Filter by status</span>
              <select data-testid="release-status-filter" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}>
                <option value="ALL">All statuses</option><option value="BLOCKED">Blocked</option><option value="REVIEW_REQUIRED">Review required</option><option value="READY">Ready</option><option value="UNKNOWN">Unknown</option>
              </select>
            </label>
          </div>
        </div>
        {filtered.length === 0 ? <EmptyState testId="release-empty" title="No releases match" icon="search">Clear the search or status filter to see all releases.</EmptyState> : (
          <div className="table-wrap">
            <table className="table" data-testid="release-table">
              <thead><tr>
                <SortHeader label="Release" k="name" sort={sort} onSort={onSort} />
                <SortHeader label="Service" k="service" sort={sort} onSort={onSort} />
                <SortHeader label="Owner" k="owner" sort={sort} onSort={onSort} />
                <SortHeader label="Planned" k="date" sort={sort} onSort={onSort} />
                <SortHeader label="Status" k="status" sort={sort} onSort={onSort} />
                <SortHeader label="Risk" k="risk" sort={sort} onSort={onSort} />
                <SortHeader label="Active findings" k="findings" sort={sort} onSort={onSort} />
                <SortHeader label="Coverage" k="coverage" sort={sort} onSort={onSort} />
              </tr></thead>
              <tbody>
                {paged.rows.map(({ r, a }) => (
                  <tr key={r.id} className={`clickable ${r.id === s.selectedId ? "sel" : ""}`} data-testid={`release-row-${r.id}`} onClick={() => act.openRelease(r.id)}>
                    <td><button className="link strong" onClick={(e) => { e.stopPropagation(); act.openRelease(r.id); }}>{r.name}</button></td>
                    <td className="mono">{r.service}</td>
                    <td>{r.owner}</td>
                    <td>{fmtDate(r.plannedDate)}</td>
                    <td><StatusBadge status={a.status} /></td>
                    <td><span className="riskcell"><b className="num" style={{ color: bandColor(a.riskBand) }}>{a.riskScore}</b><MiniBar value={a.riskScore} tone={a.riskScore >= 60 ? "red" : a.riskScore >= 40 ? "amber" : a.riskScore >= 20 ? "cyan" : "teal"} label={`Risk ${a.riskScore}`} /><span className="muted small">{a.riskBand}</span></span></td>
                    <td className="num">{a.activeFindings.length}</td>
                    <td><span className="riskcell"><span className="num">{a.coverage.percent}%</span><MiniBar value={a.coverage.percent} tone="teal" label={`Coverage ${a.coverage.percent} percent`} /></span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager p={paged} />
      </section>

      <div className="cols2">
        <section className="panel" aria-labelledby="pri-h">
          <div className="panel-head"><h2 id="pri-h">Prioritised findings</h2><span className="muted small">Highest severity first</span></div>
          {priority.length === 0 ? <EmptyState title="No active findings" icon="check">Nothing is currently raising risk.</EmptyState> : (
            <ul className="plain list" data-testid="priority-findings">
              {priority.map(({ f, r }) => (
                <li key={`${r.id}:${f.id}`}>
                  <button className="list-btn" onClick={() => { act.openRelease(r.id); act.openFinding(f.id); }}>
                    <SeverityBadge severity={f.severity} />
                    <span className="grow left">{f.title}</span>
                    <span className="mono muted small">{r.version}</span>
                    <Tip text={`Verification status of this finding: ${f.verification}`} className={`mini-ev ev-${f.verification}`}>{f.verification}</Tip>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="panel" aria-labelledby="act-h">
          <div className="panel-head"><h2 id="act-h">Recent activity</h2><span className="muted small">From the audit trail</span></div>
          {activity.length === 0 ? <EmptyState title="No activity yet" icon="clock">Actions you take, such as reassessing or creating an issue, will appear here.</EmptyState> : (
            <ul className="plain list activity" data-testid="recent-activity">
              {activity.map((e, i) => (
                <li key={`${e.at}-${i}`}><div className="row between"><strong>{e.action}</strong><span className="muted small">{fmtClock(e.at)}</span></div><div className="muted small">{e.target}: {e.detail}</div></li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
