// ============================================================================
// suite.ts — one presentable HTML page of the latest run per demo adapter.
// Built for waking-up demos: open results/suite.html and talk through scores.
// ============================================================================
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { resultsRoot } from "./paths.ts";

const DEMOS = ["pizza", "receptionist", "dental", "form", "brief", "snowy"] as const;

function latestRun(adapter: string): { runId: string; label: string; dir: string } | null {
  const root = join(resultsRoot(), adapter);
  if (!existsSync(root)) return null;
  const dirs = readdirSync(root).filter((d) => existsSync(join(root, d, "summary.json")));
  if (!dirs.length) return null;
  // Folder names sort by label, so "smoke-v16" would hide a later "retail-v2".
  dirs.sort((a, b) => stamp(root, a).localeCompare(stamp(root, b)));
  const runId = dirs.at(-1)!;
  const summary = JSON.parse(readFileSync(join(root, runId, "summary.json"), "utf8"));
  return { runId, label: summary.run ?? runId, dir: join(root, runId) };
}

function stamp(root: string, runId: string): string {
  const runPath = join(root, runId, "run.json");
  if (!existsSync(runPath)) return runId;
  try {
    const run = JSON.parse(readFileSync(runPath, "utf8"));
    return String(run.timestamp ?? runId);
  } catch {
    return runId;
  }
}

function esc(s: unknown): string {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function buildSuiteHtml(): { path: string; rows: number } {
  const rows: string[] = [];
  for (const adapter of DEMOS) {
    const latest = latestRun(adapter);
    if (!latest) {
      rows.push(`<tr><td class="mono">${adapter}</td><td colspan="4" class="dim">no runs yet — npm run smoke</td></tr>`);
      continue;
    }
    const s = JSON.parse(readFileSync(join(latest.dir, "summary.json"), "utf8"));
    const gate = s.gate === "pass" ? "pass" : "fail";
    const mean = Math.round((s.meanComposite ?? 0) * 100);
    const top = (s.cases ?? [])
      .flatMap((c: { top?: string[] }) => c.top ?? [])
      .slice(0, 2)
      .join(" · ") || "—";
    const rel = `${adapter}/${latest.runId}/report.html`;
    rows.push(`<tr>
      <td class="mono">${esc(adapter)}</td>
      <td><a href="${esc(rel)}">${esc(latest.label)}</a></td>
      <td><span class="pill ${gate}">${gate}</span></td>
      <td class="num">${mean}%</td>
      <td class="dim">${esc(top)}</td>
    </tr>`);
  }

  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>agent-eval suite</title>
<style>
  :root{--bg:#f3f5f6;--ink:#1a2228;--dim:#6b7780;--ok:#2f8f57;--bad:#cf4b3f;--line:#e2e6e8;--card:#fff}
  body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 "IBM Plex Sans",system-ui,sans-serif}
  .wrap{max-width:920px;margin:0 auto;padding:28px 18px 64px}
  h1{font-size:26px;margin:0 0 6px} .sub{color:var(--dim);margin:0 0 22px}
  table{width:100%;border-collapse:collapse;background:var(--card);border:1px solid var(--line);border-radius:14px;overflow:hidden}
  th,td{padding:12px 14px;text-align:left;border-bottom:1px solid var(--line);vertical-align:top}
  th{font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--dim);background:#fafbfc}
  tr:last-child td{border-bottom:0} .mono{font-family:ui-monospace,monospace;font-size:13px}
  .num{font-variant-numeric:tabular-nums;font-weight:600} .dim{color:var(--dim);font-size:13px}
  .pill{font-size:12px;font-weight:600;padding:3px 10px;border-radius:999px}
  .pill.pass{background:#e7f4ec;color:var(--ok)} .pill.fail{background:#fbe9e7;color:var(--bad)}
  a{color:#0f7d70}
</style></head><body><div class="wrap">
  <h1>agent-eval suite</h1>
  <p class="sub">Latest free mock run per demo adapter. Open a report link to walk the trace.</p>
  <table>
    <thead><tr><th>Adapter</th><th>Run</th><th>Gate</th><th>Mean</th><th>Top misses</th></tr></thead>
    <tbody>${rows.join("\n")}</tbody>
  </table>
</div></body></html>`;

  mkdirSync(resultsRoot(), { recursive: true });
  const path = join(resultsRoot(), "suite.html");
  writeFileSync(path, html);
  return { path, rows: DEMOS.length };
}
