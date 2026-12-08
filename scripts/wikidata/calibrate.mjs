// scripts/wikidata/calibrate-tiers.mjs
// Tiers-only pass. Reads cache.json + calibration-full.json, fixes tiers, writes back to calibration-out/
import fs from "node:fs";
import { templates } from "./templates.mjs";
import { loadCache } from "./cache.mjs";

const args = Object.fromEntries(process.argv.slice(2).map(a => {
  const [k, v] = a.replace(/^--/, "").split("=");
  return [k, v ?? true];
}));
const ONLY = args.only ? String(args.only).split(",").filter(Boolean) : null;
const OUT_DIR = "calibration-out";
fs.mkdirSync(OUT_DIR, { recursive: true });

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const clean = (s) => String(s ?? "").replace(/[\u0000-\u001F\u007F-\u009F]/g, "").trim();

function tierFromSitelinks(n) {
  if (n >= 100) return 100;
  if (n >= 50) return 250;
  if (n >= 20) return 500;
  return 1000;
}

async function searchQid(name) {
  const url = "https://www.wikidata.org/w/api.php?action=wbsearchentities&format=json&language=en&search=" + encodeURIComponent(name);
  const res = await fetch(url, { headers: { "User-Agent": "RARE-Air-Calibrate-Tiers/1.0" } });
  const j = await res.json();
  return j.search?.[0]?.id || null;
}

async function fetchSitelinks(qid) {
  const url = "https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=sitelinks&ids=" + qid;
  const res = await fetch(url, { headers: { "User-Agent": "RARE-Air-Calibrate-Tiers/1.0" } });
  const j = await res.json();
  return Object.keys(j.entities?.[qid]?.sitelinks || {}).length;
}

// Pins: these override sitelinks because pageviews distort them
// Hawaii / Alaska get too many pageviews from tourism, Mauritius / Seychelles too few
const PINS = {
  "us-states": { "Hawaii": 250, "Alaska": 250, "California": 100, "Texas": 100, "New York": 100, "Florida": 100 },
  "african-countries": { "Mauritius": 500, "Seychelles": 500, "Egypt": 100, "Nigeria": 100, "South Africa": 100, "Kenya": 250 }
};

let existing = {};
try { existing = JSON.parse(fs.readFileSync(OUT_DIR + "/calibration-full.json", "utf8")); } catch {}

const cache = loadCache();
const picked = templates.filter(t => !ONLY || ONLY.includes(t.id));
const out = { ...existing };
const rows = [];

for (const t of picked) {
  console.log("== tiers:", t.id);
  let answers = [];
  if (t.answers) answers = t.answers.map(clean);
  else if (cache[t.id]) answers = cache[t.id].answers.map(clean);
  else if (existing[t.id]) answers = existing[t.id].answers.map(a => typeof a === "string" ? a : a.answer);
  else { console.log("  skip - not in cache yet, run calibrate.mjs first"); continue; }

  const pins = PINS[t.id] || {};
  const scored = [];
  for (const a of answers.slice(0, 200)) {
    if (pins[a] !== undefined) {
      scored.push({ answer: a, tier: pins[a], sitelinks: 0, pinned: true });
      continue;
    }
    try {
      const qid = await searchQid(a);
      let links = 0;
      if (qid) links = await fetchSitelinks(qid);
      scored.push({ answer: a, tier: tierFromSitelinks(links), sitelinks: links });
      await sleep(200);
    } catch {
      scored.push({ answer: a, tier: 500, sitelinks: 0 });
    }
  }
  out[t.id] = { prompt: t.prompt, category: t.category, answers: scored };
  rows.push([t.id, scored.length]);
}

fs.writeFileSync(OUT_DIR + "/calibration-full.json", JSON.stringify(out, null, 2));
let md = "# Calibration Tiers\n\n| Template | Answers |\n|---|---|\n";
for (const r of rows) md += "| " + r[0] + " | " + r[1] + " |\n";
fs.writeFileSync(OUT_DIR + "/calibration.md", md);
console.log("Done. Wrote calibration-out/calibration-full.json + calibration.md");
