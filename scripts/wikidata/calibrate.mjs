// Phase 0 calibration: how well do English Wikipedia pageviews predict the
// hand-assigned rarity tiers already in content/packs/*.json?
// Needs Node 20+ (global fetch). No dependencies. Run in GitHub Actions.
import { readdir, readFile, writeFile, mkdir, appendFile } from "node:fs/promises";

const LIMIT = Number(process.env.LIMIT || 0);
const OUT = process.env.OUT_DIR || "calibration-out";
const UA = "rare-air-wikidata/0.1 (https://github.com/Joel-Thomas1411/rare-air; tier calibration)";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJSON(url, tries = 4) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": UA, "Api-User-Agent": UA } });
      if (res.ok) return await res.json();
      if (res.status === 404) return null;
      if (res.status === 429 || res.status >= 500) { await sleep(1000 * 2 ** i); continue; }
      return null;
    } catch { await sleep(1000 * 2 ** i); }
  }
  return null;
}

// Last 12 complete calendar months.
function monthWindow(now = new Date()) {
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0));
  const start = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - 11, 1));
  const f = (d) => d.toISOString().slice(0, 10).replaceAll("-", "");
  return { start: f(start), end: f(end) };
}

// Months with no recorded views are omitted by the API, so pad with zeros.
function medianViews(items) {
  const v = (items || []).map((x) => x.views);
  while (v.length < 12) v.push(0);
  v.sort((a, b) => a - b);
  return (v[5] + v[6]) / 2;
}

async function resolveTitles(labels) {
  const out = new Map();
  for (let i = 0; i < labels.length; i += 50) {
    const batch = labels.slice(i, i + 50);
    const url = "https://en.wikipedia.org/w/api.php?" + new URLSearchParams({
      action: "query", format: "json", formatversion: "2", redirects: "1",
      prop: "pageprops", ppprop: "disambiguation", titles: batch.join("|"),
    });
    const q = (await getJSON(url))?.query ?? {};
    const norm = new Map((q.normalized || []).map((x) => [x.from, x.to]));
    const redir = new Map((q.redirects || []).map((x) => [x.from, x.to]));
    const pages = new Map((q.pages || []).map((p) => [p.title, p]));
    for (const label of batch) {
      let t = norm.get(label) ?? label;
      for (let hop = 0; redir.has(t) && hop < 5; hop++) t = redir.get(t);
      const p = pages.get(t);
      if (!p || p.missing || p.invalid) out.set(label, { status: "missing" });
      else if (p.pageprops && "disambiguation" in p.pageprops) out.set(label, { status: "disambiguation", title: p.title });
      else out.set(label, { status: "ok", title: p.title });
    }
    await sleep(100);
  }
  return out;
}

async function pool(items, size, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: size }, async () => {
    while (i < items.length) { const item = items[i++]; await fn(item); }
  }));
}

const quantile = (sorted, p) => sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(p * (sorted.length - 1) + 0.5))] : NaN;
const fmt = (n) => (Number.isFinite(n) ? Math.round(n).toLocaleString("en-GB") : "–");

// ---- load existing packs -------------------------------------------------
const dir = new URL("../../content/packs/", import.meta.url);
let questions = [];
for (const f of (await readdir(dir)).filter((f) => f.endsWith(".json")).sort()) {
  questions.push(...JSON.parse(await readFile(new URL(f, dir), "utf8")).questions);
}
if (LIMIT > 0) questions = questions.slice(0, LIMIT);

const labels = [...new Set(questions.flatMap((q) => q.answers.map((a) => a.label)))]
  .filter((l) => l.length >= 3 && !/^[\d\W]+$/.test(l) && !l.includes("|"));
console.log(`${questions.length} questions, ${labels.length} distinct labels to resolve`);

const resolved = await resolveTitles(labels);
const { start, end } = monthWindow();
const views = new Map();
const todo = [...new Set([...resolved.values()].filter((r) => r.status === "ok").map((r) => r.title))];
console.log(`${todo.length} articles to fetch pageviews for (${start}–${end})`);
await pool(todo, 6, async (title) => {
  const url = `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/${encodeURIComponent(title.replaceAll(" ", "_"))}/monthly/${start}/${end}`;
  const data = await getJSON(url);
  views.set(title, data ? medianViews(data.items) : null);
});

// ---- analysis ------------------------------------------------------------
const rows = [];
for (const q of questions) {
  for (const a of q.answers) {
    const r = resolved.get(a.label);
    const v = r?.status === "ok" ? views.get(r.title) : null;
    rows.push({ qid: q.id, prompt: q.prompt, label: a.label, tier: a.tier, status: r?.status ?? "skipped", title: r?.title ?? null, views: v ?? null });
  }
}
const usable = rows.filter((r) => r.views !== null);
const L = (v) => Math.log10(v + 1);

const lines = [];
lines.push(`# Tier calibration`, ``,
  `Window: monthly median over ${start}–${end}, English Wikipedia, agent=user. ${questions.length} questions, ${rows.length} answers.`,
  `Answers with a usable article: **${usable.length}** (${Math.round(100 * usable.length / rows.length)}%). `
  + `Disambiguation pages: ${rows.filter((r) => r.status === "disambiguation").length}, no article: ${rows.filter((r) => r.status === "missing").length}.`, ``,
  `## Views by editorial tier`, ``, `| Tier | Answers | Usable | Median views/month | p25 | p75 |`, `|---|---|---|---|---|---|`);
const medians = {};
for (const t of [1, 2, 3, 4]) {
  const all = rows.filter((r) => r.tier === t), u = usable.filter((r) => r.tier === t);
  const s = u.map((r) => r.views).sort((a, b) => a - b);
  medians[t] = quantile(u.map((r) => L(r.views)).sort((a, b) => a - b), 0.5);
  lines.push(`| ${t} | ${all.length} | ${u.length} | ${fmt(quantile(s, 0.5))} | ${fmt(quantile(s, 0.25))} | ${fmt(quantile(s, 0.75))} |`);
}

// Pairwise agreement inside each question.
let conc = 0, disc = 0, topHit = 0, topN = 0;
const byQ = Map.groupBy(usable, (r) => r.qid);
for (const rs of byQ.values()) {
  for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
    const a = rs[i], b = rs[j];
    if (a.tier === b.tier || a.views === b.views) continue;
    ((a.tier < b.tier) === (a.views > b.views)) ? conc++ : disc++;
  }
  if (rs.length >= 3) {
    topN++;
    const best = rs.reduce((m, r) => (r.views > m.views ? r : m));
    if (best.tier === Math.min(...rs.map((r) => r.tier))) topHit++;
  }
}
lines.push(``, `## Does ranking inside a question agree?`, ``,
  `- Pairwise agreement: **${Math.round(100 * conc / Math.max(1, conc + disc))}%** (${conc} agree, ${disc} disagree; 50% = coin flip)`,
  `- Most-viewed answer holds the lowest (most familiar) tier: **${Math.round(100 * topHit / Math.max(1, topN))}%** of ${topN} questions with 3+ usable answers`);

// Absolute cut-offs: midpoints between adjacent tier medians (log scale).
const mono = medians[1] > medians[2] && medians[2] > medians[3] && medians[3] > medians[4];
const cuts = [(medians[1] + medians[2]) / 2, (medians[2] + medians[3]) / 2, (medians[3] + medians[4]) / 2];
const predict = (v) => (L(v) >= cuts[0] ? 1 : L(v) >= cuts[1] ? 2 : L(v) >= cuts[2] ? 3 : 4);
let exact = 0, within1 = 0;
for (const r of usable) { r.pred = predict(r.views); if (r.pred === r.tier) exact++; if (Math.abs(r.pred - r.tier) <= 1) within1++; }
lines.push(``, `## Absolute cut-offs (monthly median views)`, ``,
  mono ? `Tier medians fall steadily from tier 1 to 4, so absolute thresholds are usable.` : `**Warning:** tier medians are not strictly decreasing, so absolute thresholds are weak.`,
  ``, `- Tier 1 ≥ ${fmt(10 ** cuts[0] - 1)}`, `- Tier 2 ≥ ${fmt(10 ** cuts[1] - 1)}`, `- Tier 3 ≥ ${fmt(10 ** cuts[2] - 1)}`, `- Tier 4 below that`, ``,
  `Using those cut-offs reproduces your tier exactly for **${Math.round(100 * exact / usable.length)}%** of usable answers and is within one tier for **${Math.round(100 * within1 / usable.length)}%**.`);

const worst = usable.filter((r) => Math.abs(r.pred - r.tier) >= 2).sort((a, b) => Math.abs(b.pred - b.tier) - Math.abs(a.pred - a.tier) || b.views - a.views).slice(0, 25);
lines.push(``, `## Biggest disagreements (pageviews vs your tier)`, ``, `| Answer | Your tier | Views-implied | Views/month | Question |`, `|---|---|---|---|---|`);
for (const r of worst) lines.push(`| ${r.label} (${r.title}) | ${r.tier} | ${r.pred} | ${fmt(r.views)} | ${r.prompt.slice(0, 60)} |`);

await mkdir(OUT, { recursive: true });
await writeFile(`${OUT}/summary.md`, lines.join("\n") + "\n");
await writeFile(`${OUT}/answers.json`, JSON.stringify(rows, null, 1));
if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, lines.join("\n") + "\n");
console.log(lines.join("\n"));
