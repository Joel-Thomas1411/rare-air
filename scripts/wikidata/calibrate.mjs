// scripts/wikidata/calibrate.mjs
// Cache-first calibration. Run: node scripts/wikidata/calibrate.mjs --limit=5
import fs from "node:fs";
import { templates } from "./templates.mjs";
import { loadCache, getCached, addToCache } from "./cache.mjs";

const args = Object.fromEntries(process.argv.slice(2).map(a => {
  const [k, v] = a.replace(/^--/, "").split("=");
  return [k, v ?? true];
}));
const LIMIT = args.limit ? Number(args.limit) : 999;
const ONLY = args.only ? String(args.only).split(",") : null;
const OUT_DIR = "calibration-out";
fs.mkdirSync(OUT_DIR, { recursive: true });

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const clean = (s) => String(s ?? "").replace(/[\u0000-\u001F\u007F-\u009F]/g, "").trim();

// Resolve a plain name like "Christopher Nolan" to a Wikidata QID
async function searchQid(name) {
  const url = "https://www.wikidata.org/w/api.php?action=wbsearchentities&format=json&language=en&search=" + encodeURIComponent(name);
  const res = await fetch(url, { headers: { "User-Agent": "RARE-Air-Calibrate/1.0" } });
  const j = await res.json();
  return j.search?.[0]?.id || null;
}

// Resolve %DIRECTOR% / %ARTIST% placeholders to QIDs, plain text only
async function resolveSparql(t) {
  let q = t.sparql;
  if (t.entities) {
    for (const [key, name] of Object.entries(t.entities)) {
      const qid = await searchQid(name);
      if (!qid) throw new Error("Could not find QID for " + name);
      q = q.replaceAll("%" + key + "%", "wd:" + qid);
      await sleep(300);
    }
  }
  return q;
}

async function fetchSparql(sparql) {
  const full = "SELECT DISTINCT ?item ?itemLabel WHERE { " + sparql + " SERVICE wikibase:label { bd:serviceParam wikibase:language \"en\". } } LIMIT 500";
  const url = "https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent(full);
  const res = await fetch(url, { headers: { "User-Agent": "RARE-Air-Calibrate/1.0", "Accept": "application/json" } });
  if (!res.ok) throw new Error("SPARQL failed: " + res.status);
  const j = await res.json();
  return j.results.bindings.map(b => clean(b.itemLabel.value)).filter(Boolean);
}

async function fetchSitelinks(qid) {
  const url = "https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=sitelinks&ids=" + qid;
  const res = await fetch(url, { headers: { "User-Agent": "RARE-Air-Calibrate/1.0" } });
  const j = await res.json();
  return Object.keys(j.entities?.[qid]?.sitelinks || {}).length;
}

// Manual tiers for tiny closed lists - no API needed
const MANUAL = {
  "planets": { "Mercury": 500, "Venus": 500, "Earth": 100, "Mars": 100, "Jupiter": 100, "Saturn": 100, "Uranus": 500, "Neptune": 500 },
  "python-keywords": { "False": 500, "None": 500, "True": 250, "and": 250, "as": 500, "assert": 1000, "async": 500, "await": 500, "break": 250, "class": 100, "continue": 500, "def": 100, "del": 1000, "elif": 250, "else": 100, "except": 250, "finally": 500, "for": 100, "from": 250, "global": 500, "if": 100, "import": 100, "in": 250, "is": 250, "lambda": 500, "nonlocal": 1000, "not": 250, "or": 250, "pass": 500, "raise": 500, "return": 100, "try": 250, "while": 100, "with": 250, "yield": 500 },
  "http-methods": { "GET": 100, "POST": 100, "PUT": 250, "DELETE": 250, "PATCH": 500, "HEAD": 500, "OPTIONS": 500, "CONNECT": 1000, "TRACE": 1000 },
  "html-tags": { "div": 100, "p": 100, "a": 100, "img": 100, "span": 250, "h1": 100, "ul": 250, "li": 250, "table": 250, "form": 250, "input": 250, "button": 250, "header": 500, "footer": 500, "nav": 500, "section": 500, "article": 500, "video": 500, "audio": 500, "canvas": 500, "details": 1000, "dialog": 1000, "fieldset": 1000 },
  "css-properties": { "color": 100, "background": 100, "font-size": 100, "margin": 100, "padding": 100, "display": 100, "position": 250, "width": 100, "height": 100, "border": 250, "flex": 250, "grid": 250, "opacity": 500, "transform": 500, "transition": 500, "animation": 500, "z-index": 500, "overflow": 500, "cursor": 500, "box-shadow": 500 }
};

function tierFromSitelinks(n) {
  if (n >= 100) return 100;
  if (n >= 50) return 250;
  if (n >= 20) return 500;
  return 1000;
}

const cache = loadCache();
const picked = templates.filter(t => !ONLY || ONLY.includes(t.id)).slice(0, LIMIT);
const out = {};
const rows = [];

for (const t of picked) {
  console.log("==", t.id);
  let answers = [];

  // 1. Hardcoded
  if (t.answers) {
    answers = t.answers.map(clean);
    console.log("  hardcoded:", answers.length);
  }
  // 2. Manual tiers
  else if (MANUAL[t.id]) {
    const map = MANUAL[t.id];
    answers = Object.keys(map);
    out[t.id] = { prompt: t.prompt, category: t.category, answers: answers.map(a => ({ answer: a, tier: map[a] })) };
    rows.push([t.id, answers.length, "manual"]);
    continue;
  }
  // 3. Cache hit
  else if (getCached(cache, t.id)) {
    answers = getCached(cache, t.id).answers.map(clean);
    console.log("  cache hit:", answers.length);
  }
  // 4. Cache miss - fetch ONCE then save
  else {
    console.log("  cache miss - fetching once from Wikidata...");
    const sparql = await resolveSparql(t);
    answers = await fetchSparql(sparql);
    answers = [...new Set(answers)];
    addToCache(cache, t.id, answers);
    console.log("  cached:", answers.length);
    await sleep(800);
  }

  // Score each answer by sitelinks (how many Wikipedias have it)
  // For hardcoded lists, use the name to find QID first
  const scored = [];
  for (const a of answers.slice(0, 200)) {
    try {
      const qid = await searchQid(a);
      let links = 0;
      if (qid) links = await fetchSitelinks(qid);
      scored.push({ answer: a, tier: tierFromSitelinks(links), sitelinks: links });
      await sleep(200);
    } catch (e) {
      scored.push({ answer: a, tier: 500, sitelinks: 0 });
    }
  }
  out[t.id] = { prompt: t.prompt, category: t.category, answers: scored };
  rows.push([t.id, scored.length, "cached/sparql"]);
}

fs.writeFileSync(OUT_DIR + "/calibration-full.json", JSON.stringify(out, null, 2));
let md = "# Calibration\n\n| Template | Answers | Source |\n|---|---|---|\n";
for (const r of rows) md += "| " + r[0] + " | " + r[1] + " | " + r[2] + " |\n";
fs.writeFileSync(OUT_DIR + "/calibration.md", md);
console.log("Done. Wrote calibration-out/calibration-full.json + calibration.md");
