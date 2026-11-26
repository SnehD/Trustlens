/* eslint-disable @typescript-eslint/no-explicit-any -- upstream Atlassian JSON is untyped; it is mapped to core types immediately */
/**
 * Shared HTTP behaviour for all Atlassian adapters: timeout, bounded 429 retry (Retry-After),
 * and mapping of HTTP failures to integration states. Never returns raw upstream bodies.
 */
export type FailureKind = "denied" | "error" | "timeout" | "not-found";

export class AdapterError extends Error {
  constructor(public readonly kind: FailureKind, public readonly status: number | undefined, message: string) {
    super(message);
    this.name = "AdapterError";
  }
}

/** Minimal response shape we rely on (subset of @forge/api Response). */
export interface HttpLike {
  ok: boolean;
  status: number;
  headers: { get(name: string): string | null };
  json(): Promise<any>;
  text(): Promise<string>;
}

export const http = {
  /** Replaceable in tests so retries do not slow the suite. */
  sleep: (ms: number) => new Promise<void>((r) => setTimeout(r, ms)),
};

export interface CallOptions { timeoutMs?: number; maxRetries?: number; maxRetryWaitMs?: number }
const DEFAULTS = { timeoutMs: 8000, maxRetries: 2, maxRetryWaitMs: 5000 };

function retryAfterMs(res: HttpLike, attempt: number, cap: number): number {
  const raw = res.headers.get("retry-after");
  const secs = raw ? Number(raw) : NaN;
  const ms = Number.isFinite(secs) && secs >= 0 ? secs * 1000 : 500 * 2 ** attempt;
  return Math.min(ms, cap);
}

async function withTimeout<T>(p: (signal: AbortSignal) => Promise<T>, ms: number): Promise<T> {
  const ac = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, rej) => {
    timer = setTimeout(() => { ac.abort(); rej(new AdapterError("timeout", undefined, "The request timed out.")); }, ms);
  });
  try { return await Promise.race([p(ac.signal), timeout]); } finally { if (timer) clearTimeout(timer); }
}

/**
 * Performs a request via `send`, retrying only on 429 (bounded), and throws AdapterError for any
 * non-2xx status or network failure. The returned response is always `ok`.
 */
export async function callWithPolicy(send: (signal: AbortSignal) => Promise<HttpLike>, opts: CallOptions = {}): Promise<HttpLike> {
  const o = { ...DEFAULTS, ...opts };
  for (let attempt = 0; ; attempt++) {
    let res: HttpLike;
    try {
      res = await withTimeout(send, o.timeoutMs);
    } catch (e) {
      if (e instanceof AdapterError) throw e;
      throw new AdapterError("error", undefined, "The request could not be completed.");
    }
    if (res.ok) return res;
    if (res.status === 429 && attempt < o.maxRetries) { await http.sleep(retryAfterMs(res, attempt, o.maxRetryWaitMs)); continue; }
    if (res.status === 401 || res.status === 403) throw new AdapterError("denied", res.status, "Permission required.");
    if (res.status === 404) throw new AdapterError("not-found", 404, "Not found.");
    if (res.status === 429) throw new AdapterError("error", 429, "Rate limited after bounded retries.");
    throw new AdapterError("error", res.status, `Upstream error ${res.status}.`);
  }
}

export async function readJson<T = any>(res: HttpLike): Promise<T> {
  try { return (await res.json()) as T; } catch { throw new AdapterError("error", res.status, "Unreadable response."); }
}

/** Map an adapter failure to the core Capabilities vocabulary. */
export function capabilityOf(e: unknown): "denied" | "error" {
  return e instanceof AdapterError && e.kind === "denied" ? "denied" : "error";
}
