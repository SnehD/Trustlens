// Offline manifest validation using the same schema validator the Forge CLI ships (@forge/manifest).
// `forge lint` itself requires `forge login`; this does not. Exit code 1 on any error.
import { validate } from "@forge/manifest";

const r = await validate(false, "manifest.yml");
for (const w of r.warnings ?? []) console.warn(`warning: ${w.message} (line ${w.line})`);
for (const e of r.errors ?? []) console.error(`error: ${e.message} (line ${e.line})`);
console.log(r.success ? "manifest.yml is valid (offline schema validation)" : "manifest.yml is INVALID");
process.exit(r.success ? 0 : 1);
