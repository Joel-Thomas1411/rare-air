// scripts/wikidata/generate.mjs
// Builds content/packs/rare-air-wikidata.json from scripts/wikidata/templates.mjs.
//
//   Wikidata SPARQL   -> the answer lists (sparql templates)
//   Wikidata entities -> proper labels, alternative names, English Wikipedia article titles
//   Wikipedia API     -> redirects (extra accepted spellings), article lookup for fixed lists
//   Pageviews API     -> how well known each answer is (median monthly views, last 12 months)
//
// Tiers (100 / 250 / 500 / 1000) come from pageview rank inside each question (quartiles):
// most viewed = 100, least viewed = 1000. Templates with tiers:"manual" keep their hand tiers.
// If a template fails, the PREVIOUS version of that question is kept - nothing is ever dropped.
//
// Everything fetched is cached in scripts/wikidata/data-cache.json so re-runs are fast.
// Env: ONLY=id1,id2   REFRESH=1 (ignore cache)   DRY=1 (do not write the pack)
//      PACK_PATH / CACHE_PATH / REPORT_PATH to override file locations.
// Needs Node 20+ (global fetch). No dependencies.

import fs from "node:fs";
import path from "node:path";
import { templates } from "./templates.mjs";

const PACK_PATH = process.env.PACK_PATH || "content/packs/rare-air-wikidata.json";
const CACHE_PATH = process.env.CACHE_PATH || "scripts/wikidata/data-cache.json";
const REPORT_PATH = process.env.REPORT_PATH || "scripts/wikidata/report.md";
const ONLY = (process.env.ONLY || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
const REFRESH = process.env.REFRESH === "1";
const DRY = process.env.DRY === "1";
// Header values must be plain ASCII/Latin-1 or fetch throws. Keep this ASCII.
const UA = "rare-air-wikidata/1.0 (https://github.com/Joel-Thomas1411/rare-air; pack generator)";
const TIERS = [100, 250, 500, 1000];

// ---------------------------------------------------------------- helpers
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clean = (s) => String(s ?? "").replace(/\u3010[^\u3011]*\u3011/g, "").replace(/\s+/g, " ").trim();
const slug = (s) => clean(s).toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
// same idea as normalize() in src/answers.js: case, accents and punctuation do not matter
const norm = (s) => String(s ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, "");

let lastErr = "";
// Returns parsed JSON, null for 404, undefined for any other failure (details in lastErr).
async function getJSON(url, { tries = 4, headers = {}, timeoutMs = 40000 } = {}) {
  for (let i = 0; i < tries; i++) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { headers: { "User-Agent": UA, "Api-User-Agent": UA, ...headers }, signal: ctl.signal });
      clearTimeout(timer);
      if (res.ok) return await res.json();
      if (res.status === 404) return null;
      lastErr = `HTTP ${res.status}: ${(await res.text()).slice(0, 200).replace(/\s+/g, " ")}`;
      if (res.status === 429 || res.status >= 500) { await sleep(2000 * 2 ** i); continue; }
      return undefined;
    } catch (e) {
      clearTimeout(timer);
      lastErr = String(e?.message || e);
      await sleep(2000 * 2 ** i);
    }
  }
  return undefined;
}

async function pool(items, size, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: size }, async () => { while (i < items.length) await fn(items[i++]); }));
}

function monthWindow(now = new Date()) {
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0)); // last day of previous month
  const start = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - 11, 1));
  const f = (d) => d.toISOString().slice(0, 10).replaceAll("-", "");
  return { start: f(start), end: f(end) };
}
const { start: PV_START, end: PV_END } = monthWindow();

// Months with no views are omitted by the API, so pad with zeros before taking the median.
function medianViews(items) {
  const v = (items || []).map((x) => x.views);
  while (v.length < 12) v.push(0);
  v.sort((a, b) => a - b);
  return (v[5] + v[6]) / 2;
}

// Wikidata often labels countries by their formal name. Use the everyday name, keep the formal one as an alias.
const LABEL_FIXES = {
  "Kingdom of Denmark": "Denmark", "Kingdom of the Netherlands": "Netherlands", "Kingdom of Spain": "Spain",
  "Kingdom of Sweden": "Sweden", "Kingdom of Norway": "Norway", "Kingdom of Belgium": "Belgium",
  "The Gambia": "Gambia", "Republic of the Congo": "Congo", "Democratic Republic of the Congo": "DR Congo",
  "Republic of Ireland": "Ireland", "United States of America": "United States",
  "United Kingdom of Great Britain and Northern Ireland": "United Kingdom", "Russian Federation": "Russia",
  "Republic of Korea": "South Korea", "Democratic People's Republic of Korea": "North Korea",
  "Czechia": "Czech Republic", "Swaziland": "Eswatini", "State of Palestine": "Palestine",
  "Commonwealth of Australia": "Australia", "Republic of India": "India", "People's Republic of China": "China",
  "Kingdom of Thailand": "Thailand", "Kingdom of Morocco": "Morocco", "Kingdom of Jordan": "Jordan",
  "Kingdom of Cambodia": "Cambodia", "Kingdom of Bhutan": "Bhutan", "Kingdom of Bahrain": "Bahrain",
  "Kingdom of Saudi Arabia": "Saudi Arabia", "Kingdom of Lesotho": "Lesotho", "Kingdom of Eswatini": "Eswatini",
};

// Which kind of Wikidata entity a name probably means, by template category.
const PREFER = {
  MUSIC: /band|singer|rapper|musician|duo|group|songwriter|artist|vocal/i,
  MOVIES: /director|filmmaker|film|studio|company|producer|animation/i,
  SPORTS: /award|prize|trophy|league|association|basketball|football|soccer/i,
  GAMES: /series|franchise|video game|game/i,
};

// ---------------------------------------------------------------- cache
const emptyCache = () => ({ entities: {}, sparql: {}, ent: {}, titles: {}, views: {}, redirects: {} });
let cache = emptyCache();
if (!REFRESH && fs.existsSync(CACHE_PATH)) {
  try { cache = { ...emptyCache(), ...JSON.parse(fs.readFileSync(CACHE_PATH, "utf8")) }; } catch { /* start fresh */ }
}
function saveCache() {
  fs.mkdirSync(path.dirname(CACHE_PATH), { recursive: true });
  fs.writeFileSync(CACHE_PATH, JSON.stringify(cache));
}

// ---------------------------------------------------------------- Wikidata / Wikipedia
async function resolveEntity(term, t) {
  if (/^Q\d+$/.test(term)) return { id: term, note: "given directly" };
  const key = `${term}|${t.category}`;
  if (cache.entities[key]) return cache.entities[key];
  const url = "https://www.wikidata.org/w/api.php?" + new URLSearchParams({
    action: "wbsearchentities", search: term, language: "en", uselang: "en", type: "item", limit: "8", format: "json",
  });
  const data = await getJSON(url);
  const hits = data?.search || [];
  if (!hits.length) throw new Error(`No Wikidata match for "${term}" (${lastErr || "no results"})`);
  const pref = PREFER[t.category];
  const pick = (pref && hits.find((h) => pref.test(h.description || ""))) || hits[0];
  const r = { id: pick.id, note: `${pick.label} - ${pick.description || "no description"}` };
  cache.entities[key] = r;
  return r;
}

async function sparqlIds(query, cacheKey) {
  if (cache.sparql[cacheKey]) return cache.sparql[cacheKey];
  const q = /\bLIMIT\b/i.test(query) ? query : query + " LIMIT 1000";
  const url = "https://query.wikidata.org/sparql?" + new URLSearchParams({ query: q, format: "json" });
  const data = await getJSON(url, { tries: 3, headers: { Accept: "application/sparql-results+json" }, timeoutMs: 80000 });
  if (!data) throw new Error(`SPARQL failed (${lastErr || "no response"})`);
  const ids = [...new Set(data.results.bindings.map((b) => b.item.value.split("/").pop()))];
  cache.sparql[cacheKey] = ids;
  await sleep(1500); // be polite to the query service
  return ids;
}

async function fetchEntities(ids) {
  // Entries cached without a label are fetched again (older runs skipped items that only had a British-English label).
  const need = ids.filter((id) => !cache.ent[id]?.label);
  for (let i = 0; i < need.length; i += 50) {
    const batch = need.slice(i, i + 50);
    const url = "https://www.wikidata.org/w/api.php?" + new URLSearchParams({
      action: "wbgetentities", ids: batch.join("|"), props: "labels|aliases|sitelinks", languages: "en|en-gb|en-ca",
      sitefilter: "enwiki", format: "json", formatversion: "2",
    });
    const data = await getJSON(url);
    if (!data?.entities) continue;
    for (const id of batch) {
      const e = data.entities[id];
      if (!e) continue;
      const title = e.sitelinks?.enwiki?.title || null;
      // Many items have no plain "en" label (only en-gb/en-ca). Fall back to those, then to the Wikipedia title.
      let label = clean(e.labels?.en?.value || e.labels?.["en-gb"]?.value || e.labels?.["en-ca"]?.value);
      let fallback = false;
      if (!label && title) { label = clean(title.replace(/\s*\([^)]*\)\s*$/, "")); fallback = true; }
      const aliases = ["en", "en-gb", "en-ca"].flatMap((l) => (e.aliases?.[l] || []).map((a) => clean(a.value)));
      cache.ent[id] = { label, aliases: [...new Set(aliases)], title, fallback };
    }
  }
  return ids.map((id) => [id, cache.ent[id]]);
}

// For fixed lists: find the English Wikipedia article for each label (following redirects).
async function resolveTitles(labels) {
  const need = labels.filter((l) => !cache.titles[l] && !l.includes("|"));
  for (let i = 0; i < need.length; i += 50) {
    const batch = need.slice(i, i + 50);
    const url = "https://en.wikipedia.org/w/api.php?" + new URLSearchParams({
      action: "query", format: "json", formatversion: "2", redirects: "1",
      prop: "pageprops", ppprop: "disambiguation", titles: batch.join("|"),
    });
    const q = (await getJSON(url))?.query;
    if (!q) continue;
    const normMap = new Map((q.normalized || []).map((x) => [x.from, x.to]));
    const redir = new Map((q.redirects || []).map((x) => [x.from, x.to]));
    const pages = new Map((q.pages || []).map((p) => [p.title, p]));
    for (const label of batch) {
      let t = normMap.get(label) ?? label;
      for (let hop = 0; redir.has(t) && hop < 5; hop++) t = redir.get(t);
      const p = pages.get(t);
      cache.titles[label] = !p || p.missing || p.invalid ? { status: "missing" }
        : p.pageprops && "disambiguation" in p.pageprops ? { status: "disambiguation", title: p.title }
        : { status: "ok", title: p.title };
    }
    await sleep(100);
  }
}

async function fetchViews(titles) {
  const need = [...new Set(titles)].filter((t) => t && cache.views[t] === undefined);
  let failed = 0;
  await pool(need, 6, async (title) => {
    const url = `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/${encodeURIComponent(title.replaceAll(" ", "_"))}/monthly/${PV_START}/${PV_END}`;
    const data = await getJSON(url);
    if (data === undefined) { failed++; return; }       // real failure: try again next run
    cache.views[title] = data === null ? 0 : medianViews(data.items); // 404 = no recorded views
  });
  return failed;
}

async function fetchRedirects(titles) {
  const need = [...new Set(titles)].filter((t) => t && !cache.redirects[t]);
  for (let i = 0; i < need.length; i += 50) {
    const batch = need.slice(i, i + 50);
    const found = new Map(batch.map((t) => [t, []]));
    let cont = {};
    for (let guard = 0; guard < 30; guard++) {
      const url = "https://en.wikipedia.org/w/api.php?" + new URLSearchParams({
        action: "query", format: "json", formatversion: "2", prop: "redirects", rdlimit: "max",
        rdnamespace: "0", titles: batch.join("|"), ...cont,
      });
      const data = await getJSON(url);
      if (!data?.query) break;
      for (const p of data.query.pages || []) for (const r of p.redirects || []) found.get(p.title)?.push(r.title);
      if (!data.continue) { for (const [t, list] of found) cache.redirects[t] = list; break; }
      cont = data.continue;
    }
    await sleep(100);
  }
}

// ---------------------------------------------------------------- answers
const SUFFIX = /^(jr\.?|sr\.?|ii|iii|iv|v)$/i;
function derivedAliases(label, t) {
  const out = [];
  const bare = label.replace(/\s*\([^)]*\)\s*/g, " ").trim();
  if (bare !== label) out.push(bare);
  if (/^the\s+/i.test(bare)) out.push(bare.replace(/^the\s+/i, ""));
  if (bare.includes("&")) out.push(bare.replace(/&/g, "and"));
  const words = bare.split(/\s+/).filter((w) => !SUFFIX.test(w));
  if (t.people && words.length >= 2 && words.at(-1).length >= 3) out.push(words.at(-1));
  if (t.nicknames && words.length >= 2) {
    out.push(words.at(-1));
    if (words.length >= 3) out.push(words.slice(-2).join(" "));
  }
  return out;
}

function okAlias(s, label) {
  s = clean(s);
  if (s.length < 2 || s.length > 60) return false;
  if (/[()]/.test(s) || /^list of/i.test(s) || /disambiguation/i.test(s)) return false;
  if (/\d{4}/.test(s) && !/\d{4}/.test(label)) return false;
  const n = norm(s);
  return Boolean(n) && n !== norm(label);
}

function quartileTier(rank, n) { return TIERS[Math.min(3, Math.floor((4 * rank) / n))]; }

async function buildQuestion(t, report, prevEntry) {
  const id = slug(t.id);
  const notes = [];
  const resolved = {};

  // ---- 1. raw items
  let items = []; // { label, hand, title, wdAliases, given }
  if (t.sparql) {
    for (const [k, term] of Object.entries(t.entities || {})) {
      resolved[k] = await resolveEntity(term, t);
      report.entities.push(`${k}: "${term}" -> ${resolved[k].id} (${resolved[k].note})`);
    }
    const query = t.sparql.replace(/%(\w+)%/g, (_, k) => {
      if (!resolved[k]) throw new Error(`Template uses %${k}% but has no entities.${k}`);
      return resolved[k].id;
    });
    const ids = await sparqlIds(query, `${id}|${query}`);
    if (ids.length > 400) throw new Error(`Query returned ${ids.length} items - too broad`);
    const ents = await fetchEntities(ids);
    let noLabel = 0, viaTitle = 0;
    for (const [qid, e] of ents) {
      if (!e?.label || /^Q\d+$/.test(e.label)) { noLabel++; continue; }
      if (e.fallback) viaTitle++;
      items.push({ label: e.label, title: e.title, wdAliases: e.aliases, given: [], hand: null });
    }
    if (viaTitle) notes.push(`${viaTitle} answers had no English label on Wikidata, so their Wikipedia title was used`);
    if (noLabel) notes.push(`${noLabel} items skipped: no English label and no English Wikipedia article`);
    // Names Wikidata is missing can be added by hand with `extra: ["Name", ...]` in the template.
    if (t.extra?.length) {
      await resolveTitles(t.extra.filter((l) => !cache.titles[l]));
      for (const label of t.extra) {
        const r = cache.titles[label];
        items.push({ label, title: r?.status === "ok" ? r.title : null, wdAliases: [], given: [], hand: null });
      }
    }
  } else {
    for (const a of t.answers || []) {
      const o = typeof a === "string" ? { label: a } : a;
      items.push({ label: clean(o.label || o.answer), title: o.title || null, wdAliases: [], given: o.aliases || [], hand: o.tier ?? null });
    }
    if (t.tiers !== "manual") {
      await resolveTitles(items.filter((x) => !x.title).map((x) => x.label));
      for (const x of items) {
        const r = cache.titles[x.label];
        if (!x.title && r?.status === "ok") x.title = r.title;
        if (!x.title && r) x.unresolved = r.status;
      }
    }
  }

  // ---- 2. tidy labels, dedupe
  const seen = new Map();
  for (const it of items) {
    const fixed = LABEL_FIXES[it.label];
    if (fixed) { it.given = [...it.given, it.label]; it.label = fixed; }
    it.label = clean(it.label);
    if (t.capitalize && it.label === it.label.toLowerCase()) it.label = it.label.replace(/^./, (c) => c.toUpperCase());
  }
  items = items.filter((it) => {
    const n = norm(it.label);
    if (!n) return false;
    if (seen.has(n)) { notes.push(`duplicate dropped: ${it.label}`); return false; }
    seen.set(n, true);
    return true;
  });

  // ---- 3. count check
  const lo = t.min ?? (t.expect ? t.expect - 2 : 3);
  const hi = t.max ?? (t.expect ? t.expect + 3 : 250);
  if (items.length < 3) throw new Error(`only ${items.length} answers`);
  if (items.length < lo) {
    // A query that returns too few is probably broken -> fail. A hand-written list is the author's choice -> warn.
    if (t.sparql) throw new Error(`only ${items.length} answers (expected at least ${lo}) - the query or entity match is probably wrong`);
    notes.push(`WARNING list may be incomplete: ${items.length} answers, expected at least ${lo} - valid guesses outside the list will be rejected`);
  }
  if (items.length > hi) notes.push(`WARNING ${items.length} answers is above the expected maximum ${hi} - check the query`);

  // ---- 4. pageviews + redirects (not for manual lists)
  let method = "manual tiers";
  let coverage = 1;
  if (t.tiers !== "manual") {
    const titles = items.map((x) => x.title).filter(Boolean);
    coverage = titles.length / items.length;
    const failed = await fetchViews(titles);
    if (failed) notes.push(`${failed} pageview requests failed (${lastErr}) - will retry next run`);
    await fetchRedirects(titles);
    for (const x of items) x.views = x.title ? (cache.views[x.title] ?? 0) : 0;
    const measurable = t.sparql || coverage >= 0.9;
    if (measurable && items.some((x) => x.views > 0)) {
      method = `pageviews (${Math.round(coverage * 100)}% of answers have an article)`;
      const order = [...items].sort((a, b) => b.views - a.views || a.label.localeCompare(b.label));
      order.forEach((x, i) => { x.tier = quartileTier(i, order.length); });
    } else {
      const handAll = items.every((x) => x.hand != null);
      method = handAll ? `hand tiers kept (only ${Math.round(coverage * 100)}% have an article)`
        : `list order (only ${Math.round(coverage * 100)}% have an article)`;
      if (handAll) items.forEach((x) => { x.tier = TIERS[Math.min(3, Math.max(1, x.hand) - 1)]; });
      else items.forEach((x, i) => { x.tier = quartileTier(i, items.length); });
    }
    const missing = items.filter((x) => x.unresolved).map((x) => `${x.label} (${x.unresolved})`);
    if (missing.length) notes.push(`no usable article: ${missing.slice(0, 8).join(", ")}${missing.length > 8 ? ", ..." : ""}`);
  } else {
    for (const x of items) {
      if (x.hand == null) throw new Error(`manual template needs a tier on "${x.label}"`);
      x.tier = TIERS[Math.min(3, Math.max(1, x.hand) - 1)];
    }
  }

  // ---- 5. aliases
  const prevAliases = new Map((prevEntry?.answers || []).map((a) => [norm(a.answer), a.aliases || []]));
  const labelOwner = new Map(items.map((x, i) => [norm(x.label), i]));
  const claims = new Map(); // alias norm -> set of answer indexes
  items.forEach((x, i) => {
    const redirects = [...(cache.redirects[x.title] || [])].filter((r) => okAlias(r, x.label)).sort((a, b) => a.length - b.length).slice(0, 4);
    const pool = [...(prevAliases.get(norm(x.label)) || []), ...x.given, ...x.wdAliases.slice(0, 6), ...redirects, ...derivedAliases(x.label, t)];
    x.aliases = [];
    for (const a of pool.map(clean)) {
      if (!okAlias(a, x.label)) continue;
      const n = norm(a);
      if (x.aliases.some((y) => norm(y) === n)) continue;
      if (labelOwner.has(n) && labelOwner.get(n) !== i) continue; // another answer's real name
      x.aliases.push(a);
      if (!claims.has(n)) claims.set(n, new Set());
      claims.get(n).add(i);
    }
  });
  let dropped = 0;
  items.forEach((x, i) => {
    x.aliases = x.aliases.filter((a) => { const c = claims.get(norm(a)); if (c && c.size > 1) { dropped++; return false; } return true; }).slice(0, 10);
  });
  if (dropped) notes.push(`${dropped} ambiguous aliases dropped (shared by two answers)`);

  const answers = [...items].sort((a, b) => a.tier - b.tier || a.label.localeCompare(b.label))
    .map((x) => ({ answer: x.label, tier: x.tier, aliases: x.aliases }));
  const entry = { prompt: clean(t.prompt), category: clean(t.category), answers };
  const split = TIERS.map((v) => answers.filter((a) => a.tier === v).length).join(" / ");
  return { id, entry, method, notes, split, items };
}

// ---------------------------------------------------------------- main
function readPrev() {
  if (!fs.existsSync(PACK_PATH)) return {};
  try {
    const raw = JSON.parse(fs.readFileSync(PACK_PATH, "utf8"));
    const out = {};
    for (const [k, v] of Object.entries(raw)) {
      const id = slug(k);
      out[id] = { prompt: clean(v.prompt), category: clean(v.category),
        answers: (v.answers || []).map((a) => ({ answer: clean(a.answer), tier: a.tier, aliases: (a.aliases || []).map(clean).filter(Boolean) })) };
    }
    return out;
  } catch { return {}; }
}

const prev = readPrev();
const pack = { ...prev };
const lines = [];
const counts = { measured: 0, kept: 0, failed: 0 };
const todo = templates.filter((t) => !ONLY.length || ONLY.includes(slug(t.id)));
console.log(`${todo.length} templates; pageview window ${PV_START}-${PV_END}; cache ${REFRESH ? "ignored" : "on"}`);

for (const t of todo) {
  const id = slug(t.id);
  const report = { entities: [] };
  process.stdout.write(`- ${id} ... `);
  try {
    const r = await buildQuestion(t, report, prev[id]);
    pack[id] = r.entry;
    counts.measured++;
    console.log(`ok (${r.entry.answers.length}, ${r.method})`);
    lines.push(`### ${id} - ok`, `*${r.entry.prompt}*  `, `${r.entry.answers.length} answers | tiers 100/250/500/1000 = ${r.split} | ${r.method}`, "");
    for (const e of report.entities) lines.push(`- entity ${e}`);
    for (const n of r.notes) lines.push(`- ${n}`);
    const byTier = (v) => r.entry.answers.filter((a) => a.tier === v).map((a) => a.answer);
    lines.push(`- most familiar: ${byTier(100).slice(0, 5).join(", ")}`, `- rarest: ${byTier(1000).slice(-5).join(", ")}`, "");
  } catch (e) {
    const had = Boolean(prev[id]);
    had ? counts.kept++ : counts.failed++;
    console.log(`FAILED: ${e.message}${had ? " (kept previous version)" : ""}`);
    lines.push(`### ${id} - ${had ? "FAILED, previous version kept" : "FAILED, not in pack"}`, `- ${e.message}`);
    for (const x of report.entities) lines.push(`- entity ${x}`);
    lines.push("");
  }
  saveCache();
}

const head = [
  `# Wikidata pack report`, ``,
  `Generated ${new Date().toISOString()} | pageviews ${PV_START}-${PV_END} (English Wikipedia, user traffic, monthly median)`,
  `Rebuilt: **${counts.measured}** | failed but previous kept: **${counts.kept}** | failed, not in pack: **${counts.failed}** | questions in pack: **${Object.keys(pack).length}**`, ``,
];
fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true });
fs.writeFileSync(REPORT_PATH, [...head, ...lines].join("\n") + "\n");
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, [...head, ...lines].join("\n") + "\n");

// safety net: never write corrupted text
const blob = JSON.stringify(pack);
if (/[\u3010\u3011\u00a6]/.test(blob)) { console.error("Refusing to write pack: stray markup characters found."); process.exit(1); }
if (!DRY) {
  fs.mkdirSync(path.dirname(PACK_PATH), { recursive: true });
  fs.writeFileSync(PACK_PATH, JSON.stringify(pack, null, 1) + "\n");
  console.log(`Wrote ${PACK_PATH} (${Object.keys(pack).length} questions)`);
}
