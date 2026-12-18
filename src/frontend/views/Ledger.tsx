import { useMemo, useState } from "react";
import { STATUS_HELP } from "../../core";
import type { EvidenceStatus } from "../../core";
import { useActions, useSelected } from "../store/store";
import { EmptyState, EvidenceBadge, Icon, Loading, MiniBar, Pager, SortHeader, evidenceIcon, fmtClock, fmtDateTime, usePaged, useSort } from "../components/ui";

const STATUSES: EvidenceStatus[] = ["VERIFIED", "INFERRED", "MISSING", "STALE", "FAILED", "UNAVAILABLE"];
type SortKey = "id" | "title" | "source" | "status" | "age";

export function Ledger() {
  const { bundle } = useSelected();
  const act = useActions();
  const [filter, setFilter] = useState<"ALL" | EvidenceStatus>("ALL");
  const [q, setQ] = useState("");
  const { sort, onSort } = useSort<SortKey>("status");
  const ev = bundle?.assessment.evidence;
  const rows = useMemo(() => {
    if (!ev) return [];
    const needle = q.trim().toLowerCase();
    const f = ev.filter((e) => (filter === "ALL" || e.status === filter) && (!needle || `${e.id} ${e.title} ${e.source}`.toLowerCase().includes(needle)));
    const val = (e: (typeof f)[number]): string | number => ({ id: e.id, title: e.title, source: e.source, status: STATUSES.indexOf(e.status), age: e.freshnessDays ?? -1 }[sort.key]);
    return [...f].sort((m, n) => { const A = val(m), B = val(n); return ((A < B ? -1 : A > B ? 1 : 0) * sort.dir) || m.id.localeCompare(n.id); });
  }, [ev, filter, q, sort]);
  const paged = usePaged(rows);
  if (!bundle) return <Loading label="Loading confidence ledger" />;
  const l = bundle.ledger;

  return (
    <div className="page">
      <header className="page-head">
        <div><h1>Confidence Ledger</h1><p className="muted">Every piece of evidence behind {bundle.dataset.release.name}, labelled by how much it can be trusted.</p></div>
        <div className="fresh"><span className="muted small">Last refresh {fmtClock(l.lastRefresh)}</span><span className="muted small">Evidence as of {fmtDateTime(bundle.assessment.assessedAt)}</span></div>
      </header>

      <div className="ledger-top">
        <div className="counts" data-testid="ledger-counts">
          {STATUSES.map((s) => (
            <button key={s} title={STATUS_HELP[s]} className={`count ev-${s} ${filter === s ? "on" : ""}`} aria-pressed={filter === s} onClick={() => setFilter(filter === s ? "ALL" : s)}>
              <span className="count-head"><Icon name={evidenceIcon(s)} size={13} /> {s}</span>
              <span className="count-num num" data-testid={`ledger-count-${s}`}>{l.counts[s]}</span>
              <span className="muted small">{STATUS_HELP[s]}</span>
            </button>
          ))}
        </div>
        <div className="panel coverage">
          <span className="kpi-label">Evidence coverage</span>
          <span className="kpi-num num" data-testid="ledger-coverage">{l.coveragePercent}%</span>
          <MiniBar value={l.coveragePercent} tone="teal" label={`Coverage ${l.coveragePercent} percent`} />
          <span className="muted small">{bundle.assessment.coverage.verified} of {bundle.assessment.coverage.essential} essential records verified{bundle.assessment.coverage.inferred ? `, ${bundle.assessment.coverage.inferred} more inferred from Jira labels and links` : ""}. {l.total} records in total.</span>
          <h3>Data sources</h3>
          <ul className="plain sources" data-testid="ledger-sources">{l.sources.map((x) => <li key={x.source} className="row between"><span className="chip src">{x.source}</span><span className="num">{x.count}</span></li>)}</ul>
        </div>
      </div>

      <section className="panel" aria-labelledby="led-h">
        <div className="panel-head">
          <h2 id="led-h">Evidence records ({rows.length})</h2>
          <div className="row gap wrap">
            <span className="input-icon"><Icon name="search" size={14} /><input aria-label="Search evidence" type="search" placeholder="Search evidence" value={q} onChange={(e) => setQ(e.target.value)} /></span>
            <select aria-label="Filter by status" data-testid="ledger-filter" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
              <option value="ALL">All statuses</option>{STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        </div>
        {rows.length === 0 ? <EmptyState title="No evidence matches" icon="search">Clear the filter to see all records.</EmptyState> : (
          <div className="table-wrap">
            <table className="table" data-testid="ledger-table">
              <thead><tr>
                <SortHeader label="Id" k="id" sort={sort} onSort={onSort} />
                <SortHeader label="Evidence" k="title" sort={sort} onSort={onSort} />
                <SortHeader label="Source" k="source" sort={sort} onSort={onSort} />
                <SortHeader label="Status" k="status" sort={sort} onSort={onSort} />
                <SortHeader label="Age" k="age" sort={sort} onSort={onSort} />
                <th scope="col">Essential</th>
              </tr></thead>
              <tbody>
                {paged.rows.map((e) => (
                  <tr key={e.id} className="clickable" data-testid={`ledger-row-${e.id}`} onClick={() => act.openEvidence(e.id)}>
                    <td className="mono"><button className="link" onClick={(ev2) => { ev2.stopPropagation(); act.openEvidence(e.id); }}>{e.id}</button></td>
                    <td>{e.title}<div className="muted small">{e.summary}</div></td>
                    <td>{e.source}</td>
                    <td><EvidenceBadge status={e.status} /></td>
                    <td className="num">{e.freshnessDays !== undefined ? `${e.freshnessDays}d` : "n/a"}</td>
                    <td>{e.essential ? "yes" : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager p={paged} />
      </section>
    </div>
  );
}
