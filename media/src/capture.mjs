// Records the REAL TrustLens app (demo mode) following media/voiceover/timeline.json.
// Usage:  node media/src/capture.mjs            (real-time recording -> media/video/raw/*.webm + capture.json)
//         FAST=1 node media/src/capture.mjs     (dry run: executes every action quickly, no recording)
// Requires the built app served at http://localhost:4173 (npx vite build && npx vite preview --port 4173).
import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const FAST = process.env.FAST === "1";
const APP = "http://localhost:4173/?present=1";
const CARDS = pathToFileURL(path.join(ROOT, "media", "src", "scenes", "cards.html")).href;
const timeline = JSON.parse(fs.readFileSync(path.join(ROOT, "media", "voiceover", "timeline.json"), "utf8"));
const PREROLL = 3.0; // seconds of branded title sting before narration starts
const RAW = path.join(ROOT, "media", "video", "raw");
fs.mkdirSync(RAW, { recursive: true });
for (const f of fs.readdirSync(RAW)) fs.rmSync(path.join(RAW, f), { force: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, FAST ? Math.min(ms, 40) : ms));

const browser = await chromium.launch({ args: ["--force-device-scale-factor=1", "--hide-scrollbars"] });
const context = await browser.newContext({
  viewport: { width: 1920, height: 1080 },
  deviceScaleFactor: 1,
  ...(FAST ? {} : { recordVideo: { dir: RAW, size: { width: 1920, height: 1080 } } }),
});
await context.addInitScript(() => {
  const mk = () => {
    if (document.getElementById("__cur") || !document.body) return;
    const s = document.createElement("style");
    s.textContent = `#__cur{position:fixed;left:0;top:0;width:26px;height:26px;margin:-4px 0 0 -4px;z-index:2147483647;pointer-events:none;transition:transform .02s linear}
      #__cur svg{filter:drop-shadow(0 2px 3px rgba(0,0,0,.6))}
      .__rip{position:fixed;z-index:2147483646;pointer-events:none;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;border:3px solid #22d3ee;animation:__r .55s ease-out forwards}
      @keyframes __r{to{transform:scale(4);opacity:0}}`;
    document.head.appendChild(s);
    const c = document.createElement("div"); c.id = "__cur";
    c.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24"><path d="M3 2l7.5 19 2.6-7.8L21 10.6z" fill="#fff" stroke="#0b1020" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    document.body.appendChild(c);
    window.addEventListener("mousemove", (e) => { c.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; }, true);
    window.addEventListener("mousedown", (e) => { const r = document.createElement("div"); r.className = "__rip"; r.style.left = e.clientX + "px"; r.style.top = e.clientY + "px"; document.body.appendChild(r); setTimeout(() => r.remove(), 700); }, true);
  };
  document.addEventListener("DOMContentLoaded", mk); window.addEventListener("load", mk);
});
const tRec0 = Date.now();
const page = await context.newPage();
const tid = (id) => page.getByTestId(id);
let mx = 960, my = 540;

async function moveTo(target, { steps = 22, dx = 0, dy = 0 } = {}) {
  const loc = typeof target === "string" ? tid(target) : target;
  try {
    await loc.first().scrollIntoViewIfNeeded({ timeout: 2000 });
    const b = await loc.first().boundingBox();
    if (!b) return false;
    const x = b.x + b.width / 2 + dx, y = b.y + b.height / 2 + dy;
    await page.mouse.move(x, y, { steps: FAST ? 2 : steps }); mx = x; my = y;
    return true;
  } catch { return false; }
}
async function click(target, opts) {
  if (await moveTo(target, opts)) { await sleep(180); const L = (typeof target === "string" ? tid(target) : target).first(); try { await L.click({ timeout: 3000 }); } catch { await L.dispatchEvent("click"); } return true; }
  return false;
}
const exists = async (id) => (await tid(id).count()) > 0;
async function wheel(total, ms, x = 1100, y = 700) {
  await page.mouse.move(x, y); const n = FAST ? 2 : Math.max(4, Math.round(ms / 90));
  for (let i = 0; i < n; i++) { await page.mouse.wheel(0, total / n); await sleep(ms / n); }
}
async function scrollTop() { await page.evaluate(() => { document.querySelectorAll("*").forEach((e) => { if (e.scrollTop) e.scrollTop = 0; }); window.scrollTo(0, 0); }); }
async function toApp() {
  await page.goto(APP, { waitUntil: "load" });
  await tid("nav-radar").waitFor({ timeout: 10000 });
  if (await exists("onboarding-dismiss")) await tid("onboarding-dismiss").click();
}
async function quickResolve(id) {
  if (!(await exists(`finding-row-${id}`))) return;
  await moveTo(`finding-row-${id}`, { steps: 6 });
  await tid(`finding-row-${id}`).click({ timeout: 2000 }).catch(() => {});
  await sleep(160);
  if (await exists("drawer-resolve")) await tid("drawer-resolve").click({ timeout: 1500 }).catch(() => {});
  await sleep(120); await page.keyboard.press("Escape"); await sleep(120);
}
async function drawerClose() { if (await exists("drawer-close")) { await click("drawer-close", { steps: 12 }); await sleep(250); } }
async function openFinding(id) { await click(`finding-row-${id}`, { steps: 14 }); await tid("evidence-drawer").waitFor({ timeout: 4000 }).catch(() => {}); }

const A = {
  async "hook-green"() { await page.evaluate(() => window.tl.phase("green")); },
  async "hook-reveal"() { await page.evaluate(() => window.tl.phase("reveal")); },
  async "hook-sources"() { await page.evaluate(() => window.tl.phase("sources")); },
  async "intro-title"() {
    await page.evaluate(() => { window.tl.phase("idle"); window.tl.scene("title"); });
    await sleep(4300); await toApp(); await moveTo("kpis", { steps: 30 });
  },
  async "intro-radar"() {
    await moveTo("kpi-avg-risk", { steps: 30 }); await sleep(900);
    await moveTo("kpi-coverage", { steps: 24 }); await sleep(900);
    await moveTo("release-table", { steps: 30 });
    await moveTo("release-row-2026.41", { steps: 20 }); await sleep(700);
    await moveTo("release-row-2026.42", { steps: 16 });
  },
  async "risky-open"() {
    if (!(await click("release-row-2026.42"))) await click("nav-release");
    if (!(await exists("status-badge"))) await click("nav-release");
    await tid("status-badge").waitFor({ timeout: 5000 });
    await sleep(800); await moveTo("ci-passed-strip", { steps: 20 }); await sleep(900);
    await moveTo("risk-score", { steps: 20 }); await sleep(600); await moveTo("status-badge", { steps: 16 });
  },
  async "risky-findings"() { await moveTo("status-reasons", { steps: 20 }); await sleep(1200); await wheel(560, 3200); },
  async "drawer-open"() { await openFinding("R4:SF-9"); await sleep(2200); await wheel(280, 1800, 1500, 650); },
  async "findings-scroll-a"() { await drawerClose(); await wheel(260, 4800, 700, 760); },
  async "findings-scroll-b"() { await wheel(380, 4500, 700, 760); },
  async "drawer-labels"() { await openFinding("R8:INC-118"); await sleep(2500); },
  async "status-vs-score"() { await drawerClose(); await scrollTop(); await sleep(400); await moveTo("status-badge", { steps: 20 }); await sleep(1500); await moveTo("status-reasons", { steps: 18 }); },
  async "score-breakdown"() { await page.mouse.move(1620, 520, { steps: FAST ? 2 : 30 }); await sleep(2500); await page.mouse.move(1620, 600, { steps: FAST ? 2 : 20 }); },
  async "graph-open"() { await click("nav-graph"); await click("graph-fit"); await tid("graph-canvas").waitFor({ timeout: 5000 }); await sleep(1500); },
  async "graph-chain"() {
    await moveTo("graph-canvas", { steps: 24 }); await sleep(600);
    if (await exists("graph-details-toggle")) await click("graph-details-toggle"); await sleep(1500);
    await moveTo("graph-node-issue:PAY-101", { steps: 24 }); await sleep(700); await moveTo("graph-node-pr:PR-83", { steps: 24 });
  },
  async "graph-path"() { await click("graph-node-issue:AUTH-77"); await sleep(800); await click("graph-highlight-path"); await sleep(1200); await moveTo("graph-path", { steps: 20 }); },
  async "graph-gaps"() {
    if (await exists("graph-details-toggle")) { /* keep details visible */ }
    await moveTo("graph-gaps", { steps: 24 }); await sleep(1500); await wheel(300, 2500, 1000, 800);
  },
  async "graph-node"() { await scrollTop(); await click("graph-node-sec:SF-9"); await sleep(1200); await moveTo("graph-detail", { steps: 20 }); },
  async "graph-list"() { await click("graph-fallback-toggle"); await sleep(3500); await click("graph-fallback-toggle"); },
  async "det-open"() { await click("nav-detective"); await sleep(800); },
  async "det-type"() {
    await click("detective-input", { steps: 18 }); if (!FAST) await page.keyboard.type("Why is this release risky?", { delay: 65 }); else await page.keyboard.type("Why is this release risky?");
  },
  async "det-answer"() { await click("detective-ask"); await tid("detective-answer").waitFor({ timeout: 6000 }); await sleep(900); await moveTo("answer-direct", { steps: 22 }); },
  async "det-confidence"() { await moveTo("answer-confidence", { steps: 22 }); await sleep(2000); await wheel(320, 4200, 1000, 700); },
  async "det-actions"() { await wheel(360, 2400, 1000, 700); },
  async "det-providers"() {
    await scrollTop(); await sleep(300);
    if (await exists("provider-rovo")) { await moveTo("provider-rovo", { steps: 24 }); await sleep(1800); }
    if (await exists("provider-forge-llm")) { await moveTo("provider-forge-llm", { steps: 16 }); await sleep(1800); }
    await moveTo("provider-fallback-note", { steps: 16 });
  },
  async "det-boundary"() { await moveTo("detective-answer", { steps: 24 }); },
  async "rem-open"() { await click("nav-remediation"); await tid("remediation-table").waitFor({ timeout: 5000 }); await sleep(1500); await moveTo("remediation-row-R4:SF-9", { steps: 24 }); },
  async "rem-create"() {
    await click("remediation-create-R3:PR-81", { steps: 16 }); await tid("confirm-create").waitFor({ timeout: 3000 }); await sleep(1100);
    await click("confirm-create", { steps: 10 }); await sleep(900);
    await click("remediation-create-R3:PR-81", { steps: 10 }); await sleep(700); if (await exists("confirm-create")) await click("confirm-create", { steps: 8 });
  },
  async "fix-test"() { await click("nav-release"); await tid("status-badge").waitFor(); await click("demo-add-test"); await sleep(700); await moveTo("pending-banner", { steps: 16 }); },
  async "fix-more"() {
    for (const id of ["R2:PR-83", "R5:DEP-1"]) await quickResolve(id);
    await click("demo-complete-approval", { steps: 14 });
  },
  async "reassess"() { await scrollTop(); await click("demo-reassess"); await tid("score-delta").waitFor({ timeout: 4000 }).catch(() => {}); await sleep(900); await moveTo("score-delta", { steps: 20 }); },
  async "fix-rest"() {
    for (const id of ["R4:SF-9", "R4:SEC-142", "R6:payment-service", "R8:INC-118", "R1:PAY-106", "R10:DOC-RB-OLD"]) await quickResolve(id);
    await scrollTop(); await sleep(200);
    await click("demo-reassess", { steps: 14 }); await sleep(1200); await moveTo("status-badge", { steps: 14 });
  },
  async "ready-release"() { await tid("release-select").selectOption("2026.41"); await sleep(1200); await moveTo("status-badge", { steps: 24 }); },
  async "ledger-open"() { await click("nav-ledger"); await tid("ledger-counts").waitFor({ timeout: 5000 }); await sleep(800); },
  async "ledger-statuses"() {
    await tid("release-select").selectOption("2026.42").catch(() => {});
    for (const s of ["VERIFIED", "INFERRED", "MISSING", "STALE", "FAILED"]) { await moveTo(`ledger-count-${s}`, { steps: 14 }); await sleep(600); }
  },
  async "ledger-tooltip"() { await moveTo("ledger-count-INFERRED", { steps: 16 }); await sleep(2000); await moveTo("ledger-coverage", { steps: 20 }); },
  async "ledger-close"() { await moveTo("ledger-table", { steps: 24 }); },
  async "closing-card"() {
    await page.evaluate(() => { const o = document.createElement("div"); o.style.cssText = "position:fixed;inset:0;background:#0b1020;opacity:0;transition:opacity .6s;z-index:2147483647"; document.body.appendChild(o); requestAnimationFrame(() => (o.style.opacity = 1)); });
    await sleep(700); await page.goto(CARDS + "?scene=none", { waitUntil: "load" }); await sleep(150); await page.evaluate(() => window.tl.scene("closing"));
  },
  async "closing-credit"() { /* credit is part of the closing card */ },
};

// --- run ---
await page.goto(CARDS + "?scene=none", { waitUntil: "load" });
await sleep(200);
await page.evaluate(() => window.tl.scene("title"));
const tTitleShown = Date.now();
await sleep(PREROLL * 1000 - 500);
await page.evaluate(() => { window.tl.phase("idle"); window.tl.scene("hook"); });
await sleep(500);
const T0 = Date.now(); // narration timeline zero
const log = [];
for (const ln of timeline.lines) {
  const wait = T0 + ln.start * 1000 - Date.now();
  if (!FAST && wait > 0) await sleep(wait);
  const t = Date.now();
  try { if (!A[ln.action]) throw new Error("no action " + ln.action); await A[ln.action](); }
  catch (e) { log.push({ id: ln.id, action: ln.action, error: String(e).split("\n")[0] }); console.log("ACTION ERROR", ln.id, ln.action, String(e).split("\n")[0]); }
  const drift = (Date.now() - T0) / 1000 - ln.start;
  log.push({ id: ln.id, took: (Date.now() - t) / 1000, late_start: +((t - T0) / 1000 - ln.start).toFixed(2), drift_after: +drift.toFixed(2) });
}
const endWait = T0 + (timeline.total + 0.5) * 1000 - Date.now();
if (!FAST && endWait > 0) await sleep(endWait);
const tEnd = Date.now();
await context.close();
await browser.close();
const out = { fast: FAST, narration_offset_seconds: +((T0 - tRec0) / 1000).toFixed(3), video_seconds_estimate: +((tEnd - tRec0) / 1000).toFixed(3), preroll: PREROLL, log };
if (!FAST) {
  const f = fs.readdirSync(RAW).find((x) => x.endsWith(".webm"));
  out.video = f; fs.writeFileSync(path.join(ROOT, "media", "video", "capture.json"), JSON.stringify(out, null, 1));
}
const errs = log.filter((l) => l.error);
console.log(JSON.stringify({ offset: out.narration_offset_seconds, est: out.video_seconds_estimate, errors: errs.length, worstLateStart: Math.max(...log.filter((l) => l.late_start !== undefined).map((l) => l.late_start)) }));
