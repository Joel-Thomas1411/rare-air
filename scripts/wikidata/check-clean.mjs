// Fails if any file contains stray markup characters (U+3010 / U+3011) copied in from chat tools, which break answers and ids.
// Usage: node scripts/wikidata/check-clean.mjs
import fs from "node:fs";
import path from "node:path";

const BAD = /[\u3010\u3011]/;
const EXT = /\.(m?js|cjs|ts|json|html|md|ya?ml)$/;
const found = [];
const walk = (dir) => {
  if (!fs.existsSync(dir)) return;
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) { if (f.name !== "node_modules" && f.name !== ".git") walk(p); }
    else if (EXT.test(f.name) && BAD.test(fs.readFileSync(p, "utf8"))) found.push(p);
  }
};
["content", "scripts", "src", "test"].forEach(walk);
if (found.length) {
  console.error("Stray markup characters found in:\n  " + found.join("\n  "));
  process.exit(1);
}
console.log("No stray markup found.");
