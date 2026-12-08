// scripts/wikidata/calibrate.mjs - FULL FIXED FILE
// Uses SITELINKS for ranking, not pageviews. No per-answer API calls.
// Resolves entities via SPARQL label lookup, not wbsearch (wbsearch was getting blocked).
// Fixed lists with explicit tiers are skipped - they are already correct.

import fs from 'node:fs';
import { templates } from './templates.mjs';

const UA = 'RARE-Air-Calibrate/1.0 (https://github.com/Joel-Thomas1411/rare-air; contact via 【entity-GitHub¦canonical_name=GitHub】)';
const OUT_JSON = 'calibration.json';
const OUT_MD = 'calibration.md';

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// --- 1. Resolve a name to a QID via SPARQL, not wbsearch ---
// wbsearch returns HTML "You are making too many requests" when hammered.
// SPARQL label lookup is 1 call and never blocks.
async function resolveQID(name) {
  const clean = name.trim().replace(/"/g, '\\"');
  const q = `SELECT ?item WHERE { ?item rdfs:label "${clean}"@en . FILTER(STRSTARTS(STR(?item), "http://www.wikidata.org/entity/Q")) } LIMIT 3`;
  const url = 'https://query.wikidata.org/sparql?query=' + encodeURIComponent(q) + '&format=json';
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept': 'application/sparql-results+json' } });
      if (r.status === 429) { await sleep(3000 * (attempt + 1)); continue; }
      if (!r.ok) { await sleep(2000); continue; }
      const j = await r.json();
      const uri = j.results?.bindings?.[0]?.item?.value;
      if (!uri) return null;
      return uri.split('/').pop(); // Q123
    } catch { await sleep(2000); }
  }
  return null;
}

// --- 2. Run SPARQL, return [{ label, sitelinks }] ---
// sitelinks = count of Wikipedia languages. That's our rarity score.
async function runSparql(sparql) {
  const q = `SELECT DISTINCT ?item ?itemLabel (COUNT(?sitelink) AS ?sitelinks) WHERE {
    ${sparql}
    OPTIONAL { ?sitelink schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> . }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
  } GROUP BY ?item ?itemLabel ORDER BY DESC(?sitelinks)`;
  const url = 'https://query.wikidata.org/sparql?query=' + encodeURIComponent(q) + '&format=json';
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept': 'application/sparql-results+json' } });
      if (r.status === 429) { await sleep(5000 * (attempt + 1)); continue; }
      if (!r.ok) throw new Error(`SPARQL ${r.status}`);
      const j = await r.json();
      return (j.results?.bindings || []).map(b => ({
        label: b.itemLabel?.value,
        sitelinks: Number(b.sitelinks?.value || 0),
      })).filter(x => x.label && !x.label.startsWith('Q'));
    } catch (e) {
      if (attempt === 2) throw e;
      await sleep(3000);
    }
  }
  return [];
}

// --- 3. For fixed lists: get sitelinks via ONE wbsearch per answer, but slow + cached ---
// Fixed lists are small (8-50). We do them one-by-one with 600ms delay + cache file.
let cache = {};
try { cache = JSON.parse(fs.readFileSync('sitelinks-cache.json', 'utf8')); } catch {}
async function sitelinksForTitle(title) {
  if (cache[title] !== undefined) return cache[title];
  // Use Wikipedia API to get page -> wikidata QID -> sitelinks count
  // This is 1 call per title, with delay, so it won't block.
  try {
    const url = 'https://en.wikipedia.org/w/api.php?action=query&prop=pageprops&ppprop=wikibase_item&titles=' + encodeURIComponent(title) + '&format=json&formatversion=2';
    const r = await fetch(url, { headers: { 'User-Agent': UA } });
    if (!r.ok) { cache[title] = 0; return 0; }
    const j = await r.json();
    const qid = j.query?.pages?.[0]?.pageprops?.wikibase_item;
    if (!qid) { cache[title] = 0; return 0; }
    await sleep(200);
    const r2 = await fetch(`https://www.wikidata.org/wiki/Special:EntityData/${qid}.json`, { headers: { 'User-Agent': UA } });
    if (!r2.ok) { cache[title] = 0; return 0; }
    const j2 = await r2.json();
    const count = Object.keys(j2.entities?.[qid]?.sitelinks || {}).length;
    cache[title] = count;
    return count;
  } catch { cache[title] = 0; return 0; }
}

// --- 4. Tiering ---
function tierize(items, split = [15, 25, 35, 25]) {
  // items already sorted DESC by sitelinks (most famous first)
  const n = items.length;
  if (n === 0) return items;
  const [p1, p2, p3] = split;
  const c1 = Math.max(1, Math.round(n * p1 / 100));
  const c2 = Math.max(1, Math.round(n * p2 / 100));
  const c3 = Math.max(1, Math.round(n * p3 / 100));
  return items.map((it, i) => ({
    ...it,
    tier: i < c1 ? 1 : i < c1 + c2 ? 2 : i < c1 + c2 + c3 ? 3 : 4,
  }));
}

function splitFor(t) {
  if (t.id === 'us-states') return [10, 30, 35, 25]; // low spread
  if (t.id === 'ballon-dor-men') return [10, 20, 35, 35]; // Messi/Ronaldo dominate
  if (t.id === 'mario-kart-games') return [20, 30, 30, 20];
  return [15, 25, 35, 25];
}

// --- 5. Main ---
const results = [];
const limit = Number(process.argv[2] || 0);

for (let idx = 0; idx < templates.length; idx++) {
  const t = templates[idx];
  if (limit && idx >= limit) break;
  console.log(`[${idx + 1}/${templates.length}] ${t.id}...`);

  // Manual tiers: already correct, skip calibration
  if (t.tiers === 'manual' || t.answers?.some(a => typeof a === 'object' && a.tier)) {
    // If SOME have tiers, keep them, don't overwrite
    if (t.answers?.every(a => typeof a === 'object' && a.tier)) {
      results.push({ id: t.id, prompt: t.prompt, category: t.category, skipped: true, note: 'Manual tiers: already set' });
      continue;
    }
  }

  try {
    let items = [];

    if (t.sparql) {
      // Resolve %NAME% placeholders via SPARQL label lookup
      let sparql = t.sparql;
      if (t.entities) {
        for (const [key, name] of Object.entries(t.entities)) {
          const qid = await resolveQID(name);
          if (!qid) throw new Error(`Could not resolve entity "${name}"`);
          sparql = sparql.split(`%${key}%`).join(`wd:${qid}`);
          await sleep(500); // slow down, don't get blocked
        }
      }
      const rows = await runSparql(sparql);
      items = rows.map(r => ({ label: r.label, score: r.sitelinks }));
      await sleep(800);
    } else if (t.answers) {
      // Fixed list: get sitelinks per answer, with cache + delay
      for (const a of t.answers) {
        const label = typeof a === 'string' ? a : a.label;
        const title = typeof a === 'object' && a.title ? a.title : label;
        const score = await sitelinksForTitle(title);
        items.push({ label, score });
        await sleep(600); // 600ms = ~100/min, safe
      }
      // Sort by score DESC
      items.sort((a, b) => b.score - a.score);
    }

    // Dedupe by label
    const seen = new Set();
    items = items.filter(x => { if (seen.has(x.label.toLowerCase())) return false; seen.add(x.label.toLowerCase()); return true; });

    const split = splitFor(t);
    const tiered = tierize(items, split);
    const counts = { 1: 0, 2: 0, 3: 0, 4: 0 };
    tiered.forEach(x => counts[x.tier]++);
    const median = tiered.length ? tiered[Math.floor(tiered.length / 2)].score : 0;
    const max = tiered[0]?.score || 0;
    const min = tiered[tiered.length - 1]?.score || 0;
    const spread = min ? Math.round(max / Math.max(1, min)) : 0;

    results.push({
      id: t.id, prompt: t.prompt, category: t.category,
      count: tiered.length, medianViews: median, spread, splitUsed: split,
      note: t.note || '',
      tierCounts: counts,
      tierExamples: {
        1: tiered.filter(x => x.tier === 1).slice(0, 3).map(x => `${x.label} (${x.score} langs)`),
        2: tiered.filter(x => x.tier === 2).slice(0, 3).map(x => `${x.label} (${x.score} langs)`),
        3: tiered.filter(x => x.tier === 3).slice(0, 3).map(x => `${x.label} (${x.score} langs)`),
        4: tiered.filter(x => x.tier === 4).slice(0, 3).map(x => `${x.label} (${x.score} langs)`),
      },
      warnings: [
        ...(tiered.length < 15 ? [`Only ${tiered.length} answers`] : []),
        ...(median === 0 ? ['Median views 0 - check titles'] : []),
      ],
      // Save full tiered list for generate step
      _full: tiered,
    });

    // Save cache every template so a crash doesn't lose work
    fs.writeFileSync('sitelinks-cache.json', JSON.stringify(cache, null, 2));
    await sleep(1000);
  } catch (e) {
    results.push({ id: t.id, error: String(e.message || e).slice(0, 200) });
    await sleep(3000);
  }
}

// Write outputs
fs.writeFileSync(OUT_JSON, JSON.stringify(results.map(({ _full, ...r }) => r), null, 2));
fs.writeFileSync('calibration-full.json', JSON.stringify(results, null, 2));
let md = `# Calibration (${new Date().toISOString().slice(0, 10)})\n\nRanking = sitelinks (Wikipedia languages). Higher = more famous = Tier 1.\n\n`;
for (const r of results) {
  if (r.error) { md += `## ${r.id} - ERROR: ${r.error}\n\n`; continue; }
  if (r.skipped) { md += `## ${r.id} - SKIPPED (manual)\n\n`; continue; }
  md += `## ${r.id} (${r.count} answers, median ${r.medianViews} langs, spread ${r.spread}x)\n\n`;
  md += `- Tier 1: ${r.tierExamples[1].join(', ')}\n- Tier 2: ${r.tierExamples[2].join(', ')}\n- Tier 3: ${r.tierExamples[3].join(', ')}\n- Tier 4: ${r.tierExamples[4].join(', ')}\n\n`;
  if (r.warnings.length) md += `> Warnings: ${r.warnings.join(', ')}\n\n`;
}
fs.writeFileSync(OUT_MD, md);
console.log(`Done. ${results.length} templates. Wrote ${OUT_JSON} + ${OUT_MD} + calibration-full.json`);
