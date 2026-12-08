// scripts/wikidata/calibrate.mjs - v10.3 FINAL
// Lists from Wikidata, tiers from 【entity-Wikipedia¦canonical_name=Wikipedia】 pageviews by REAL enwiki title.
// 1 SPARQL query per topic + batched pageviews (50 titles per request). No fallback.
// Cache-first: fetch once, save to cache.json, reuse forever.

import fs from "node:fs";
import { templates } from "./templates.mjs";
import { loadCache, getCached, addToCache } from "./cache.mjs";

const args = Object.fromEntries(process.argv.slice(2).map(a => {
  const [k, v] = a.replace(/^--/, "").split("=");
  return [k, v ?? true];
}));
const LIMIT = args.limit ? Number(args.limit) : 999;
const ONLY = args.only ? String(args.only).split(",").filter(Boolean) : null;
const OUT_DIR = "calibration-out";
fs.mkdirSync(OUT_DIR, { recursive: true });

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function stripChips(s) {
  let out = String(s ?? "");
  out = out.replace(/\u3010entity-[^\u3011]*?canonical_name=([^\u3011]+)\u3011/g, "$1");
  out = out.replace(/\u3010[^\u3011]*\u3011/g, "");
  return out;
}
const clean = (s) => stripChips(String(s ?? "")).replace(/[\u0000-\u001F\u007F-\u009F]/g, "").trim();
function cleanId(id) {
  return stripChips(String(id)).toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
}

const ALIASES = {
  "Kingdom of Denmark": "Denmark",
  "Kingdom of the Netherlands": "Netherlands",
  "Kingdom of Spain": "Spain",
  "Kingdom of Sweden": "Sweden",
  "Kingdom of Norway": "Norway",
  "Kingdom of Belgium": "Belgium",
  "The Gambia": "Gambia",
  "Republic of the Congo": "Congo",
  "Democratic Republic of the Congo": "DR Congo",
  "Republic of Ireland": "Ireland",
  "United States of America": "United States",
  "United Kingdom of Great Britain and Northern Ireland": "United Kingdom",
  "Russian Federation": "Russia",
  "Republic of Korea": "South Korea",
  "Democratic People's Republic of Korea": "North Korea",
  "Czechia": "Czech Republic",
  "Côte d'Ivoire": "Ivory Coast",
  "State of Palestine": "Palestine",
  "Swaziland": "Eswatini",
  "Commonwealth of Australia": "Australia",
  "Republic of India": "India",
  "People's Republic of China": "China",
  "Kingdom of Thailand": "Thailand",
  "Kingdom of Morocco": "Morocco",
  "Kingdom of Jordan": "Jordan",
  "Kingdom of Cambodia": "Cambodia",
  "Kingdom of Bhutan": "Bhutan",
  "Kingdom of Bahrain": "Bahrain",
  "Kingdom of Saudi Arabia": "Saudi Arabia",
  "Kingdom of Lesotho": "Lesotho",
  "Kingdom of Eswatini": "Eswatini"
};
const normalise = (label) => ALIASES[clean(label)] || clean(label);

const ARTICLE_ALIASES = {
  "Kingdom of the Netherlands": "Netherlands",
  "Kingdom of Denmark": "Denmark",
  "Danish Realm": "Denmark",
  "Kingdom of Spain": "Spain",
  "Kingdom of Sweden": "Sweden",
  "Kingdom of Norway": "Norway",
  "Kingdom of Belgium": "Belgium",
  "Kingdom of Morocco": "Morocco",
  "Kingdom of Jordan": "Jordan",
  "Kingdom of Cambodia": "Cambodia",
  "Kingdom of Bhutan": "Bhutan",
  "Kingdom of Bahrain": "Bahrain",
  "Kingdom of Saudi Arabia": "Saudi Arabia",
  "Kingdom of Lesotho": "Lesotho",
  "Kingdom of Eswatini": "Eswatini",
  "Kingdom of Thailand": "Thailand",
  "Republic of Ireland": "Ireland"
};

// Safe JSON fetch: Wikidata returns plain text "You are making too many requests"
// on 429, so res.json() would throw SyntaxError. This never throws on bad JSON.
async function safeJson(res) {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function searchQid(name) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const url = "https://www.wikidata.org/w/api.php?action=wbsearchentities&format=json&language=en&search=" + encodeURIComponent(name);
      const res = await fetch(url, { headers: { "User-Agent": "RARE-Air-Calibrate/1.0 (https://github.com/Joel-Thomas1411/rare-air)" } });
      if (res.status === 429) { await sleep(2000); continue; }
      const j = await safeJson(res);
      if (!j) { await sleep(2000); continue; }
      return j.search?.[0]?.id || null;
    } catch { await sleep(500); }
  }
  return null;
}

async function resolveSparql(t) {
  let q = t.sparql;
  if (t.entities) {
    for (const [key, name] of Object.entries(t.entities)) {
      const qid = await searchQid(clean(name));
      if (!qid) throw new Error("Could not find QID for " + name);
      q = q.replaceAll("%" + key + "%", qid);
    }
  }
  return q;
}

function extractInner(sparql) {
  const s = sparql.trim();
  if (!/^SELECT/i.test(s)) return s;
  const start = s.indexOf("{");
  if (start === -1) return s;
  let depth = 0;
  for (let i = start; i < s.length; i++) {
    if (s[i] === "{") depth++;
    if (s[i] === "}") {
      depth--;
      if (depth === 0) return s.slice(start + 1, i);
    }
  }
  return s;
}

function buildFullQuery(sparql) {
  const inner = extractInner(sparql);
  return "SELECT DISTINCT ?item ?itemLabel ?links ?articleTitle WHERE { " + inner + " ?item wikibase:sitelinks ?links . OPTIONAL { ?article schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?articleTitle . } SERVICE wikibase:label { bd:serviceParam wikibase:language \"en\". } } ORDER BY DESC(?links) LIMIT 500";
}

async function fetchSparql(sparql) {
  const full = buildFullQuery(sparql);
  console.log("SPARQL query:", full);

  let j = null;
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await fetch("https://query.wikidata.org/sparql", {
      method: "POST",
      headers: {
        "User-Agent": "RARE-Air-Calibrate/1.0 (https://github.com/Joel-Thomas1411/rare-air)",
        "Accept": "application/sparql-results+json",
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: "format=json&query=" + encodeURIComponent(full)
    });
    console.log("SPARQL POST status:", res.status, "attempt:", attempt + 1);
    if (res.status === 429 || res.status === 503) {
      const wait = Math.min(5000 * (attempt + 1), 60000);
      console.log(`  rate limited, waiting ${wait / 1000}s...`);
      await sleep(wait);
      continue;
    }
    if (!res.ok) {
      console.log("SPARQL body:", (await res.text()).slice(0, 500));
      throw new Error("SPARQL failed: " + res.status);
    }
    j = await safeJson(res);
    if (!j) {
      console.log("SPARQL non-JSON body, retrying...");
      await sleep(5000);
      continue;
    }
    break;
  }
  if (!j) throw new Error("SPARQL failed after 5 retries (rate limited)");

  const items = j.results.bindings.map(b => {
    const uri = b.item?.value || "";
    const qid = uri.split("/").pop();
    return { qid, label: clean(b.itemLabel?.value || ""), sitelinks: Number(b.links?.value || 0), articleTitle: clean(b.articleTitle?.value || "") };
  }).filter(x => x.qid && /^Q\d+$/.test(x.qid));

  // Fix Q-only labels (e.g. label came back as "Q12345"). If this lookup
  // fails / rate-limits, just drop those items — never crash.
  const broken = items.filter(x => /^Q\d+$/.test(x.label));
  if (broken.length) {
    const ids = broken.map(x => x.qid).join("|");
    let jj = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const r = await fetch("https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=labels&languages=en&ids=" + ids, { headers: { "User-Agent": "RARE-Air-Calibrate/1.0" } });
        if (r.status === 429) { await sleep(5000 * (attempt + 1)); continue; }
        jj = await safeJson(r);
        if (jj) break;
        await sleep(5000);
      } catch {
        await sleep(5000);
      }
    }
    if (jj) {
      for (const it of broken) {
        const real = jj.entities?.[it.qid]?.labels?.en?.value;
        if (real) it.label = clean(real);
      }
    }
  }

  const seen = new Set();
  const out = [];
  for (const it of items) {
    const label = normalise(it.label);
    if (!label || /^Q\d+$/.test(label)) continue;
    if (seen.has(label.toLowerCase())) continue;
    seen.add(label.toLowerCase());
    const rawTitle = it.articleTitle || label;
    const articleTitle = ARTICLE_ALIASES[rawTitle] || rawTitle;
    out.push({ qid: it.qid, label, sitelinks: it.sitelinks, articleTitle });
  }
  return out;
}

async function fetchPageviewsBatch(titles) {
  const map = {};
  const chunks = [];
  for (let i = 0; i < titles.length; i += 50) chunks.push(titles.slice(i, i + 50));
  for (let i = 0; i < chunks.length; i += 5) {
    const batch = chunks.slice(i, i + 5);
    const results = await Promise.all(batch.map(async (chunk) => {
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const url = "https://en.wikipedia.org/w/api.php?action=query&format=json&prop=pageviews&pvipdays=30&titles=" + encodeURIComponent(chunk.join("|"));
          const res = await fetch(url, { headers: { "User-Agent": "RARE-Air-Calibrate/1.0 (https://github.com/Joel-Thomas1411/rare-air)" } });
          if (res.status === 429) { await sleep(2000); continue; }
          if (!res.ok) { await sleep(1000); continue; }
          const j = await safeJson(res);
          if (!j) { await sleep(1000); continue; }
          const m = {};
          for (const page of Object.values(j.query?.pages || {})) {
            const views = Object.values(page.pageviews || {}).reduce((a, b) => a + (b || 0), 0);
            m[page.title] = views;
          }
          return m;
        } catch { await sleep(500); }
      }
      return {};
    }));
    for (const m of results) Object.assign(map, m);
  }
  return map;
}

const MANUAL = {
  "planets": { "Mercury": 500, "Venus": 500, "Earth": 100, "Mars": 100, "Jupiter": 100, "Saturn": 100, "Uranus": 500, "Neptune": 500 },
  "python-keywords": { "False": 500, "None": 500, "True": 250, "and": 250, "as": 500, "assert": 1000, "async": 500, "await": 500, "break": 250, "class": 100, "continue": 500, "def": 100, "del": 1000, "elif": 250, "else": 100, "except": 250, "finally": 500, "for": 100, "from": 250, "global": 500, "if": 100, "import": 100, "in": 250, "is": 250, "lambda": 500, "nonlocal": 1000, "not": 250, "or": 250, "pass": 500, "raise": 500, "return": 100, "try": 250, "while": 100, "with": 250, "yield": 500 },
  "http-methods": { "GET": 100, "POST": 100, "PUT": 250, "DELETE": 250, "PATCH": 500, "HEAD": 500, "OPTIONS": 500, "CONNECT": 1000, "TRACE": 1000 },
  "html-tags": { "div": 100, "p": 100, "a": 100, "img": 100, "span": 250, "h1": 100, "ul": 250, "li": 250, "table": 250, "form": 250, "input": 250, "button": 250, "header": 500, "footer": 500, "nav": 500, "section": 500, "article": 500, "video": 500, "audio": 500, "canvas": 500, "details": 1000, "dialog": 1000, "fieldset": 1000 },
  "css-properties": { "color": 100, "background": 100, "font-size": 100, "margin": 100, "padding": 100, "display": 100, "position": 250, "width": 100, "height": 100, "border": 250, "flex": 250, "grid": 250, "opacity": 500, "transform": 500, "transition": 500, "animation": 500, "z-index": 500, "overflow": 500, "cursor": 500, "box-shadow": 500 }
};

function tierFor(item) {
  const pv = item.pageviews || 0;
  if (pv > 0) {
    if (pv >= 150000) return 100;
    if (pv >= 90000) return 250;
    if (pv >= 60000) return 500;
    return 1000;
  }
  if (item.sitelinks >= 200) return 250;
  if (item.sitelinks >= 100) return 500;
  return 1000;
}
function assignTiers(scored) {
  for (const s of scored) s.tier = tierFor(s);
  return scored;
}

const cache = loadCache();
const picked = templates.filter(t => !ONLY || ONLY.includes(cleanId(t.id))).slice(0, LIMIT);
const out = {};
const rows = [];

for (const raw of picked) {
  const t = { ...raw, id: cleanId(raw.id), prompt: clean(raw.prompt), category: clean(raw.category) };
  console.log("==", t.id);
  let scored = [];
  if (MANUAL[t.id]) {
    const map = MANUAL[t.id];
    const answers = Object.keys(map);
    out[t.id] = { prompt: t.prompt, category: t.category, answers: answers.map(a => ({ answer: a, tier: map[a] })) };
    rows.push([t.id, answers.length, "manual"]);
    console.log("  manual:", answers.length);
    continue;
  } else if (t.answers) {
    const TIER_MAP = { 1: 100, 2: 250, 3: 500, 4: 1000 };
    const parsed = t.answers.map(a => {
      if (typeof a === "string") return { label: normalise(a), tier: null, aliases: [] };
      return { label: normalise(a.label ?? a.answer ?? a.text ?? ""), tier: a.tier ?? null, aliases: a.aliases || [] };
    }).filter(x => x.label);
    if (t.tiers === "manual" || (parsed.length && parsed.every(x => x.tier != null))) {
      scored = parsed.map(x => ({ answer: x.label, tier: TIER_MAP[x.tier] || 250, sitelinks: 0, pageviews: 0, articleTitle: x.label, aliases: x.aliases }));
      console.log("  manual tiers:", scored.length);
    } else {
      const labels = [...new Set(parsed.map(x => x.label))];
      const viewsMap = await fetchPageviewsBatch(labels);
      scored = labels.map(label => {
        const orig = parsed.find(x => x.label === label);
        return { answer: label, tier: 500, sitelinks: 0, pageviews: viewsMap[label] ?? 0, articleTitle: label, aliases: orig?.aliases || [] };
      });
      assignTiers(scored);
      console.log("  hardcoded + pageviews:", scored.length);
    }
  } else if (getCached(cache, t.id)) {
    const cached = getCached(cache, t.id).answers;
    const items = [];
    for (const c of cached) {
      if (typeof c === "string") items.push({ label: normalise(c), sitelinks: 0, articleTitle: normalise(c), aliases: [] });
      else if (c && typeof c === "object") items.push({ label: normalise(c.label || c.answer || ""), sitelinks: Number(c.sitelinks ?? 0), pageviews: Number(c.pageviews ?? 0), articleTitle: c.articleTitle || normalise(c.label || c.answer || ""), aliases: c.aliases || [] });
    }
    if (items.some(x => x.pageviews > 0)) {
      scored = items.filter(x => x.label).map(x => ({ answer: x.label, tier: 500, sitelinks: x.sitelinks, pageviews: x.pageviews, articleTitle: x.articleTitle, aliases: x.aliases }));
      assignTiers(scored);
      console.log("  cache hit (with pageviews):", scored.length);
    } else {
      console.log("  cache hit (no pageviews) - fetching pageviews by article title...");
      const viewsMap = await fetchPageviewsBatch(items.map(x => x.articleTitle));
      scored = items.filter(x => x.label).map(x => ({ answer: x.label, tier: 500, sitelinks: x.sitelinks, pageviews: viewsMap[x.articleTitle] ?? 0, articleTitle: x.articleTitle, aliases: x.aliases }));
      assignTiers(scored);
      addToCache(cache, t.id, scored.map(s => ({ label: s.answer, sitelinks: s.sitelinks, pageviews: s.pageviews, articleTitle: s.articleTitle, aliases: s.aliases })));
      console.log("  pageviews fetched:", scored.length);
    }
  } else {
    console.log("  cache miss - 1 SPARQL query for list + pageviews for tiers...");
    await sleep(1500);
    const sparql = await resolveSparql(t);
    const items = await fetchSparql(sparql);
    const viewsMap = await fetchPageviewsBatch(items.map(x => x.articleTitle));
    scored = items.map(x => ({ answer: x.label, tier: 500, sitelinks: x.sitelinks, pageviews: viewsMap[x.articleTitle] ?? 0, articleTitle: x.articleTitle, aliases: [] }));
    assignTiers(scored);
    addToCache(cache, t.id, scored.map(s => ({ label: s.answer, sitelinks: s.sitelinks, pageviews: s.pageviews, articleTitle: s.articleTitle, aliases: s.aliases })));
    console.log("  cached:", scored.length);
  }

  out[t.id] = { prompt: t.prompt, category: t.category, answers: scored };
  rows.push([t.id, scored.length, "wikidata+pageviews"]);
  console.log("  scored:", scored.length);
}

fs.writeFileSync(OUT_DIR + "/calibration-full.json", JSON.stringify(out, null, 2));
let md = "# Calibration\n\n| Template | Answers | Source |\n|---|---|---|\n";
for (const r of rows) md += "| " + r[0] + " | " + r[1] + " | " + r[2] + " |\n";
fs.writeFileSync(OUT_DIR + "/calibration.md", md);
console.log("Done. Wrote calibration-out/calibration-full.json + calibration.md");
