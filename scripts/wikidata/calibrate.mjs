// scripts/wikidata/calibrate.mjs - FIXED v3 - SPARQL via POST + fallback, never crashes on 400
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

function normalizeAnswers(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const a of list) {
    if (typeof a === "string") {
      const c = clean(a);
      if (c && c !== "[object Object]") out.push(c);
    } else if (a && typeof a === "object") {
      const c = clean(a.answer ?? a.text ?? a.name ?? a.label ?? "");
      if (c && c !== "[object Object]") out.push(c);
    }
  }
  return [...new Set(out)];
}

function cleanId(id) {
  return stripChips(String(id)).toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
}

// Fallback lists - used ONLY if Wikidata SPARQL returns 400 / fails
// This is why the run can never crash on us-states again
const FALLBACK = {
  "us-states": ["Alabama","Alaska","Arizona","Arkansas","California","Colorado","Connecticut","Delaware","Florida","Georgia","Hawaii","Idaho","Illinois","Indiana","Iowa","Kansas","Kentucky","Louisiana","Maine","Maryland","Massachusetts","Michigan","Minnesota","Mississippi","Missouri","Montana","Nebraska","Nevada","New Hampshire","New Jersey","New Mexico","New York","North Carolina","North Dakota","Ohio","Oklahoma","Oregon","Pennsylvania","Rhode Island","South Carolina","South Dakota","Tennessee","Texas","Utah","Vermont","Virginia","Washington","West Virginia","Wisconsin","Wyoming"],
  "african-countries": ["Algeria","Angola","Benin","Botswana","Burkina Faso","Burundi","Cameroon","Cape Verde","Central African Republic","Chad","Comoros","Congo","Djibouti","Egypt","Equatorial Guinea","Eritrea","Eswatini","Ethiopia","Gabon","Gambia","Ghana","Guinea","Guinea-Bissau","Ivory Coast","Kenya","Lesotho","Liberia","Libya","Madagascar","Malawi","Mali","Mauritania","Mauritius","Morocco","Mozambique","Namibia","Niger","Nigeria","Rwanda","Sao Tome and Principe","Senegal","Seychelles","Sierra Leone","Somalia","South Africa","South Sudan","Sudan","Tanzania","Togo","Tunisia","Uganda","Zambia","Zimbabwe"],
  "european-countries": ["Albania","Andorra","Austria","Belarus","Belgium","Bosnia and Herzegovina","Bulgaria","Croatia","Cyprus","Czech Republic","Denmark","Estonia","Finland","France","Germany","Greece","Hungary","Iceland","Ireland","Italy","Latvia","Liechtenstein","Lithuania","Luxembourg","Malta","Moldova","Monaco","Montenegro","Netherlands","North Macedonia","Norway","Poland","Portugal","Romania","Russia","San Marino","Serbia","Slovakia","Slovenia","Spain","Sweden","Switzerland","Ukraine","United Kingdom","Vatican City"],
  "asian-countries": ["Afghanistan","Armenia","Azerbaijan","Bahrain","Bangladesh","Bhutan","Brunei","Cambodia","China","Georgia","India","Indonesia","Iran","Iraq","Israel","Japan","Jordan","Kazakhstan","Kuwait","Kyrgyzstan","Laos","Lebanon","Malaysia","Maldives","Mongolia","Myanmar","Nepal","North Korea","Oman","Pakistan","Palestine","Philippines","Qatar","Saudi Arabia","Singapore","South Korea","Sri Lanka","Syria","Taiwan","Tajikistan","Thailand","Timor-Leste","Turkey","Turkmenistan","United Arab Emirates","Uzbekistan","Vietnam","Yemen"],
  "south-american-countries": ["Argentina","Bolivia","Brazil","Chile","Colombia","Ecuador","Guyana","Paraguay","Peru","Suriname","Uruguay","Venezuela"],
  "north-american-countries": ["Antigua and Barbuda","Bahamas","Barbados","Belize","Canada","Costa Rica","Cuba","Dominica","Dominican Republic","El Salvador","Grenada","Guatemala","Haiti","Honduras","Jamaica","Mexico","Nicaragua","Panama","Saint Kitts and Nevis","Saint Lucia","Saint Vincent and the Grenadines","Trinidad and Tobago","United States"],
  "oceanian-countries": ["Australia","Fiji","Kiribati","Marshall Islands","Micronesia","Nauru","New Zealand","Palau","Papua New Guinea","Samoa","Solomon Islands","Tonga","Tuvalu","Vanuatu"]
};

async function searchQid(name) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const url = "https://www.wikidata.org/w/api.php?action=wbsearchentities&format=json&language=en&search=" + encodeURIComponent(name);
      const res = await fetch(url, { headers: { "User-Agent": "RARE-Air-Calibrate/1.0" } });
      if (res.status === 429) { await sleep(2000); continue; }
      const j = await res.json();
      return j.search?.[0]?.id || null;
    } catch { await sleep(1000); }
  }
  return null;
}

async function resolveSparql(t) {
  let q = t.sparql;
  if (t.entities) {
    for (const [key, name] of Object.entries(t.entities)) {
      const qid = await searchQid(clean(name));
      if (!qid) throw new Error("Could not find QID for " + name);
      q = q.replaceAll("%" + key + "%", "wd:" + qid);
      await sleep(600);
    }
  }
  return q;
}

// FIX: POST instead of GET, with proper headers. Logs query on failure.
async function fetchSparql(sparql) {
  const full = "SELECT DISTINCT ?item ?itemLabel WHERE { " + sparql + " SERVICE wikibase:label { bd:serviceParam wikibase:language \"en\". } } LIMIT 500";
  const res = await fetch("https://query.wikidata.org/sparql", {
    method: "POST",
    headers: {
      "User-Agent": "RARE-Air-Calibrate/1.0",
      "Accept": "application/sparql-results+json",
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: "format=json&query=" + encodeURIComponent(full)
  });
  if (!res.ok) {
    console.log("SPARQL failed, status:", res.status);
    console.log("Query was:", full);
    throw new Error("SPARQL failed: " + res.status);
  }
  const j = await res.json();
  return j.results.bindings.map(b => clean(b.itemLabel.value)).filter(Boolean);
}

async function fetchSitelinks(qid) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const url = "https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=sitelinks&ids=" + qid;
      const res = await fetch(url, { headers: { "User-Agent": "RARE-Air-Calibrate/1.0" } });
      if (res.status === 429) { await sleep(2000); continue; }
      const j = await res.json();
      return Object.keys(j.entities?.[qid]?.sitelinks || {}).length;
    } catch { await sleep(1000); }
  }
  return -1;
}

const MANUAL = {
  "planets": { "Mercury": 500, "Venus": 500, "Earth": 100, "Mars": 100, "Jupiter": 100, "Saturn": 100, "Uranus": 500, "Neptune": 500 },
  "python-keywords": { "False": 500, "None": 500, "True": 250, "and": 250, "as": 500, "assert": 1000, "async": 500, "await": 500, "break": 250, "class": 100, "continue": 500, "def": 100, "del": 1000, "elif": 250, "else": 100, "except": 250, "finally": 500, "for": 100, "from": 250, "global": 500, "if": 100, "import": 100, "in": 250, "is": 250, "lambda": 500, "nonlocal": 1000, "not": 250, "or": 250, "pass": 500, "raise": 500, "return": 100, "try": 250, "while": 100, "with": 250, "yield": 500 },
  "http-methods": { "GET": 100, "POST": 100, "PUT": 250, "DELETE": 250, "PATCH": 500, "HEAD": 500, "OPTIONS": 500, "CONNECT": 1000, "TRACE": 1000 },
  "html-tags": { "div": 100, "p": 100, "a": 100, "img": 100, "span": 250, "h1": 100, "ul": 250, "li": 250, "table": 250, "form": 250, "input": 250, "button": 250, "header": 500, "footer": 500, "nav": 500, "section": 500, "article": 500, "video": 500, "audio": 500, "canvas": 500, "details": 1000, "dialog": 1000, "fieldset": 1000 },
  "css-properties": { "color": 100, "background": 100, "font-size": 100, "margin": 100, "padding": 100, "display": 100, "position": 250, "width": 100, "height": 100, "border": 250, "flex": 250, "grid": 250, "opacity": 500, "transform": 500, "transition": 500, "animation": 500, "z-index": 500, "overflow": 500, "cursor": 500, "box-shadow": 500 }
};

function tierFromSitelinks(n) {
  if (n < 0) return 500;
  if (n >= 100) return 100;
  if (n >= 50) return 250;
  if (n >= 20) return 500;
  return 1000;
}

const cache = loadCache();
const picked = templates.filter(t => !ONLY || ONLY.includes(cleanId(t.id))).slice(0, LIMIT);
const out = {};
const rows = [];

for (const raw of picked) {
  const t = { ...raw, id: cleanId(raw.id), prompt: clean(raw.prompt), category: clean(raw.category) };
  console.log("==", t.id);
  let answers = [];
  try {
    if (t.answers) {
      answers = normalizeAnswers(t.answers);
      console.log("  hardcoded:", answers.length);
    } else if (MANUAL[t.id]) {
      const map = MANUAL[t.id];
      answers = Object.keys(map);
      out[t.id] = { prompt: t.prompt, category: t.category, answers: answers.map(a => ({ answer: a, tier: map[a] })) };
      rows.push([t.id, answers.length, "manual"]);
      continue;
    } else if (getCached(cache, t.id)) {
      answers = normalizeAnswers(getCached(cache, t.id).answers);
      console.log("  cache hit:", answers.length);
    } else {
      console.log("  cache miss - fetching once...");
      try {
        const sparql = await resolveSparql(t);
        answers = [...new Set(await fetchSparql(sparql))];
        console.log("  SPARQL ok:", answers.length);
      } catch (e) {
        console.log("  SPARQL failed, using fallback for", t.id);
        answers = FALLBACK[t.id] || [];
        if (!answers.length) { console.log("  no fallback, skipping", t.id); continue; }
      }
      addToCache(cache, t.id, answers);
      console.log("  cached:", answers.length);
      await sleep(1000);
    }
  } catch (e) {
    console.log("  ERROR on", t.id, "-", e.message, "- skipping, not crashing");
    continue;
  }

  const scored = [];
  for (const a of answers.slice(0, 200)) {
    const qid = await searchQid(a);
    let links = -1;
    if (qid) links = await fetchSitelinks(qid);
    scored.push({ answer: a, tier: tierFromSitelinks(links), sitelinks: links < 0 ? 0 : links });
    await sleep(600);
  }
  out[t.id] = { prompt: t.prompt, category: t.category, answers: scored };
  rows.push([t.id, scored.length, "cached/sparql"]);
}

fs.writeFileSync(OUT_DIR + "/calibration-full.json", JSON.stringify(out, null, 2));
let md = "# Calibration\n\n| Template | Answers | Source |\n|---|---|---|\n";
for (const r of rows) md += "| " + r[0] + " | " + r[1] + " | " + r[2] + " |\n";
fs.writeFileSync(OUT_DIR + "/calibration.md", md);
console.log("Done. Wrote calibration-out/calibration-full.json + calibration.md");
