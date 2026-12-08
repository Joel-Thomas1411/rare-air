// scripts/wikidata/generate.mjs
// Turns calibration-out/calibration-full.json into content/packs/wikidata-pack.json
import fs from "node:fs";

const cal = JSON.parse(fs.readFileSync("calibration-out/calibration-full.json", "utf8"));
const prompts = [];

for (const [id, data] of Object.entries(cal)) {
  const answers = (data.answers || []).map(a => ({
    text: typeof a === "string" ? a : a.answer,
    tier: typeof a === "string" ? 500 : (a.tier || 500)
  }));
  if (!answers.length) continue;
  prompts.push({
    id: "wikidata-" + id,
    prompt: data.prompt,
    category: data.category || "MIXED",
    answers: answers
  });
}

fs.mkdirSync("content/packs", { recursive: true });
fs.writeFileSync("content/packs/wikidata-pack.json", JSON.stringify({ name: "Wikidata Pack", prompts }, null, 2));
console.log("Wrote content/packs/wikidata-pack.json with", prompts.length, "prompts");
