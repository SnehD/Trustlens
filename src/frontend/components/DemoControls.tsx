import { useMemo } from "react";
import { PRESENT } from "../present";
import { actionForFinding, describeAction } from "../../core";
import { demoTargets, useActions, useApp } from "../store/store";
import { Icon } from "./ui";

export function ReleaseSelect() {
  const s = useApp();
  const act = useActions();
  return (
    <label className="release-select">
      <span className="sr-only">Release</span>
      <Icon name="release" size={14} />
      <select data-testid="release-select" aria-label="Select release" value={s.selectedId} onChange={(e) => act.selectRelease(e.target.value)} disabled={!s.releases.length}>
        {s.releases.map((r) => <option key={r.id} value={r.id}>{r.name} ({r.service})</option>)}
      </select>
    </label>
  );
}

export function DemoControls() {
  const s = useApp();
  const act = useActions();
  const t = useMemo(() => demoTargets(s), [s.datasets, s.selectedId, s.config, s.dispositions]);
  const finding = s.selectedFindingId ? s.bundles[s.selectedId]?.assessment.findings.find((f) => f.id === s.selectedFindingId) : undefined;
  const direct = finding ? actionForFinding(s.datasets[s.selectedId], finding) : null;
  const pendingList = s.pending[s.selectedId] ?? [];
  const alreadyPending = !!finding && pendingList.some((p) => p.findingId === finding.id);
  const resolveWhy = !finding ? "Select a finding first (open one from the release findings table)." : alreadyPending ? "Already resolved in demo data. Press Reassess." : !direct ? "This finding has no single direct demo action." : `Effect: ${describeAction(direct)}`;
  const ready = s.phase === "ready" && !s.busy;
  const d = s.delta && s.delta.releaseId === s.selectedId ? s.delta : null;

  return (
    <section className="demobar" aria-label="Demo controls">
      <div className="demobar-top">
        {!PRESENT && <span className="demo-badge" data-testid="demo-badge"><Icon name="bolt" size={12} /> DEMO MODE</span>}
        {!PRESENT && <span className="muted small">Fictional data, not read from Jira/Bitbucket</span>}
        <span className="grow" />
        <ReleaseSelect />
        {d && (
          <span className={`delta ${d.after < d.before ? "down" : d.after > d.before ? "up" : "flat"}`} aria-live="polite" title="Risk score before and after the last reassessment">
            <span className="muted small">Risk</span> <b className="num" data-testid="score-delta">{d.before} -&gt; {d.after}</b>
          </span>
        )}
      </div>
      <div className="demobar-actions" role="group" aria-label="Demo actions">
        <button className="btn sm" data-testid="demo-add-test" disabled={!ready || !t.test} title={t.test ? `Add a passing regression test: ${t.test.label}` : "No pull request needs regression evidence in this release"} onClick={() => t.test && void act.demoAction(t.test.action, t.test.findingId)}>Add test evidence</button>
        <button className="btn sm" data-testid="demo-complete-approval" disabled={!ready || !t.approval} title={t.approval ? `Record: ${t.approval.label}` : "Every approval is already complete"} onClick={() => t.approval && void act.demoAction(t.approval.action)}>Complete approval</button>
        <button className="btn sm" data-testid="demo-resolve-finding" disabled={!ready || !finding || !direct || alreadyPending} title={resolveWhy} onClick={() => direct && finding && void act.demoAction(direct, finding.id)}>Resolve selected finding</button>
        <span className="sep" aria-hidden="true" />
        <button className="btn sm" data-testid="demo-recalculate" disabled={!ready} title="Recompute the risk score from current data and rules" onClick={() => void act.reassess("recalculate")}>Recalculate risk</button>
        <button className={`btn sm primary ${pendingList.length ? "pulse" : ""}`} data-testid="demo-reassess" disabled={!ready} title="Re-run the assessment and show the score change" onClick={() => void act.reassess("reassess")}>{s.busy ? "Working..." : "Reassess"}</button>
        <button className="btn sm ghost" data-testid="demo-reset" disabled={s.phase === "loading" || s.busy} title="Restore all three demo releases to their original state" onClick={() => void act.resetDemo()}>Reset demo</button>
        <span className="grow" />
        <span className="small hint" data-testid="demo-hint" aria-live="polite">
          {pendingList.length ? `${pendingList.length} unassessed change${pendingList.length > 1 ? "s" : ""}: press Reassess.` : finding ? `Selected: ${finding.id}. ${resolveWhy}` : "Select a finding to enable Resolve."}
        </span>
      </div>
    </section>
  );
}
