/**
 * Error model + sanitizer. Anything that reaches a resolver/Rovo response goes through
 * `toSafeError`, so stack traces, tokens, URLs with query strings and raw upstream bodies
 * never leave the backend. Created by Sneha Dalvi.
 */
export type SafeErrorCode =
  | "INVALID_INPUT" | "NOT_FOUND" | "CONFIRMATION_REQUIRED" | "PERMISSION_REQUIRED"
  | "UNAVAILABLE" | "RATE_LIMITED" | "TIMEOUT" | "INTERNAL";

/** An error whose message is authored by us and therefore safe to show to the user. */
export class TrustLensError extends Error {
  constructor(public readonly code: SafeErrorCode, message: string) {
    super(message);
    this.name = "TrustLensError";
  }
}

export interface SafeError { ok: false; error: { code: SafeErrorCode; message: string } }

const GENERIC: Record<SafeErrorCode, string> = {
  INVALID_INPUT: "The request was not valid.",
  NOT_FOUND: "The requested item was not found.",
  CONFIRMATION_REQUIRED: "Explicit confirmation is required.",
  PERMISSION_REQUIRED: "Permission is required to read this data.",
  UNAVAILABLE: "The source system is unavailable.",
  RATE_LIMITED: "The source system is rate limiting requests. Try again shortly.",
  TIMEOUT: "The source system did not respond in time.",
  INTERNAL: "Something went wrong. The incident was logged without sensitive data.",
};

const SECRET_PATTERNS: RegExp[] = [
  /Bearer\s+[A-Za-z0-9._~+/=-]{8,}/gi,
  /(authorization|token|api[_-]?key|secret|password)\s*[:=]\s*\S+/gi,
  /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}/g,
  /AT[A-Z0-9]{2}[A-Za-z0-9_=-]{20,}/g,
];

/** Strip anything secret-looking and cap the length. Used for logs. */
export function redact(text: string, max = 300): string {
  let out = String(text);
  for (const re of SECRET_PATTERNS) out = out.replace(re, "[REDACTED]");
  return out.length > max ? `${out.slice(0, max)}...` : out;
}

/** Converts any thrown value into a response that is safe to return to the browser or Rovo. */
export function toSafeError(e: unknown): SafeError {
  if (e instanceof TrustLensError) return { ok: false, error: { code: e.code, message: e.message || GENERIC[e.code] } };
  return { ok: false, error: { code: "INTERNAL", message: GENERIC.INTERNAL } };
}

/** Structured, redacted server-side log line (no payload bodies, no tokens). */
export function logError(where: string, e: unknown): void {
  const name = e instanceof Error ? e.name : typeof e;
  const msg = e instanceof Error ? redact(e.message) : "non-error thrown";
  console.error(JSON.stringify({ app: "trustlens", level: "error", where, name, msg }));
}
