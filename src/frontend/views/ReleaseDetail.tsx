import { useMemo, useState } from "react";
import { PRESENT } from "../present";
import { SEVERITY_ORDER } from "../../core";
import type { EvidenceStatus, Severity } from "../../core";
import { useActions, useSelected, useService } from "../store/store";
import { DataSourceChip, EmptyState, EvidenceBadge, Gauge, Icon, MiniBar, Pager, SeverityBadge, SortHeader, StatusBadge, bandColor, fmtClock, fmtDate, fmtDateTime, statusLabel, usePaged, useSort } from "../components/ui";

type SortKey = "severity" | "title" | "status" | "owner";

export function ReleaseDetail() {
  const { s, bundle, release } = useSelected();
  const act = useActions();
  const svc = useService();
  const [q, setQ] = useState("");
  const [sevF, setSevF] = useState<"ALL" | Severity>("ALL");
  const [evF, setEvF] = useState<"ALL" | EvidenceStatus>("ALL");
  const { sort, onSort } = useSort<SortKey>("severity");

  const a = bundle?.assessment;
  const dispositions = s.dispositions[s.selectedId] ?? {};
  const rows = useMemo(() => {
    if (!a) return [];
    const needle = q.trim().toLowerCase();
    const f = a.findings.filter((x) => (sevF === "ALL" || x.severity === sevF) && (evF === "ALL" || x.verification === evF) && (!needle || `${x.title} ${x.owner} ${x.ruleName} ${x.id}`.toLowerCase().includes(needle)));
    const val = (x: (typeof f)[number]): string | number => ({ severity: SEVERITY_ORDER[x.severity], title: x.title, status: x.verification, owner: x.owner }[sort.key]);
    return [...f].sort((m, n) => { const A = val(m), B = val(n); return ((A < B ? -1 : A > B ? 1 : 0) * sort.dir) || m.id.localeCompare(n.id); });
  }, [a, q, sevF, evF, sort]);
  const paged = usePaged(rows);
  const drivers = useMemo(() => (a ? [...a.scoreBreakdown].sort((x, y) => y.contribution - x.contribution).slice(0, 5).map((b) => ({ ...b, f: a.findings.find((f) => f.id === b.findingId) })) : []), [a]);

  if (!bundle || !a || !release) return <EmptyState title="No release selected" icon="release">Choose a release from the Release Radar.</EmptyState>;
  const d = bundle.dataset;
  const pending = s.pending[s.selectedId] ?? [];
  const delta = s.delta && s.delta.releaseId === s.selectedId ? s.delta : null;
  const ciPassed = d.builds.length > 0 && d.builds.every((b) => b.status === "passed");
  const hist = s.history[s.selectedId] ?? [];
  const demo = svc.mode === "demo";

  return (
    <div className="page">
      <header className="page-head release-head">
        <div>
          <div className="row gap wrap">
            <h1 data-testid="release-title">{release.name}</h1>
            {demo ? (PRESENT ? null : <span className="chip demo" data-testid="release-demo-badge">DEMO MODE</span>) : <DataSourceChip source={d.dataSource} />}
          </div>
          <p className="muted"><span className="mono">{release.service}</span> &middot; {release.project} &middot; Owner {release.owner} &middot; Planned {fmtDate(release.plannedDate)}</p>
          <p className="summary">{release.summary}</p>
        </div>
        <div className="fresh">
          <span className="muted small">Evidence as of {fmtDateTime(a.assessedAt)}{demo ? " (demo clock)" : ""}</span>
          <span className="muted small">Last assessed {fmtClock(bundle.ranAt)}</span>
          <button className="btn sm" data-testid="release-reassess" disabled={s.busy} onClick={() => void act.reassess("reassess")}><Icon name="radar" size={13} /> Reassess</button>
        </div>
      </header>

      {ciPassed && (
        <div className={`ci-strip ${a.status === "READY" ? "agree" : "mismatch"}`} data-testid="ci-passed-strip" role="note">
          <Icon name="check" size={16} />
          <strong>CI pipeline passed</strong>
          <span className="muted">{d.builds.map((b) => b.id).join(", ")}</span>
          <span className="grow" />
          <span>{a.status === "READY" ? "The pipeline result agrees with the evidence." : `But ${a.activeFindings.length} active finding${a.activeFindings.length === 1 ? "" : "s"} remain. A passing pipeline alone is not release evidence.`}</span>
        </div>
      )}

      {pending.length > 0 && (
        <div className="banner" data-testid="pending-banner" role="status">
          <Icon name="info" size={15} />
          <span>{pending.length} change{pending.length > 1 ? "s" : ""} made to demo data since the last assessment: {pending.map((p) => p.text).join("; ")}. The score below is not updated until you reassess.</span>
          <button className="btn sm primary" onClick={() => void act.reassess("reassess")} disabled={s.busy}>Reassess now</button>
        </div>
      )}

      <div className="summary-grid">
        <section className="panel gauge-panel" aria-label="Risk score">
          <Gauge score={a.riskScore} band={a.riskBand} scoreTestId="risk-score" bandTestId="risk-band" />
          <span className="muted small">Risk score out of 100</span>
          {delta && <span className={`delta ${delta.after < delta.before ? "down" : delta.after > delta.before ? "up" : "flat"}`} data-testid="release-score-delta">Last change {delta.before} -&gt; {delta.after}</span>}
        </section>
        <section className="panel status-panel" aria-label="Readiness">
          <div className="row gap wrap"><StatusBadge status={a.status} testId="status-badge" large /><span className="muted small">Evidence coverage {a.coverage.verified}/{a.coverage.essential} essential items verified ({a.coverage.percent}%){a.coverage.inferred ? `, plus ${a.coverage.inferred} inferred from Jira labels and links` : ""}</span></div>
          <MiniBar value={a.coverage.percent} tone="teal" label={`Coverage ${a.coverage.percent} percent`} />
          <h3>Why this status</h3>
          <ul className="reasons" data-testid="status-reasons">{a.statusReasons.slice(0, 6).map((r, i) => <li key={i}>{r}</li>)}{a.statusReasons.length > 6 && <li className="muted">and {a.statusReasons.length - 6} more in the findings table</li>}</ul>
        </section>
        <section className="panel drivers" aria-label="What drives the score">
          <h3>What drives the score</h3>
          {drivers.length === 0 ? <p className="muted">No findings contribute to the score.</p> : (
            <ul className="plain">
              {drivers.map((x) => (
                <li key={x.findingId}>
                  <div className="row between small"><span className="trunc">{x.f?.title ?? x.findingId}</span><b className="num">+{x.contribution}</b></div>
                  <MiniBar value={(x.contribution / Math.max(1, a.riskScore)) * 100} tone="amber" label={`Contribution ${x.contribution}`} />
                </li>
              ))}
            </ul>
          )}
          <p className="muted small">Score = 100 x (1 - e^(-weights/150)). Deterministic: no AI is used for scoring.</p>
        </section>
      </div>

      <section className="panel" aria-labelledby="f-h">
        <div className="panel-head">
          <h2 id="f-h">Findings <span className="muted small">({a.findings.length}, {a.activeFindings.length} active)</span></h2>
          <div className="row gap wrap">
            <span className="input-icon"><Icon name="search" size={14} /><input aria-label="Search findings" data-testid="finding-search" type="search" placeholder="Search findings" value={q} onChange={(e) => setQ(e.target.value)} /></span>
            <select aria-label="Filter by severity" data-testid="finding-severity-filter" value={sevF} onChange={(e) => setSevF(e.target.value as typeof sevF)}>
              <option value="ALL">All severities</option><option value="critical">Critical</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option>
            </select>
            <select aria-label="Filter by evidence status" data-testid="finding-evidence-filter" value={evF} onChange={(e) => setEvF(e.target.value as typeof evF)}>
              <option value="ALL">All evidence</option>{(["VERIFIED", "INFERRED", "MISSING", "STALE", "FAILED", "UNAVAILABLE"] as EvidenceStatus[]).map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
          </div>
        </div>
        {rows.length === 0 ? (
          <EmptyState title={a.findings.length ? "No findings match the filters" : "No findings"} icon={a.findings.length ? "search" : "check"}>
            {a.findings.length ? "Clear a filter to see more." : "All rules passed for this release."}
          </EmptyState>
        ) : (
          <div className="table-wrap">
            <table className="table" data-testid="findings-table">
              <thead><tr>
                <SortHeader label="Severity" k="severity" sort={sort} onSort={onSort} />
                <SortHeader label="Finding" k="title" sort={sort} onSort={onSort} />
                <SortHeader label="Evidence" k="status" sort={sort} onSort={onSort} />
                <SortHeader label="Owner" k="owner" sort={sort} onSort={onSort} />
                <th scope="col">State</th>
              </tr></thead>
              <tbody>
                {paged.rows.map((f) => {
                  const disp = dispositions[f.id]?.state ?? "open";
                  return (
                    <tr key={f.id} data-testid={`finding-row-${f.id}`} className={`clickable ${disp === "dismissed" ? "dim" : ""} ${s.selectedFindingId === f.id ? "sel" : ""}`} onClick={() => act.openFinding(f.id)}>
                      <td><SeverityBadge severity={f.severity} /></td>
                      <td>
                        <button className="link strong left" onClick={(e) => { e.stopPropagation(); act.openFinding(f.id); }}>{f.title}</button>
                        <div className="muted small"><span className="mono">{f.id}</span> &middot; {f.ruleName}</div>
                      </td>
                      <td><EvidenceBadge status={f.verification} /></td>
                      <td>{f.owner}</td>
                      <td><span className={`chip disp-${disp}`}>{disp}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pager p={paged} />
      </section>

      <section className="panel" aria-labelledby="h-h">
        <div className="panel-head"><h2 id="h-h">Assessment history</h2><span className="muted small">Each point is a real re-run of the rules</span></div>
        <ol className="history" data-testid="assessment-history">
          {hist.map((h, i) => (
            <li key={`${h.at}-${i}`}>
              <span className="num big" style={{ color: bandColor(h.score < 20 ? "Low" : h.score < 40 ? "Moderate" : h.score < 60 ? "Elevated" : h.score < 80 ? "High" : "Critical") }}>{h.score}</span>
              <span className="grow"><strong>{h.label}</strong><br /><span className="muted small">{statusLabel(h.status)} &middot; {fmtClock(h.at)}</span></span>
              {i > 0 && <span className={`delta ${h.score < hist[i - 1].score ? "down" : h.score > hist[i - 1].score ? "up" : "flat"}`}>{hist[i - 1].score} -&gt; {h.score}</span>}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
