// scripts/wikidata/generate.mjs
// Turns calibration-out/calibration-full.json into a playable pack.
// Run AFTER a full calibration: node scripts/wikidata/generate.mjs
// Output: content/packs/rare-air-wikidata.json

import fs from "node:fs";
import { templates } from "./templates.mjs";

const CAL_PATH = "calibration-out/calibration-full.json";
const OUT_PATH = "content/packs/rare-air-wikidata.json";

function clean(s) {
  return String(s ?? "")
    .replace(/\u3010entity-[^\u3011]*?canonical_name=([^\u3011]+)\u3011/g, "$1")
    .replace(/\u3010[^\u3011]*\u3011/g, "")
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, "")
    .trim();
}

function cleanId(id) {
  return clean(id).toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
}

if (!fs.existsSync(CAL_PATH)) {
  console.error("Missing " + CAL_PATH + " — run Calibrate with limit 999 first.");
  process.exit(1);
}

const cal = JSON.parse(fs.readFileSync(CAL_PATH, "utf8"));
const byId = new Map(templates.map(t => [cleanId(t.id), t]));

const prompts = [];
const skipped = [];

for (const [rawId, data] of Object.entries(cal)) {
  const id = cleanId(rawId);
  const t = byId.get(id);
  if (!t) { skipped.push(id + " (not in templates.mjs)"); continue; }

  const answers = (data.answers || [])
    .map(a => {
      const text = clean(typeof a === "string" ? a : a.answer ?? a.label ?? "");
      const tier = Number(typeof a === "object" ? a.tier : 0);
      const aliases = Array.isArray(a?.aliases) ? a.aliases.map(clean).filter(Boolean) : [];
      return { text, tier: [100, 250, 500, 1000].includes(tier) ? tier : 500, aliases };
    })
    .filter(a => a.text);

  // De-dupe by lowercase text, keep first
  const seen = new Set();
  const deduped = answers.filter(a => {
    const k = a.text.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  const min = t.min ?? t.expect ?? 0;
  const max = t.max ?? t.expect ?? 999;

  if (deduped.length < min) {
    skipped.push(`${id} (only ${deduped.length} answers, expected min ${min})`);
    continue;
  }

  prompts.push({
    id,
    prompt: clean(data.prompt || t.prompt),
    category: clean(data.category || t.category || "MISC"),
    source: t.source || null,
    answers: deduped.slice(0, max),
  });
}

prompts.sort((a, b) => a.category.localeCompare(b.category) || a.prompt.localeCompare(b.prompt));

const pack = {
  id: "rare-air-wikidata",
  title: "RARE Air — Wikidata Pack",
  version: new Date().toISOString().slice(0, 10),
  generatedFrom: "calibration-out/calibration-full.json",
  // tiers: 100 = everyone says it, 250 = common, 500 = rare, 1000 = very rare
  prompts,
};

fs.mkdirSync("content/packs", { recursive: true });
fs.writeFileSync(OUT_PATH, JSON.stringify(pack, null, 2));

console.log(`Wrote ${OUT_PATH}`);
console.log(`Prompts: ${prompts.length}`);
console.log(`Total answers: ${prompts.reduce((n, p) => n + p.answers.length, 0)}`);
if (skipped.length) {
  console.log("\nSkipped:");
  for (const s of skipped) console.log(" - " + s);
}
