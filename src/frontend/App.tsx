import { useMemo } from "react";
import { PRESENT } from "./present";
import { DemoControls, ReleaseSelect } from "./components/DemoControls";
import { ConfirmCreateDialog, DismissDialog, EvidenceDrawer } from "./components/Overlays";
import { DataSourceChip, ErrorBoundary, ErrorState, Icon, Loading, Logo, Toasts } from "./components/ui";
import { getDefaultService, type TrustLensService } from "./services";
import { StoreProvider, useActions, useApp, useService, type ViewId } from "./store/store";
import { Detective } from "./views/Detective";
import { GraphView } from "./views/GraphView";
import { Ledger } from "./views/Ledger";
import { Radar } from "./views/Radar";
import { ReleaseDetail } from "./views/ReleaseDetail";
import { Remediation } from "./views/Remediation";
import { Settings } from "./views/Settings";

const NAV: { id: ViewId; label: string; icon: string; testId: string }[] = [
  { id: "radar", label: "Release Radar", icon: "radar", testId: "nav-radar" },
  { id: "release", label: "Release", icon: "release", testId: "nav-release" },
  { id: "graph", label: "Evidence Graph", icon: "graph", testId: "nav-graph" },
  { id: "detective", label: "Release Detective", icon: "search", testId: "nav-detective" },
  { id: "remediation", label: "Remediation", icon: "wrench", testId: "nav-remediation" },
  { id: "ledger", label: "Confidence Ledger", icon: "ledger", testId: "nav-ledger" },
  { id: "settings", label: "Settings", icon: "gear", testId: "nav-settings" },
];

function View({ id }: { id: ViewId }) {
  switch (id) {
    case "radar": return <Radar />;
    case "release": return <ReleaseDetail />;
    case "graph": return <GraphView />;
    case "detective": return <Detective />;
    case "remediation": return <Remediation />;
    case "ledger": return <Ledger />;
    case "settings": return <Settings />;
  }
}

function Shell() {
  const s = useApp();
  const act = useActions();
  const svc = useService();
  const demo = svc.mode === "demo";
  const bundle = s.bundles[s.selectedId];
  const source = bundle?.dataset.dataSource;
  const title = useMemo(() => NAV.find((n) => n.id === s.view)?.label ?? "", [s.view]);

  return (
    <div className="app">
      <a className="skip" href="#main">Skip to content</a>
      <header className="topbar">
        <div className="brand"><Logo /><div><strong>TrustLens</strong><span className="tag">Release intelligence</span></div></div>
        <div className="grow" />
        {!demo && <ReleaseSelect />}
        {!demo && source && <span data-testid="data-source"><DataSourceChip source={source} /></span>}
        {demo && !PRESENT && <span className="topbar-demo muted small">Fictional data</span>}
      </header>
      <div className="layout">
        <nav className="nav" aria-label="Main navigation">
          <ul>
            {NAV.map((n) => (
              <li key={n.id}>
                <button className={`nav-item ${s.view === n.id ? "active" : ""}`} data-testid={n.testId} aria-current={s.view === n.id ? "page" : undefined} onClick={() => act.setView(n.id)}>
                  <Icon name={n.icon} size={16} /><span>{n.label}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="nav-foot small muted">Created by Sneha Dalvi</div>
        </nav>
        <main id="main" className="main" aria-label={title} tabIndex={-1}>
          {demo && <DemoControls />}
          <ErrorBoundary resetKey={`${s.view}:${s.selectedId}`}>
            {s.phase === "loading" ? <Loading label="Assessing releases" />
              : s.phase === "error" ? <ErrorState title="Could not load release data" message={s.error} onRetry={() => void act.init()} />
              : <View id={s.view} />}
          </ErrorBoundary>
          <footer className="app-foot small muted">
            TrustLens {demo ? (PRESENT ? "" : "Demo Mode. Fictional data, not read from Jira/Bitbucket.") : source ? `Data source: ${source}.` : ""} Created by Sneha Dalvi.
          </footer>
        </main>
      </div>
      <EvidenceDrawer />
      <ConfirmCreateDialog />
      <DismissDialog />
      <Toasts toasts={s.toasts} onDismiss={act.dismissToast} />
    </div>
  );
}

export function App({ service }: { service?: TrustLensService }) {
  const svc = useMemo(() => service ?? getDefaultService(), [service]);
  return <StoreProvider service={svc}><Shell /></StoreProvider>;
}
