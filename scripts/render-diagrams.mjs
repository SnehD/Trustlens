// Renders docs/diagrams/*.mmd to PNG using the locally installed `mermaid` dev dependency (no network, no CDN).
// Usage: npm run diagrams
import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(root, "docs", "diagrams");
const mermaidJs = fs.readFileSync(path.join(root, "node_modules", "mermaid", "dist", "mermaid.min.js"), "utf8");
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1800, height: 1200 }, deviceScaleFactor: 2 });
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".mmd"))) {
  await page.setContent(`<!doctype html><body style="margin:0;background:#0b1020"><div id="g" style="padding:32px;display:inline-block"></div></body>`);
  await page.addScriptTag({ content: mermaidJs });
  await page.evaluate(async (c) => {
    window.mermaid.initialize({ startOnLoad: false, theme: "dark", themeVariables: { fontFamily: "Segoe UI, sans-serif", lineColor: "#93a3c0" }, flowchart: { htmlLabels: true, curve: "basis" } });
    const { svg } = await window.mermaid.render("d", c);
    document.getElementById("g").innerHTML = svg;
  }, fs.readFileSync(path.join(dir, f), "utf8"));
  await (await page.$("#g")).screenshot({ path: path.join(dir, f.replace(".mmd", ".png")) });
  console.log("rendered", f);
}
await browser.close();
