/** Input validation helpers. Every resolver / Rovo payload passes through these before use. */
import type { FindingDisposition, ProviderId, RuleConfig, Severity } from "../../core";
import { TrustLensError } from "./errors";

export const MAX_QUESTION_LENGTH = 500;
export const ALLOWED_PROVIDERS: readonly ProviderId[] = ["deterministic", "rovo", "forge-llm", "external"];

const DEMO_ID = /^20\d{2}\.\d{1,3}$/;
const LIVE_ID = /^[A-Z][A-Z0-9_]{1,19}:\d{1,12}$/;
const FINDING_ID = /^R\d{1,2}:[A-Za-z0-9_.:\- ]{1,100}$/;

const invalid = (m: string) => new TrustLensError("INVALID_INPUT", m);

export function asObject(v: unknown): Record<string, unknown> {
  if (v === undefined || v === null) return {};
  if (typeof v !== "object" || Array.isArray(v)) throw invalid("Payload must be an object.");
  return v as Record<string, unknown>;
}

/** Release ids: `KEY:versionId` in live mode, `2026.42` style in demo mode. */
export function validateReleaseId(v: unknown): string {
  if (typeof v !== "string") throw invalid("releaseId must be a string.");
  const s = v.trim();
  if (s.length === 0 || s.length > 40 || !(DEMO_ID.test(s) || LIVE_ID.test(s))) throw invalid("releaseId has an invalid format.");
  return s;
}

export function validateFindingId(v: unknown): string {
  if (typeof v !== "string" || v.length > 120 || !FINDING_ID.test(v)) throw invalid("findingId has an invalid format.");
  return v;
}

export function validateQuestion(v: unknown): string {
  if (typeof v !== "string") throw invalid("question must be a string.");
  // eslint-disable-next-line no-control-regex
  const s = v.replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  if (!s) throw invalid("question must not be empty.");
  if (s.length > MAX_QUESTION_LENGTH) throw invalid(`question must be at most ${MAX_QUESTION_LENGTH} characters.`);
  return s;
}

export function validateProvider(v: unknown): ProviderId {
  if (v === undefined || v === null) return "deterministic";
  if (typeof v !== "string" || !(ALLOWED_PROVIDERS as readonly string[]).includes(v)) throw invalid("provider is not allowed.");
  return v as ProviderId;
}

/** `confirmed` must be the boolean `true`. Strings such as "true" are rejected on purpose. */
export function isConfirmed(v: unknown): boolean {
  return v === true;
}

/** Escape a value for use inside a double-quoted JQL string. */
export function jqlString(v: string): string {
  return JSON.stringify(v);
}

/** Jira project key sanity check for values we interpolate into URLs / JQL. */
export function validateProjectKey(v: string): string {
  if (!/^[A-Z][A-Z0-9_]{1,19}$/.test(v)) throw invalid("Invalid project key.");
  return v;
}

export function parseLiveReleaseId(id: string): { projectKey: string; versionId: string } {
  const m = LIVE_ID.exec(id);
  if (!m) throw invalid("releaseId is not a live release id.");
  const [projectKey, versionId] = id.split(":");
  return { projectKey: validateProjectKey(projectKey), versionId };
}

export const isDemoReleaseId = (id: string) => DEMO_ID.test(id);

const SEVERITIES: Severity[] = ["critical", "high", "medium", "low"];

/** Rule configuration sent by the UI (thresholds / weights). Bounded numbers only; unknown keys are dropped. */
export function validateRuleConfig(v: unknown, base: RuleConfig): RuleConfig {
  if (v === undefined || v === null) return base;
  const o = asObject(v);
  const days = o.freshnessThresholdDays === undefined ? base.freshnessThresholdDays : o.freshnessThresholdDays;
  if (typeof days !== "number" || !Number.isFinite(days) || days < 1 || days > 365) throw invalid("freshnessThresholdDays must be a number between 1 and 365.");
  const weights = { ...base.severityWeights };
  if (o.severityWeights !== undefined) {
    const w = asObject(o.severityWeights);
    for (const s of SEVERITIES) {
      if (w[s] === undefined) continue;
      const n = w[s];
      if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || n > 100) throw invalid("severityWeights values must be numbers between 0 and 100.");
      weights[s] = n;
    }
  }
  const enabled: Record<string, boolean> = {};
  if (o.enabled !== undefined) {
    const e = asObject(o.enabled);
    const keys = Object.keys(e);
    if (keys.length > 50) throw invalid("Too many rule toggles.");
    for (const k of keys) {
      const flag = e[k];
      if (!/^R\d{1,2}$/.test(k) || typeof flag !== "boolean") throw invalid("enabled must map rule ids to booleans.");
      enabled[k] = flag;
    }
  }
  return { freshnessThresholdDays: days, severityWeights: weights, enabled };
}

/** Finding dispositions sent by the UI. Bounded count and reason length. */
export function validateDispositions(v: unknown): Record<string, FindingDisposition> {
  if (v === undefined || v === null) return {};
  const o = asObject(v);
  const keys = Object.keys(o);
  if (keys.length > 300) throw invalid("Too many dispositions.");
  const out: Record<string, FindingDisposition> = {};
  for (const k of keys) {
    validateFindingId(k);
    const d = asObject(o[k]);
    if (d.state !== "open" && d.state !== "reviewed" && d.state !== "dismissed") throw invalid("Invalid disposition state.");
    if (d.reason !== undefined && (typeof d.reason !== "string" || d.reason.length > 300)) throw invalid("Disposition reason is too long.");
    out[k] = { state: d.state, ...(d.reason ? { reason: d.reason } : {}) };
  }
  return out;
}
