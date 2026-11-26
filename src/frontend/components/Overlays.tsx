import { useState } from "react";
import { actionForFinding, generateRemediationPlan, describeAction } from "../../core";
import type { Evidence, Finding } from "../../core";
import { useActions, useApp, useService } from "../store/store";
import { Dialog, EvidenceBadge, Icon, SeverityBadge, SourceChips, Tip, fmtDateTime, useModal } from "./ui";
import { STATUS_HELP } from "../../core";

const QUESTION_FOR_RULE: Record<string, string> = {
  R1: "Which critical issues are not linked to code?",
  R3: "Which changes have no test evidence?",
  R4: "Which security findings are still open?",
  R5: "What dependencies are not ready?",
};
export const questionForFinding = (f: Finding) => QUESTION_FOR_RULE[f.ruleId] ?? "Show me the evidence behind this risk.";

function EvidenceRecord({ e, highlight }: { e: Evidence; highlight?: boolean }) {
  return (
    <li className={`ev-rec ${highlight ? "hl" : ""}`}>
      <div className="row between wrap">
        <span className="mono">{e.id}</span>
        <EvidenceBadge status={e.status} />
      </div>
      <div className="strong">{e.title}</div>
      <div className="muted small">{e.summary}</div>
      <div className="row gap wrap small muted">
        <span>Source: <b>{e.source}</b></span>
        <span>Type: {e.type}</span>
        <span>Observed: {e.timestamp ? fmtDateTime(e.timestamp) : "no timestamp (absent evidence)"}</span>
        {e.freshnessDays !== undefined && <span>Age: {e.freshnessDays}d</span>}
        <span>Confidence: {e.confidence}</span>
        {e.url && <a href={e.url} target="_blank" rel="noreferrer noopener">Open in source</a>}
      </div>
    </li>
  );
}

export function EvidenceDrawer() {
  const s = useApp();
  const act = useActions();
  const svc = useService();
  const ref = useModal(act.closeDrawer);
  const b = s.bundles[s.selectedId];
  const target = s.drawer;
  if (!target || !b) return null;
  const a = b.assessment;
  const demo = svc.mode === "demo";

  const finding = target.kind === "finding" ? a.findings.find((f) => f.id === target.id) : undefined;
  const evOnly = target.kind === "evidence" ? a.evidence.find((e) => e.id === target.id) : undefined;
  const disp = finding ? s.dispositions[s.selectedId]?.[finding.id] : undefined;
  const plan = finding ? generateRemediationPlan(a, s.tickets, s.dispositions[s.selectedId] ?? {}).find((i) => i.findingId === finding.id) : undefined;
  const direct = finding ? actionForFinding(s.datasets[s.selectedId], finding) : null;
  const pending = finding ? (s.pending[s.selectedId] ?? []).some((p) => p.findingId === finding.id) : false;
  const resolveReason = !finding ? "" : pending ? "Already resolved in demo data. Press Reassess to update the score." : !direct ? "No single direct demo action resolves this finding." : describeAction(direct);

  return (
    <div className="backdrop drawer-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) act.closeDrawer(); }}>
      <aside className="drawer" role="dialog" aria-modal="true" aria-label="Evidence details" data-testid="evidence-drawer" ref={ref} tabIndex={-1}>
        <header className="drawer-head">
          <div className="grow">
            {finding ? (<div className="row gap wrap"><SeverityBadge severity={finding.severity} /><span className="chip">{finding.ruleId} {finding.ruleName}</span><span className="mono muted">{finding.id}</span></div>)
              : <div className="row gap"><span className="chip">Evidence record</span></div>}
          </div>
          <button className="icon-btn" aria-label="Close evidence drawer" data-testid="drawer-close" onClick={act.closeDrawer}><Icon name="x" /></button>
        </header>

        <div className="drawer-body">
          {finding && (
            <>
              <h2 className="drawer-title">{finding.title}</h2>
              <div className="row gap wrap verif">
                <EvidenceBadge status={finding.verification} />
                <Tip text={finding.verification === "VERIFIED" ? "Confirmed directly by a connected source system." : finding.verification === "INFERRED" ? "TrustLens connected several pieces of information. Treat as a lead, not a fact." : STATUS_HELP[finding.verification]} className="verif-note">
                  {finding.verification === "VERIFIED" ? "Verified by a source system" : finding.verification === "INFERRED" ? "Inferred, verify in the source system" : `Evidence is ${finding.verification.toLowerCase()}`}
                </Tip>
                <span className="muted small">Confidence {finding.confidence}</span>
                {disp && disp.state !== "open" && <span className={`chip disp-${disp.state}`}>{disp.state}{disp.reason ? `: ${disp.reason}` : ""}</span>}
              </div>

              <section><h3>Why it was detected</h3><p>{finding.explanation}</p></section>
              <section><h3>Why it matters</h3><p>{finding.whyItMatters}</p></section>
              <section>
                <h3>Trigger data</h3>
                <pre className="mono trigger">{finding.trigger}</pre>
              </section>
              <section className="grid2">
                <div><h3>Source systems</h3><SourceChips sources={finding.sources} /></div>
                <div><h3>Owner</h3><p>{finding.owner}</p></div>
                <div><h3>Affected</h3><ul className="plain">{finding.affected.map((x) => <li key={`${x.kind}:${x.id}`}><span className="muted">{x.kind}</span> <span className="mono">{x.id}</span></li>)}</ul></div>
                <div><h3>Assessed</h3><p>{fmtDateTime(a.assessedAt)}{a.dataSource === "DEMO" ? " (demo clock)" : ""}</p></div>
              </section>
              <section>
                <h3>Evidence records ({finding.evidenceIds.length})</h3>
                <ul className="plain ev-list">
                  {finding.evidenceIds.map((id) => { const e = a.evidence.find((x) => x.id === id); return e ? <EvidenceRecord key={id} e={e} /> : <li key={id} className="muted mono">{id} (not found)</li>; })}
                </ul>
              </section>
              <section className="reco"><h3>Recommended action</h3><p>{finding.recommendedAction}</p></section>
            </>
          )}

          {evOnly && (
            <>
              <h2 className="drawer-title">{evOnly.title}</h2>
              <ul className="plain ev-list"><EvidenceRecord e={evOnly} highlight /></ul>
              <section>
                <h3>Findings that use this evidence</h3>
                {a.findings.filter((f) => f.evidenceIds.includes(evOnly.id)).length === 0
                  ? <p className="muted">No finding references this record. It is supporting context.</p>
                  : <ul className="plain">{a.findings.filter((f) => f.evidenceIds.includes(evOnly.id)).map((f) => <li key={f.id}><button className="link" onClick={() => act.openFinding(f.id)}>{f.title}</button></li>)}</ul>}
              </section>
            </>
          )}
          {!finding && !evOnly && <p className="muted">This record is no longer part of the current assessment.</p>}
        </div>

        {finding && (
          <footer className="drawer-foot">
            <div className="row gap wrap">
              <button className="btn primary" data-testid="drawer-investigate" onClick={() => { act.queueQuestion(questionForFinding(finding)); act.closeDrawer(); act.setView("detective"); }}>
                <Icon name="search" size={14} /> Investigate with Release Detective
              </button>
              {demo && (
                <button className="btn" data-testid="drawer-resolve" disabled={!direct || pending || s.busy} title={resolveReason} onClick={() => direct && void act.demoAction(direct, finding.id)}>
                  <Icon name="wrench" size={14} /> Resolve in demo
                </button>
              )}
              <button className="btn" data-testid="drawer-create-issue" disabled={s.busy} onClick={() => act.requestCreate(finding.id)}>
                <Icon name="ticket" size={14} /> Create Jira issue
              </button>
            </div>
            <div className="row gap wrap">
              <button className="btn ghost" data-testid="drawer-mark-reviewed" disabled={s.busy || disp?.state === "reviewed"} onClick={() => void act.setDisposition(finding.id, "reviewed")}>Mark reviewed</button>
              <button className="btn ghost" data-testid="drawer-dismiss" disabled={s.busy || disp?.state === "dismissed"} onClick={() => act.requestDismiss(finding.id)}>Dismiss with reason</button>
              {disp && disp.state !== "open" && <button className="btn ghost" onClick={() => void act.setDisposition(finding.id, "open")}>Reopen</button>}
            </div>
            {demo && <p className="muted small hint" data-testid="drawer-resolve-hint">Resolve in demo: {resolveReason}</p>}
            {plan?.relatedIssue && <p className="small">Jira issue: <span className="mono">{plan.relatedIssue}</span>{demo ? " (demo ticket, not created in Jira)" : ""}</p>}
          </footer>
        )}
      </aside>
    </div>
  );
}

export function ConfirmCreateDialog() {
  const s = useApp();
  const act = useActions();
  const svc = useService();
  const fid = s.confirmCreate;
  const b = s.bundles[s.selectedId];
  if (!fid || !b) return null;
  const item = generateRemediationPlan(b.assessment, s.tickets, s.dispositions[s.selectedId] ?? {}).find((i) => i.findingId === fid);
  if (!item) return null;
  const existing = s.tickets[item.key];
  return (
    <Dialog title="Create a Jira issue?" onClose={act.cancelCreate} testId="confirm-dialog"
      footer={<>
        <button className="btn" onClick={act.cancelCreate}>Cancel</button>
        <button className="btn primary" data-testid="confirm-create" data-autofocus onClick={() => void act.createIssue(fid)}>{existing ? "Confirm (no duplicate will be made)" : "Confirm and create"}</button>
      </>}>
      <p><span className="chip">{item.priority}</span> <strong>{item.title}</strong></p>
      <p className="muted">Finding <span className="mono">{item.findingId}</span>. Owner: {item.owner}.</p>
      {existing ? (
        <p className="note">An issue already exists for this finding: <span className="mono">{existing}</span>. Confirming will not create a duplicate.</p>
      ) : svc.mode === "demo" ? (
        <p className="note">Demo mode: a clearly labelled demo key (such as DEMO-REM-1) will be generated. Nothing is written to Jira.</p>
      ) : (
        <p className="note">This writes a new issue to Jira as you. TrustLens never changes anything without this confirmation.</p>
      )}
    </Dialog>
  );
}

export function DismissDialog() {
  const s = useApp();
  const act = useActions();
  const [reason, setReason] = useState("");
  const fid = s.dismissDialog;
  const f = fid ? s.bundles[s.selectedId]?.assessment.findings.find((x) => x.id === fid) : undefined;
  if (!fid || !f) return null;
  const ok = reason.trim().length >= 5;
  return (
    <Dialog title="Dismiss finding with a reason" onClose={act.cancelDismiss} testId="dismiss-dialog"
      footer={<>
        <button className="btn" onClick={act.cancelDismiss}>Cancel</button>
        <button className="btn danger" data-testid="dismiss-confirm" disabled={!ok} onClick={() => { void act.setDisposition(fid, "dismissed", reason.trim()); act.cancelDismiss(); setReason(""); }}>Dismiss finding</button>
      </>}>
      <p><strong>{f.title}</strong></p>
      <p className="muted">A dismissed finding stays in the list and the audit trail but no longer counts toward the risk score. A reason is required.</p>
      <label className="field">
        <span>Reason (at least 5 characters)</span>
        <textarea data-testid="dismiss-reason" data-autofocus rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
    </Dialog>
  );
}
