/**
 * Single app store (external store + useSyncExternalStore). Holds the three demo datasets, the selected release,
 * dispositions, the ticket store, the audit log, rule config and the assessment history.
 *
 * Demo data model: demo actions change the DATASET only. The displayed assessment (score, findings) is a snapshot
 * that moves only when the user presses Reassess / Recalculate. So the score changes only because core
 * applyAction changed data, then core assess() was re-run.
 */
import { createContext, createElement, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from "react";
import {
  DEFAULT_CONFIG, actionForFinding, assess, describeAction, generateRemediationPlan,
} from "../../core";
import type {
  AuditEntry, Dataset, DemoAction, DetectiveAnswer, FindingDisposition, IntegrationStatus, ProviderId, Release, ReleaseStatus, RuleConfig,
} from "../../core";
import type { ProviderInfo, ReleaseBundle, TrustLensService } from "../services/types";

export type ViewId = "radar" | "release" | "graph" | "detective" | "remediation" | "ledger" | "settings";
export type DrawerTarget = { kind: "finding" | "evidence"; id: string };

export interface Toast { id: number; text: string; tone: "info" | "success" | "warn" | "error" }
export interface DetectiveEntry {
  id: number; releaseId: string; question: string; provider: ProviderId; status: "running" | "done" | "error";
  answer?: DetectiveAnswer; error?: string; at: string;
}
export interface HistoryPoint { at: string; score: number; status: ReleaseStatus; label: string }
export interface PendingChange { text: string; findingId?: string }
export interface ScoreDelta { releaseId: string; before: number; after: number; kind: string }

export interface State {
  phase: "loading" | "ready" | "error";
  error?: string;
  releases: Release[];
  datasets: Record<string, Dataset>;
  bundles: Record<string, ReleaseBundle>;
  selectedId: string;
  view: ViewId;
  config: RuleConfig;
  dispositions: Record<string, Record<string, FindingDisposition>>;
  tickets: Record<string, string>;
  audit: AuditEntry[];
  history: Record<string, HistoryPoint[]>;
  delta: ScoreDelta | null;
  pending: Record<string, PendingChange[]>;
  busy: boolean;
  toasts: Toast[];
  selectedFindingId: string | null;
  drawer: DrawerTarget | null;
  confirmCreate: string | null;
  dismissDialog: string | null;
  integrations: IntegrationStatus[];
  providers: ProviderInfo[];
  detective: { entries: DetectiveEntry[]; activeId: number | null; provider: ProviderId; pendingQuestion: string | null };
  onboardingDismissed: boolean;
  lastRunAt: string | null;
}

const ONBOARD_KEY = "trustlens.onboarding.dismissed";
function readOnboarding(): boolean {
  try { return window.localStorage.getItem(ONBOARD_KEY) === "1"; } catch { return false; }
}
function writeOnboarding() {
  try { window.localStorage.setItem(ONBOARD_KEY, "1"); } catch { /* storage unavailable: dismissal lasts for this session only */ }
}

export const initialState = (): State => ({
  phase: "loading", releases: [], datasets: {}, bundles: {}, selectedId: "", view: "radar",
  config: { ...DEFAULT_CONFIG, enabled: {} }, dispositions: {}, tickets: {}, audit: [], history: {}, delta: null, pending: {},
  busy: false, toasts: [], selectedFindingId: null, drawer: null, confirmCreate: null, dismissDialog: null,
  integrations: [], providers: [], detective: { entries: [], activeId: null, provider: "deterministic", pendingQuestion: null },
  onboardingDismissed: readOnboarding(), lastRunAt: null,
});

export class Store {
  private state: State = initialState();
  private listeners = new Set<() => void>();
  get = () => this.state;
  subscribe = (l: () => void) => { this.listeners.add(l); return () => { this.listeners.delete(l); }; };
  set = (p: Partial<State> | ((s: State) => Partial<State>)) => {
    this.state = { ...this.state, ...(typeof p === "function" ? p(this.state) : p) };
    this.listeners.forEach((l) => l());
  };
}

const ACTOR = "Release manager (demo user)";
let toastSeq = 0;
let detSeq = 0;

export function createActions(store: Store, service: TrustLensService) {
  const { get, set } = store;
  const nowIso = () => new Date().toISOString();
  const audit = (action: string, target: string, detail: string): AuditEntry => ({ at: nowIso(), actor: service.mode === "demo" ? ACTOR : "Current user", action, target, detail });

  const toast = (text: string, tone: Toast["tone"] = "info") => {
    const id = ++toastSeq;
    set((s) => ({ toasts: [...s.toasts, { id, text, tone }] }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 5200);
  };
  const statusText = (s: ReleaseStatus) => s.replace("_", " ");
  const point = (b: ReleaseBundle, label: string): HistoryPoint => ({ at: b.ranAt, score: b.assessment.riskScore, status: b.assessment.status, label });

  const a = {
    async init() {
      set({ phase: "loading", error: undefined });
      try {
        const cfg = get().config;
        const [releases, datasets, integrations] = await Promise.all([
          service.listReleases(), service.createDemoDatasets ? service.createDemoDatasets() : Promise.resolve(undefined), service.getIntegrationStatus(),
        ]);
        const bundles = await Promise.all(releases.map((r) => service.assess({ releaseId: r.id, dataset: datasets?.[r.id], config: cfg, dispositions: {} })));
        const byId: Record<string, ReleaseBundle> = {};
        const ds: Record<string, Dataset> = {};
        const history: Record<string, HistoryPoint[]> = {};
        releases.forEach((r, i) => { byId[r.id] = bundles[i]; ds[r.id] = bundles[i].dataset; history[r.id] = [point(bundles[i], "Initial assessment")]; });
        const keep = get().selectedId;
        const selectedId = releases.some((r) => r.id === keep) ? keep : releases.find((r) => r.id === "2026.42")?.id ?? releases[0]?.id ?? "";
        set({
          phase: "ready", releases, datasets: ds, bundles: byId, history, selectedId, integrations, providers: service.getProviders(integrations),
          lastRunAt: nowIso(), pending: {}, delta: null, tickets: {}, audit: [], dispositions: {}, selectedFindingId: null, drawer: null,
        });
      } catch (e) {
        set({ phase: "error", error: (e as Error).message || "Could not load release data." });
      }
    },

    setView: (view: ViewId) => set({ view }),
    selectRelease(id: string) {
      if (!get().bundles[id]) return;
      set({ selectedId: id, selectedFindingId: null, drawer: null, delta: get().delta?.releaseId === id ? get().delta : null });
    },
    openRelease(id: string, view: ViewId = "release") { a.selectRelease(id); set({ view }); },
    selectFinding: (id: string | null) => set({ selectedFindingId: id }),
    openFinding(findingId: string) { set({ selectedFindingId: findingId, drawer: { kind: "finding", id: findingId } }); },
    /** Open the drawer for an evidence id: the owning finding when there is one, otherwise the evidence record itself. */
    openEvidence(evidenceId: string) {
      const s = get();
      const b = s.bundles[s.selectedId];
      const f = b?.assessment.findings.find((x) => x.evidenceIds.includes(evidenceId));
      if (f) set({ selectedFindingId: f.id, drawer: { kind: "finding", id: f.id } });
      else set({ drawer: { kind: "evidence", id: evidenceId } });
    },
    closeDrawer: () => set({ drawer: null }),
    requestCreate: (findingId: string) => set({ confirmCreate: findingId }),
    cancelCreate: () => set({ confirmCreate: null }),
    requestDismiss: (findingId: string) => set({ dismissDialog: findingId }),
    cancelDismiss: () => set({ dismissDialog: null }),
    dismissOnboarding() { writeOnboarding(); set({ onboardingDismissed: true }); },
    toast,
    dismissToast: (id: number) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

    /** Re-run assess on current data. kind decides copy. Records history and the before -> after delta. */
    async reassess(kind: "reassess" | "recalculate" = "reassess") {
      const s = get();
      const id = s.selectedId;
      const prev = s.bundles[id];
      if (!prev || s.busy) return;
      set({ busy: true });
      try {
        const next = await service.assess({ releaseId: id, dataset: s.datasets[id], config: s.config, dispositions: s.dispositions[id] ?? {} });
        const before = prev.assessment.riskScore, after = next.assessment.riskScore;
        const label = kind === "reassess" ? "Reassessed" : "Recalculated";
        set((cur) => ({
          bundles: { ...cur.bundles, [id]: next }, datasets: { ...cur.datasets, [id]: next.dataset },
          delta: { releaseId: id, before, after, kind }, pending: { ...cur.pending, [id]: [] },
          history: { ...cur.history, [id]: [...(cur.history[id] ?? []), point(next, label)] }, busy: false, lastRunAt: nowIso(),
          audit: [...cur.audit, audit(kind, id, `Risk ${before} -> ${after}; status ${statusText(prev.assessment.status)} -> ${statusText(next.assessment.status)}`)],
          selectedFindingId: cur.selectedFindingId && next.assessment.findings.some((f) => f.id === cur.selectedFindingId) ? cur.selectedFindingId : null,
        }));
        toast(`Risk ${before} -> ${after}${before === after ? " (no change)" : after < before ? " (lower)" : " (higher)"}`, after < before ? "success" : "info");
      } catch (e) {
        set({ busy: false });
        toast(`Reassessment failed: ${(e as Error).message}`, "error");
      }
    },

    /** Re-assess every release with the current config, on the data that was last assessed (keeps pending demo changes pending). */
    async applyConfig(config: RuleConfig) {
      set({ config, busy: true });
      try {
        const s = get();
        const next = await Promise.all(s.releases.map((r) => service.assess({ releaseId: r.id, dataset: s.bundles[r.id]?.dataset, config, dispositions: s.dispositions[r.id] ?? {} })));
        const sel = s.selectedId;
        set((cur) => {
          const bundles = { ...cur.bundles };
          const history = { ...cur.history };
          s.releases.forEach((r, i) => { bundles[r.id] = next[i]; history[r.id] = [...(history[r.id] ?? []), point(next[i], "Rule configuration changed")]; });
          const before = s.bundles[sel]?.assessment.riskScore ?? 0;
          const after = bundles[sel]?.assessment.riskScore ?? 0;
          return {
            bundles, history, busy: false, lastRunAt: nowIso(), delta: { releaseId: sel, before, after, kind: "config" },
            audit: [...cur.audit, audit("rule-config", "all releases", `Freshness ${config.freshnessThresholdDays}d; disabled rules: ${Object.entries(config.enabled).filter(([, v]) => v === false).map(([k]) => k).join(", ") || "none"}`)],
          };
        });
        const b = get().bundles[sel];
        toast(`Rules re-run. ${b ? `Risk ${s.bundles[sel]?.assessment.riskScore} -> ${b.assessment.riskScore}` : ""}`, "info");
      } catch (e) {
        set({ busy: false });
        toast(`Could not re-run rules: ${(e as Error).message}`, "error");
      }
    },

    async demoAction(action: DemoAction, findingId?: string) {
      const s = get();
      const id = s.selectedId;
      if (!service.applyDemoAction || s.busy) return;
      set({ busy: true });
      try {
        const ds = await service.applyDemoAction(s.datasets[id], action);
        const text = describeAction(action);
        set((cur) => ({
          datasets: { ...cur.datasets, [id]: ds }, busy: false,
          pending: { ...cur.pending, [id]: [...(cur.pending[id] ?? []), { text, findingId }] },
          audit: [...cur.audit, audit("demo-action", id, text)],
        }));
        toast(`${text}. Data changed: press Reassess to update the score.`, "info");
      } catch (e) {
        set({ busy: false });
        toast(`Demo action failed: ${(e as Error).message}`, "error");
      }
    },

    async resetDemo() {
      set({ busy: true });
      const keepView = get().view;
      await a.init();
      set({ busy: false, view: keepView });
      toast("Demo reset to its original state.", "info");
    },

    async setDisposition(findingId: string, state: FindingDisposition["state"], reason?: string) {
      const s = get();
      const id = s.selectedId;
      const prev = s.bundles[id];
      if (!prev) return;
      const dispositions = { ...s.dispositions, [id]: { ...(s.dispositions[id] ?? {}), [findingId]: { state, reason } } };
      set({ dispositions, busy: true });
      try {
        const next = await service.assess({ releaseId: id, dataset: prev.dataset, config: s.config, dispositions: dispositions[id] });
        const before = prev.assessment.riskScore, after = next.assessment.riskScore;
        set((cur) => ({
          bundles: { ...cur.bundles, [id]: next }, busy: false, lastRunAt: nowIso(),
          delta: before === after ? cur.delta : { releaseId: id, before, after, kind: state },
          history: { ...cur.history, [id]: [...(cur.history[id] ?? []), point(next, state === "dismissed" ? "Finding dismissed" : state === "reviewed" ? "Finding reviewed" : "Finding reopened")] },
          audit: [...cur.audit, audit(`finding-${state}`, findingId, reason ? `Reason: ${reason}` : `Marked ${state}`)],
        }));
        toast(state === "dismissed" ? `Dismissed ${findingId} with a reason. Risk ${before} -> ${after}.` : state === "reviewed" ? `Marked ${findingId} reviewed.` : `Reopened ${findingId}.`, "success");
      } catch (e) {
        set({ busy: false });
        toast(`Could not update the finding: ${(e as Error).message}`, "error");
      }
    },

    async createIssue(findingId: string) {
      const s = get();
      const id = s.selectedId;
      const b = s.bundles[id];
      set({ confirmCreate: null });
      const item = b && generateRemediationPlan(b.assessment, s.tickets, s.dispositions[id] ?? {}).find((i) => i.findingId === findingId);
      if (!item) { toast("That remediation item no longer exists.", "error"); return; }
      set({ busy: true });
      try {
        const res = await service.createRemediationIssue({ releaseId: id, item, confirmed: true, actor: ACTOR, existingTickets: s.tickets });
        set((cur) => ({ tickets: { ...cur.tickets, ...res.tickets }, audit: [...cur.audit, ...res.audit], busy: false }));
        const demo = service.mode === "demo" && res.result.issueKey ? " (demo ticket, not created in Jira)" : "";
        toast(`${res.result.message}${res.result.created ? demo : ""}`, res.result.created ? "success" : "info");
      } catch (e) {
        set({ busy: false });
        toast(`Could not create the Jira issue: ${(e as Error).message}`, "error");
      }
    },

    setProvider: (provider: ProviderId) => set((s) => ({ detective: { ...s.detective, provider } })),
    queueQuestion: (q: string | null) => set((s) => ({ detective: { ...s.detective, pendingQuestion: q } })),
    selectAnswer: (id: number) => set((s) => ({ detective: { ...s.detective, activeId: id } })),
    async ask(question: string) {
      const q = question.trim();
      const s = get();
      const b = s.bundles[s.selectedId];
      if (!q || !b) return;
      const id = ++detSeq;
      const entry: DetectiveEntry = { id, releaseId: s.selectedId, question: q, provider: s.detective.provider, status: "running", at: nowIso() };
      set((cur) => ({ detective: { ...cur.detective, entries: [entry, ...cur.detective.entries], activeId: id, pendingQuestion: null } }));
      const upd = (p: Partial<DetectiveEntry>) => set((cur) => ({ detective: { ...cur.detective, entries: cur.detective.entries.map((e) => (e.id === id ? { ...e, ...p } : e)) } }));
      try {
        const answer = await service.runDetective({ releaseId: s.selectedId, question: q, provider: s.detective.provider, bundle: b });
        upd({ status: "done", answer });
      } catch (e) {
        upd({ status: "error", error: (e as Error).message || "The investigation failed." });
      }
    },
  };
  return a;
}
export type Actions = ReturnType<typeof createActions>;

interface Ctx { store: Store; actions: Actions; service: TrustLensService }
const StoreCtx = createContext<Ctx | null>(null);

export function StoreProvider({ service, children }: { service: TrustLensService; children: ReactNode }) {
  const ctx = useMemo<Ctx>(() => {
    const store = new Store();
    return { store, actions: createActions(store, service), service };
  }, [service]);
  useEffect(() => { void ctx.actions.init(); }, [ctx]);
  return createElement(StoreCtx.Provider, { value: ctx }, children);
}

function useCtx(): Ctx {
  const c = useContext(StoreCtx);
  if (!c) throw new Error("StoreProvider is missing");
  return c;
}
export const useApp = (): State => { const { store } = useCtx(); return useSyncExternalStore(store.subscribe, store.get, store.get); };
export const useActions = (): Actions => useCtx().actions;
export const useService = (): TrustLensService => useCtx().service;

/** Derived selection helpers. */
export function useSelected() {
  const s = useApp();
  const bundle: ReleaseBundle | undefined = s.bundles[s.selectedId];
  const release = bundle?.dataset.release ?? s.releases.find((r) => r.id === s.selectedId);
  return { s, bundle, release };
}

/** First targets the demo controls can act on, computed with core on the CURRENT demo dataset. */
export function demoTargets(s: State) {
  const ds = s.datasets[s.selectedId];
  if (!ds) return { test: null as null | { action: DemoAction; findingId: string; label: string }, approval: null as null | { action: DemoAction; label: string } };
  const fresh = assess(ds, s.config, s.dispositions[s.selectedId] ?? {});
  const f = fresh.activeFindings.find((x) => x.ruleId === "R3" && actionForFinding(ds, x)?.type === "add-test-evidence");
  const ap = ds.approvals.find((x) => !x.approved);
  return {
    test: f ? { action: actionForFinding(ds, f) as DemoAction, findingId: f.id, label: f.title } : null,
    approval: ap ? { action: { type: "complete-approval", approvalId: ap.id } as DemoAction, label: `${ap.role} approval` } : null,
  };
}
