import { Component, useEffect, useRef, useState, type ErrorInfo, type ReactNode } from "react";
import { STATUS_HELP } from "../../core";
import type { EvidenceStatus, ReleaseStatus, RiskBand, Severity } from "../../core";

/* ---------- formatting ---------- */
export const fmtDate = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }) : "n/a";
export const fmtDateTime = (iso?: string) =>
  iso ? `${new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" })} UTC` : "n/a";
export const fmtClock = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "n/a";
export const statusLabel = (s: ReleaseStatus) => s.replace("_", " ");

/* ---------- icons (inline SVG, 16px grid) ---------- */
const PATHS: Record<string, string> = {
  check: "M3 8.5l3.2 3.2L13 4.8",
  x: "M4 4l8 8M12 4l-8 8",
  alert: "M8 2.5l6 10.5H2L8 2.5zM8 6.8v3M8 11.6v.1",
  block: "M8 2a6 6 0 100 12A6 6 0 008 2zM3.8 3.8l8.4 8.4",
  help: "M6 6.2a2 2 0 113 1.7c-.7.4-1 .8-1 1.5M8 11.7v.1",
  clock: "M8 2.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM8 5v3.2l2 1.3",
  dash: "M3 8h10",
  diamond: "M8 2.5L13.5 8 8 13.5 2.5 8 8 2.5z",
  slash: "M8 2.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM4.1 11.9l7.8-7.8",
  radar: "M8 8l4-4M8 2.5a5.5 5.5 0 105.5 5.5M8 5.2A2.8 2.8 0 1010.8 8",
  release: "M3 3h10v10H3zM3 6.5h10M6.5 3v10",
  graph: "M4 4.5a1.5 1.5 0 100 .01M12 4a1.5 1.5 0 100 .01M8 12a1.5 1.5 0 100 .01M5.3 5.3L7 10.6M10.8 5.3L9 10.6",
  search: "M7 3a4 4 0 100 8 4 4 0 000-8zM10 10l3.5 3.5",
  wrench: "M10.5 2.5a3 3 0 00-2.7 4L2.5 11.8l1.7 1.7 5.3-5.3a3 3 0 004-2.7l-2 1.2-1.7-.5-.5-1.7 1.2-2z",
  ledger: "M3 3h10v10H3zM3 6h10M3 9h10M6.5 6v7",
  gear: "M8 5.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5zM8 1.8v1.6M8 12.6v1.6M1.8 8h1.6M12.6 8h1.6M3.6 3.6l1.1 1.1M11.3 11.3l1.1 1.1M12.4 3.6l-1.1 1.1M4.7 11.3l-1.1 1.1",
  chevron: "M6 3.5L10.5 8 6 12.5",
  up: "M4 10l4-4 4 4",
  down: "M4 6l4 4 4-4",
  info: "M8 2.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM8 7.2v4M8 5v.1",
  bolt: "M9 2L4 9h3.5L7 14l5-7H8.5L9 2z",
  plus: "M8 3v10M3 8h10",
  minus: "M3 8h10",
  fit: "M3 6V3h3M10 3h3v3M13 10v3h-3M6 13H3v-3",
  list: "M5 4h8M5 8h8M5 12h8M2.5 4h.1M2.5 8h.1M2.5 12h.1",
  shield: "M8 2l5 2v4c0 3-2.2 5-5 6-2.8-1-5-3-5-6V4l5-2z",
  ticket: "M2.5 5.5h11v2a1.2 1.2 0 000 2.4v.6h-11v-.6a1.2 1.2 0 000-2.4v-2z",
  eye: "M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8zM8 6.2a1.8 1.8 0 100 3.6 1.8 1.8 0 000-3.6z",
  chat: "M2.5 3.5h11v7h-6l-3 2.5v-2.5h-2z",
};
export function Icon({ name, size = 16, className }: { name: string; size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={PATHS[name] ?? PATHS.dash} />
    </svg>
  );
}

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" role="img" aria-label="TrustLens logo">
      <rect width="32" height="32" rx="8" fill="#101a38" stroke="#243055" />
      <circle cx="15" cy="15" r="8" fill="none" stroke="#4dd4e6" strokeWidth="2.4" />
      <path d="M11.5 15.2l2.6 2.6 4.6-5.2" fill="none" stroke="#2dd4a8" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M21 21l6 6" stroke="#4dd4e6" strokeWidth="2.8" strokeLinecap="round" />
      <circle cx="15" cy="7" r="1.4" fill="#a78bfa" /><circle cx="7" cy="15" r="1.4" fill="#a78bfa" /><circle cx="23" cy="15" r="1.4" fill="#a78bfa" />
    </svg>
  );
}

/* ---------- badges (icon + text; colour is never the only signal) ---------- */
const EV_ICON: Record<EvidenceStatus, string> = { VERIFIED: "check", INFERRED: "diamond", MISSING: "dash", STALE: "clock", FAILED: "x", UNAVAILABLE: "slash" };
export const evidenceIcon = (s: EvidenceStatus) => EV_ICON[s];

export function Tip({ text, children, className }: { text: string; children: ReactNode; className?: string }) {
  return (
    <span className={`tip ${className ?? ""}`} data-tip={text} tabIndex={0} aria-label={typeof children === "string" ? `${children}. ${text}` : text}>
      {children}
    </span>
  );
}

export function EvidenceBadge({ status }: { status: EvidenceStatus }) {
  return (
    <Tip text={STATUS_HELP[status]} className={`ev ev-${status}`}>
      <Icon name={EV_ICON[status]} size={12} />
      <span>{status}</span>
    </Tip>
  );
}

const SEV_PIPS: Record<Severity, number> = { critical: 4, high: 3, medium: 2, low: 1 };
export function SeverityBadge({ severity }: { severity: Severity }) {
  return (
    <span className={`sev sev-${severity}`} aria-label={`Severity ${severity}`}>
      <span className="pips" aria-hidden="true">{[1, 2, 3, 4].map((i) => <i key={i} className={i <= SEV_PIPS[severity] ? "on" : ""} />)}</span>
      {severity}
    </span>
  );
}

const ST_ICON: Record<ReleaseStatus, string> = { READY: "check", REVIEW_REQUIRED: "alert", BLOCKED: "block", UNKNOWN: "help" };
export function StatusBadge({ status, testId, large }: { status: ReleaseStatus; testId?: string; large?: boolean }) {
  return (
    <span className={`status status-${status} ${large ? "lg" : ""}`}>
      <Icon name={ST_ICON[status]} size={large ? 16 : 13} />
      <span data-testid={testId}>{statusLabel(status)}</span>
    </span>
  );
}

export function DataSourceChip({ source }: { source: "DEMO" | "LIVE" }) {
  return <span className={`chip src-${source}`}>{source === "DEMO" ? "DEMO DATA" : "LIVE DATA"}</span>;
}

const BAND_COLOR: Record<RiskBand, string> = { Low: "var(--teal)", Moderate: "var(--cyan)", Elevated: "var(--amber)", High: "var(--orange)", Critical: "var(--red)" };
export const bandColor = (b: RiskBand) => BAND_COLOR[b];

export function Gauge({ score, band, scoreTestId, bandTestId, size = 168 }: { score: number; band: RiskBand; scoreTestId?: string; bandTestId?: string; size?: number }) {
  const r = 64, c = Math.PI * r;
  return (
    <div className="gauge" style={{ width: size }} role="img" aria-label={`Risk score ${score} out of 100, band ${band}`}>
      <svg viewBox="0 0 160 100" width={size} height={size * 0.625} aria-hidden="true">
        <path d="M16 88 A64 64 0 0 1 144 88" fill="none" stroke="var(--line)" strokeWidth="12" strokeLinecap="round" />
        <path d="M16 88 A64 64 0 0 1 144 88" fill="none" stroke={bandColor(band)} strokeWidth="12" strokeLinecap="round" strokeDasharray={`${c * (score / 100)} ${c}`} className="gauge-arc" />
        {[0, 20, 40, 60, 80, 100].map((t) => {
          const ang = Math.PI - (t / 100) * Math.PI;
          return <line key={t} x1={80 + 52 * Math.cos(ang)} y1={88 - 52 * Math.sin(ang)} x2={80 + 56 * Math.cos(ang)} y2={88 - 56 * Math.sin(ang)} stroke="var(--muted)" strokeWidth="1" />;
        })}
      </svg>
      <div className="gauge-read">
        <span className="gauge-num num" data-testid={scoreTestId}>{score}</span>
        <span className="gauge-band" data-testid={bandTestId} style={{ color: bandColor(band) }}>{band}</span>
      </div>
    </div>
  );
}

export function MiniBar({ value, tone = "cyan", label }: { value: number; tone?: string; label?: string }) {
  return (
    <span className="minibar" role="img" aria-label={label ?? `${value}%`}>
      <i style={{ width: `${Math.max(0, Math.min(100, value))}%`, background: `var(--${tone})` }} />
    </span>
  );
}

/* ---------- states ---------- */
export function Loading({ label = "Loading" }: { label?: string }) {
  return (
    <div className="state" role="status" aria-live="polite" data-testid="loading">
      <span className="spinner" aria-hidden="true" />
      <span>{label}...</span>
    </div>
  );
}
export function EmptyState({ title, children, icon = "info", testId = "empty-state" }: { title: string; children?: ReactNode; icon?: string; testId?: string }) {
  return (
    <div className="state empty" data-testid={testId}>
      <Icon name={icon} size={22} />
      <strong>{title}</strong>
      {children && <p>{children}</p>}
    </div>
  );
}
export function ErrorState({ title = "Something went wrong", message, onRetry }: { title?: string; message?: string; onRetry?: () => void }) {
  return (
    <div className="state error" role="alert" data-testid="error-state">
      <Icon name="alert" size={22} />
      <strong>{title}</strong>
      {message && <p>{message}</p>}
      {onRetry && <button className="btn" onClick={onRetry}>Try again</button>}
    </div>
  );
}

export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error("TrustLens view error", error, info.componentStack); }
  componentDidUpdate(prev: { resetKey?: string }) { if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null }); }
  render() {
    if (this.state.error) return <ErrorState title="This view could not be displayed" message={this.state.error.message} onRetry={() => this.setState({ error: null })} />;
    return this.props.children;
  }
}

/* ---------- pager ---------- */
export const PAGE_SIZE = 25;
export function usePaged<T>(items: T[], size = PAGE_SIZE) {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(items.length / size));
  const cur = Math.min(page, pages - 1);
  return { rows: items.slice(cur * size, cur * size + size), page: cur, pages, setPage, total: items.length, size };
}
export function Pager({ p }: { p: { page: number; pages: number; setPage: (n: number) => void; total: number; size: number } }) {
  if (p.pages <= 1) return null;
  return (
    <nav className="pager" aria-label="Pagination">
      <button className="btn sm" disabled={p.page === 0} onClick={() => p.setPage(p.page - 1)}>Previous</button>
      <span className="muted">Page {p.page + 1} of {p.pages} ({p.total} rows)</span>
      <button className="btn sm" disabled={p.page >= p.pages - 1} onClick={() => p.setPage(p.page + 1)}>Next</button>
    </nav>
  );
}

/* ---------- modal behaviour: Esc closes, focus trap-lite, focus restore ---------- */
const modalStack: object[] = [];
export function useModal(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    const token = {};
    modalStack.push(token);
    const prev = document.activeElement as HTMLElement | null;
    const focusables = () => Array.from(el?.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])') ?? []);
    (el?.querySelector<HTMLElement>("[data-autofocus]") ?? focusables()[0] ?? el)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (modalStack[modalStack.length - 1] !== token) return;
      if (e.key === "Escape") { e.stopPropagation(); onClose(); return; }
      if (e.key !== "Tab") return;
      const f = focusables();
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey, true);
    return () => { document.removeEventListener("keydown", onKey, true); modalStack.splice(modalStack.indexOf(token), 1); prev?.focus?.(); };
  }, []);
  return ref;
}

export function Dialog({ title, onClose, children, testId, footer }: { title: string; onClose: () => void; children: ReactNode; testId?: string; footer?: ReactNode }) {
  const ref = useModal(onClose);
  const id = `dlg-${title.replace(/\W+/g, "-")}`;
  return (
    <div className="backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby={id} ref={ref} data-testid={testId} tabIndex={-1}>
        <h2 id={id}>{title}</h2>
        <div className="dialog-body">{children}</div>
        {footer && <div className="dialog-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Toasts({ toasts, onDismiss }: { toasts: { id: number; text: string; tone: string }[]; onDismiss: (id: number) => void }) {
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast-${t.tone}`} data-testid="toast">
          <Icon name={t.tone === "success" ? "check" : t.tone === "error" ? "alert" : "info"} size={14} />
          <span>{t.text}</span>
          <button className="icon-btn" aria-label="Dismiss notification" onClick={() => onDismiss(t.id)}><Icon name="x" size={12} /></button>
        </div>
      ))}
    </div>
  );
}

export function SourceChips({ sources }: { sources: string[] }) {
  return <span className="chips">{sources.map((s) => <span key={s} className="chip src">{s}</span>)}</span>;
}

export function SortHeader<K extends string>({ label, k, sort, onSort }: { label: string; k: K; sort: { key: K; dir: 1 | -1 }; onSort: (k: K) => void }) {
  const active = sort.key === k;
  return (
    <th scope="col" aria-sort={active ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
      <button className="th-btn" onClick={() => onSort(k)}>
        {label}
        <Icon name={active ? (sort.dir === 1 ? "up" : "down") : "dash"} size={11} className={active ? "" : "faint"} />
      </button>
    </th>
  );
}
export function useSort<K extends string>(initial: K, dir: 1 | -1 = 1) {
  const [sort, setSort] = useState<{ key: K; dir: 1 | -1 }>({ key: initial, dir });
  const onSort = (k: K) => setSort((s) => (s.key === k ? { key: k, dir: (s.dir * -1) as 1 | -1 } : { key: k, dir: 1 }));
  return { sort, onSort };
}
