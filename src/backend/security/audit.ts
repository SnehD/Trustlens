/**
 * Audit logger. Write operations are recorded (a) in a structured log line and (b) persisted on the
 * created Jira issue as the entity property `trustlens.remediation` (see adapters/jira).
 * No secrets or free-text user content are logged.
 */
import type { AuditEntry } from "../../core";
import { redact } from "./errors";

export function makeAudit(actor: string, action: string, target: string, detail: string, now = new Date().toISOString()): AuditEntry {
  return { at: now, actor: actor || "unknown", action, target, detail: redact(detail, 200) };
}

export function logAudit(entry: AuditEntry): void {
  console.log(JSON.stringify({ app: "trustlens", level: "audit", ...entry }));
}
