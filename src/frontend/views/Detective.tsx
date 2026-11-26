import { useEffect, useRef, useState } from "react";
import { SUGGESTED_QUESTIONS } from "../../core";
import type { ProviderId } from "../../core";
import { useActions, useSelected } from "../store/store";
import { EmptyState, ErrorState, EvidenceBadge, Icon, Loading, fmtClock } from "../components/ui";

export function Detective() {
  const { s, bundle } = useSelected();
  const act = useActions();
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const ran = useRef<string | null>(null);
  const det = s.detective;
  const entries = det.entries.filter((e) => e.releaseId === s.selectedId);
  const active = entries.find((e) => e.id === det.activeId) ?? entries[0];
  const pq = det.pendingQuestion;

  // question queued from the evidence drawer: run it once
  useEffect(() => {
    if (pq && bundle && ran.current !== pq) { ran.current = pq; setText(pq); void act.ask(pq); }
    if (!pq) ran.current = null;
  }, [pq, bundle, act]);

  if (!bundle) return <Loading label="Loading Release Detective" />;
  const provider = s.providers.find((p) => p.id === det.provider);
  const submit = (q: string) => { if (!q.trim()) return; void act.ask(q); };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Release Detective</h1>
          <p className="muted">Ask about {bundle.dataset.release.name}. Answers come only from the computed evidence, and every claim links back to a record.</p>
        </div>
      </header>

      <div className="det-grid">
        <section className="panel" aria-label="Ask a question">
          <form className="ask" onSubmit={(e) => { e.preventDefault(); submit(text); }}>
            <label htmlFor="det-q" className="sr-only">Your question</label>
            <input id="det-q" ref={input} className="ask-input" data-testid="detective-input" placeholder="Ask about this release, for example: Why is this release risky?" value={text} maxLength={500} onChange={(e) => setText(e.target.value)} autoComplete="off" />
            <button type="submit" className="btn primary" data-testid="detective-ask" disabled={!text.trim() || active?.status === "running"}>
              <Icon name="search" size={14} /> {active?.status === "running" ? "Investigating..." : "Investigate"}
            </button>
          </form>
          <div className="chips suggested" role="group" aria-label="Suggested questions">
            {SUGGESTED_QUESTIONS.map((q, i) => (
              <button key={q} className="chip-btn" data-testid={`detective-suggested-${i}`} onClick={() => { setText(q); submit(q); }}>{q}</button>
            ))}
          </div>
          <fieldset className="providers">
            <legend>Answer provider</legend>
            {s.providers.map((p) => (
              <label key={p.id} className={`prov ${det.provider === p.id ? "on" : ""}`}>
                <input type="radio" name="provider" value={p.id} checked={det.provider === p.id} data-testid={`provider-${p.id}`} onChange={() => act.setProvider(p.id as ProviderId)} />
                <span className="grow"><strong>{p.name}</strong><br /><span className="muted small">{p.note}</span></span>
                <span className={`chip ${p.available ? "avail" : "unavail"}`}>{p.available ? "AVAILABLE" : "UNAVAILABLE"}</span>
              </label>
            ))}
            {provider && !provider.available && <p className="note small" data-testid="provider-fallback-note">{provider.name} is not available here. The built-in deterministic investigator will answer, and the answer says so.</p>}
          </fieldset>
        </section>

        <section className="panel answer-panel" aria-label="Answer" aria-live="polite">
          {!active ? (
            <EmptyState title="Ask your first question" icon="chat">Pick a suggested question or type your own. The investigator never invents evidence.</EmptyState>
          ) : active.status === "running" ? (
            <div aria-busy="true"><Loading label={`Investigating "${active.question}"`} /></div>
          ) : active.status === "error" || !active.answer ? (
            <ErrorState title="The investigation failed" message={active.error} onRetry={() => void act.ask(active.question)} />
          ) : (
            <article className="answer" data-testid="detective-answer">
              <div className="muted small">Question</div>
              <h2>{active.answer.question}</h2>
              <div className="direct" data-testid="answer-direct"><div className="muted small">Direct answer</div><p>{active.answer.directAnswer}</p></div>
              <section><h3>Summary</h3><p>{active.answer.summary}</p></section>
              <section>
                <h3>Findings ({active.answer.findings.length})</h3>
                {active.answer.findings.length === 0 ? <p className="muted">No findings for this question.</p> : (
                  <ul className="plain af">
                    {active.answer.findings.map((f, i) => (
                      <li key={i}>
                        <div className="row gap start"><EvidenceBadge status={f.status} /><span className="grow">{f.text}</span></div>
                        <div className="chips">{f.evidenceIds.map((id) => <button key={id} className="chip-btn mono" onClick={() => act.openEvidence(id)} title="Open evidence">{id}</button>)}</div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              <section>
                <h3>Evidence references ({active.answer.evidenceRefs.length})</h3>
                {active.answer.evidenceRefs.length === 0 ? <p className="muted">No evidence records were referenced.</p> : (
                  <div className="table-wrap"><table className="table dense"><thead><tr><th>Id</th><th>Title</th><th>Source</th><th>Status</th></tr></thead>
                    <tbody>{active.answer.evidenceRefs.map((r) => (
                      <tr key={r.id} className="clickable" onClick={() => act.openEvidence(r.id)}><td className="mono"><button className="link" onClick={(e) => { e.stopPropagation(); act.openEvidence(r.id); }}>{r.id}</button></td><td>{r.title}</td><td>{r.source}</td><td><EvidenceBadge status={r.status} /></td></tr>
                    ))}</tbody></table></div>
                )}
              </section>
              <section data-testid="answer-confidence">
                <h3>Confidence</h3>
                <p><span className={`conf conf-${active.answer.confidence.label}`}>{active.answer.confidence.label.toUpperCase()}</span> <span className="muted">{active.answer.confidence.basis}</span></p>
              </section>
              <section>
                <h3>Missing information</h3>
                {active.answer.missingInfo.length ? <ul>{active.answer.missingInfo.map((m, i) => <li key={i}>{m}</li>)}</ul> : <p className="muted">Nothing flagged as missing.</p>}
              </section>
              <section>
                <h3>Recommended actions</h3>
                {active.answer.actions.length ? <ol>{active.answer.actions.map((m, i) => <li key={i}>{m}</li>)}</ol> : <p className="muted">No actions needed.</p>}
              </section>
              <footer className="provider-note small muted" data-testid="provider-note"><Icon name="info" size={13} /> {active.answer.providerNote || "Answered by the built-in deterministic investigator."} (provider: {active.answer.provider})</footer>
            </article>
          )}
        </section>

        <aside className="panel history" aria-label="Conversation history">
          <h2 className="h3">History</h2>
          {entries.length === 0 ? <p className="muted small">No questions yet.</p> : (
            <ol className="plain" data-testid="detective-history">
              {entries.map((e) => (
                <li key={e.id}>
                  <button className={`hist-btn ${active?.id === e.id ? "on" : ""}`} onClick={() => act.selectAnswer(e.id)} aria-current={active?.id === e.id}>
                    <span className="trunc">{e.question}</span>
                    <span className="muted small">{fmtClock(e.at)} &middot; {e.status === "running" ? "running" : e.status === "error" ? "failed" : e.answer?.provider}</span>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </aside>
      </div>
    </div>
  );
}

