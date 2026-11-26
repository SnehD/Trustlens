import { useMemo, useState } from "react";
import { generateRemediationPlan } from "../../core";
import type { RemediationItem } from "../../core";
import { useActions, useSelected, useService } from "../store/store";
import { EmptyState, Icon, Loading, Pager, SourceChips, fmtClock, usePaged } from "../components/ui";

export function Remediation() {
  const { s, bundle } = useSelected();
  const act = useActions();
  const svc = useService();
  const [prio, setPrio] = useState<"ALL" | RemediationItem["priority"]>("ALL");
  const [st, setSt] = useState<"ALL" | RemediationItem["status"]>("ALL");
  const disp = s.dispositions[s.selectedId];
  const plan = useMemo(() => (bundle ? generateRemediationPlan(bundle.assessment, s.tickets, disp ?? {}) : []), [bundle, s.tickets, disp]);
  const rows = useMemo(() => plan.filter((i) => (prio === "ALL" || i.priority === prio) && (st === "ALL" || i.status === st)), [plan, prio, st]);
  const paged = usePaged(rows);
  const audit = useMemo(() => [...s.audit].reverse(), [s.audit]);
  const auditPaged = usePaged(audit, 10);
  if (!bundle) return <Loading label="Loading remediation plan" />;
  const demo = svc.mode === "demo";
  const open = plan.filter((i) => i.status === "open").length;

  return (
    <div className="page">
      <header className="page-head">
        <div><h1>Remediation Center</h1><p className="muted">What to fix before {bundle.dataset.release.name} ships, ordered by priority. {open} item{open === 1 ? "" : "s"} open.</p></div>
        <div className="fresh">
          <button className="btn sm" data-testid="remediation-reassess" disabled={s.busy} onClick={() => void act.reassess("reassess")}><Icon name="radar" size={13} /> Reassess</button>
        </div>
      </header>

      <section className="panel" aria-labelledby="rem-h">
        <div className="panel-head">
          <h2 id="rem-h">Plan ({plan.length})</h2>
          <div className="row gap wrap">
            <select aria-label="Filter by priority" data-testid="remediation-priority-filter" value={prio} onChange={(e) => setPrio(e.target.value as typeof prio)}>
              <option value="ALL">All priorities</option><option value="P0">P0</option><option value="P1">P1</option><option value="P2">P2</option><option value="P3">P3</option>
            </select>
            <select aria-label="Filter by status" data-testid="remediation-status-filter" value={st} onChange={(e) => setSt(e.target.value as typeof st)}>
              <option value="ALL">All statuses</option><option value="open">Open</option><option value="ticketed">Ticketed</option><option value="reviewed">Reviewed</option><option value="dismissed">Dismissed</option>
            </select>
          </div>
        </div>
        {rows.length === 0 ? (
          <EmptyState title={plan.length ? "No items match the filters" : "Nothing to remediate"} icon={plan.length ? "search" : "check"}>{plan.length ? "Clear a filter to see more." : "This release has no findings."}</EmptyState>
        ) : (
          <div className="table-wrap">
            <table className="table" data-testid="remediation-table">
              <thead><tr><th>Priority</th><th>Action</th><th>Why it matters</th><th>Owner</th><th>Source</th><th>Status</th><th>Jira</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {paged.rows.map((i) => (
                  <tr key={i.id} data-testid={`remediation-row-${i.findingId}`} className={i.status === "dismissed" ? "dim" : ""}>
                    <td><span className={`prio prio-${i.priority}`}>{i.priority}</span></td>
                    <td className="wide"><strong>{i.title}</strong><div className="muted small mono">{i.findingId}</div></td>
                    <td className="wide muted">{i.whyItMatters}</td>
                    <td>{i.owner}</td>
                    <td><SourceChips sources={i.source} /></td>
                    <td><span className={`chip disp-${i.status}`}>{i.status}</span></td>
                    <td>{i.relatedIssue ? <span title={demo ? "Demo ticket, not created in Jira" : "Jira issue"}><span className="mono" data-testid={`remediation-issue-${i.findingId}`}>{i.relatedIssue}</span>{demo && <span className="muted small"> (demo)</span>}</span> : <span className="muted">none</span>}</td>
                    <td>
                      <div className="actions">
                        <button className="btn sm" onClick={() => act.openFinding(i.findingId)}>View evidence</button>
                        <button className="btn sm primary" data-testid={`remediation-create-${i.findingId}`} disabled={s.busy || i.status === "dismissed"} onClick={() => act.requestCreate(i.findingId)}>Create Jira issue</button>
                        <button className="btn sm ghost" disabled={s.busy || i.status === "reviewed" || i.status === "dismissed"} onClick={() => void act.setDisposition(i.findingId, "reviewed")}>Mark reviewed</button>
                        <button className="btn sm ghost" disabled={s.busy || i.status === "dismissed"} onClick={() => act.requestDismiss(i.findingId)}>Dismiss</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager p={paged} />
      </section>

      <section className="panel" aria-labelledby="aud-h">
        <div className="panel-head"><h2 id="aud-h">Audit trail</h2><span className="muted small">Every change made in this session</span></div>
        {audit.length === 0 ? <EmptyState title="No audit entries yet" icon="clock">Reviewing, dismissing, creating issues and reassessing are all recorded here.</EmptyState> : (
          <>
            <div className="table-wrap"><table className="table dense" data-testid="audit-trail">
              <thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Target</th><th>Detail</th></tr></thead>
              <tbody>{auditPaged.rows.map((e, i) => <tr key={`${e.at}-${i}`}><td className="mono">{fmtClock(e.at)}</td><td>{e.actor}</td><td><strong>{e.action}</strong></td><td className="mono">{e.target}</td><td className="muted">{e.detail}</td></tr>)}</tbody>
            </table></div>
            <Pager p={auditPaged} />
          </>
        )}
      </section>
    </div>
  );
}
