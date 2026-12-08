cat > scripts/wikidata/calibrate.mjs <<'EOF'
import fs from 'node:fs';
import path from 'node:path';
import { templates } from './templates.mjs';

const UA = 'RARE-Air-Game/1.0 (https://github.com/Joel-Thomas1411/rare-air)';
const OUT_DIR = process.env.OUT_DIR || 'calibration-out';
const LIMIT = parseInt(process.env.LIMIT || '0', 10);

// Per-template overrides for YOUR 17 templates
// If a template isn't here, it uses the default 15/25/35/25 split
const OVERRIDES = {
  // Small, flat popularity - need tighter top tier or everyone feels Tier 2
  'us-states': { split: [10, 30, 35, 25], note: 'Low spread: California vs Wyoming ~3x' },
  'african-countries': { split: [15, 25, 35, 25], note: 'High spread: Egypt vs Eswatini ~40x, default works' },
  'us-presidents': { split: [15, 25, 35, 25], note: 'People: Washington/Lincoln vs Fillmore/Pierce' },
  '【entity-nba-teams¦canonical_name=NBA】': { split: [20, 30, 30, 20], note: 'Only 30 teams, need bigger Tier 1 or 【entity-Lakers¦canonical_name=Lakers】/【entity-Celtics¦canonical_name=Celtics】 only' },
  'nba-mvp': { split: [15, 25, 35, 25] },
  'nba-finals-mvp': { split: [15, 25, 35, 25] },
  '【entity-ballon-dor-men¦canonical_name=Ballon d'Or】': { split: [10, 20, 35, 35], note: '【entity-Messi¦canonical_name=Messi】/【entity-Ronaldo¦canonical_name=Ronaldo】 dominate, push more to Tier 4' },
  'english-league-champions': { split: [15, 25, 35, 25], note: 'Fixed list, use title for pageviews' },
  'atp-world-no-1': { split: [15, 25, 35, 25], note: 'Fixed list, 29 players' },
  'ghibli-films': { split: [20, 30, 30, 20], note: 'Films: use sitelinks not pageviews if Totoro spikes' },
  'nolan-films': { split: [20, 30, 30, 20], note: 'Only ~12 films, need bigger tiers' },
  'spielberg-films': { split: [15, 25, 35, 25] },
  'beatles-studio-albums': { split: [20, 30, 30, 20], note: 'Only ~13 albums' },
  '【entity-taylor-swift-studio-albums¦canonical_name=Taylor Swift】': { split: [20, 30, 30, 20], note: 'Only ~11 albums' },
  'mario-kart-games': { split: [20, 30, 30, 20], note: 'Only ~12 games' },
  // Manual - calibration should SKIP these, not try to fix them
  'python-keywords': { skip: true, note: 'Manual tiers: if/for/def are Tier 1 by design' },
  'http-methods': { skip: true, note: 'Manual tiers: GET/POST are Tier 1 by design' },
};

async function wbSearch(name) {
  const url = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(name)}&language=en&format=json&limit=1`;
  const r = await fetch(url, { headers: { 'User-Agent': UA } });
  const j = await r.json();
  return j.search?.[0]?.id;
}
async function runSparql(sparql) {
  const url = `https://query.wikidata.org/sparql?query=${encodeURIComponent(sparql)}&format=json`;
  const r = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': UA } });
  if (!r.ok) throw new Error(`SPARQL ${r.status}`);
  const j = await r.json();
  return j.results.bindings.map(b => b.item.value.split('/').pop());
}
async function fetchEntities(qids) {
  const out = {};
  for (let i = 0; i < qids.length; i += 50) {
    const chunk = qids.slice(i, i + 50);
    const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${chunk.join('|')}&props=labels|sitelinks&languages=en&format=json`;
    const r = await fetch(url, { headers: { 'User-Agent': UA } });
    const j = await r.json();
    for (const [qid, ent] of Object.entries(j.entities || {})) {
      out[qid] = { label: ent.labels?.en?.value || '', sitelinks: Object.keys(ent.sitelinks || {}).length };
    }
    await new Promise(r => setTimeout(r, 200));
  }
  return out;
}
async function pageviews(title) {
  const t = encodeURIComponent(title.replace(/ /g, '_'));
  const url = `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/all-agents/${t}/monthly/20250101/20251201`;
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA } });
    if (!r.ok) return 0;
    const j = await r.json();
    return (j.items || []).reduce((s, x) => s + x.views, 0);
  } catch { return 0; }
}
function pct(sorted, p) { return sorted[Math.min(sorted.length-1, Math.floor(p/100*sorted.length))] || 0; }

async function calibrateOne(t) {
  const override = OVERRIDES[t.id] || { split: [15, 25, 35, 25] };
  console.log(`\n→ ${t.id}: ${t.prompt} ${override.skip ? '(SKIP - manual)' : ''}`);

  if (override.skip) {
    return { id: t.id, prompt: t.prompt, category: t.category, skipped: true, note: override.note };
  }

  let items = [];
  if (t.answers) {
    // YOUR fixed lists: english-league-champions, atp-world-no-1
    // Use `title` for pageviews, NOT label - e.g. "Arsenal F.C." not "Arsenal"
    for (const a of t.answers) {
      const label = typeof a === 'string' ? a : a.label;
      const title = (typeof a === 'object' && a.title) ? a.title : label;
      items.push({ label, title });
    }
  } else {
    let sparql = t.sparql;
    if (t.entities) {
      for (const [key, name] of Object.entries(t.entities)) {
        const qid = await wbSearch(name);
        sparql = sparql.replaceAll(`%${key}%`, qid);
        console.log(`  ${key} "${name}" -> ${qid}`);
      }
    }
    const qids = await runSparql(sparql);
    const ents = await fetchEntities(qids);
    for (const qid of qids) {
      const e = ents[qid];
      if (e?.label) items.push({ label: e.label, title: e.label, sitelinks: e.sitelinks });
    }
  }

  console.log(`  fetching pageviews for ${items.length}...`);
  for (const it of items) {
    it.views = await pageviews(it.title);
    await new Promise(r => setTimeout(r, 50));
  }

  const viewsSorted = [...items.map(i=>i.views)].sort((a,b)=>a-b);
  const spread = viewsSorted[viewsSorted.length-1] / Math.max(1, viewsSorted[0]);
  const median = pct(viewsSorted, 50);

  // Apply THIS template's split, not global
  const [s1, s2, s3] = override.split; // s4 = rest
  const sorted = [...items].sort((a,b)=>b.views-a.views);
  const tierCounts = {1:0,2:0,3:0,4:0};
  const examples = {1:[],2:[],3:[],4:[]};
  sorted.forEach((it, i) => {
    const p = (i / sorted.length) * 100;
    const tier = p < s1 ? 1 : p < s1+s2 ? 2 : p < s1+s2+s3 ? 3 : 4;
    tierCounts[tier]++;
    if (examples[tier].length < 3) examples[tier].push(`${it.label} (${it.views.toLocaleString()})`);
  });

  const warnings = [];
  if (items.length < 20) warnings.push(`Only ${items.length} answers`);
  if (spread < 5) warnings.push(`Low spread ${Math.round(spread)}x - tiers will feel flat`);
  if (median === 0) warnings.push(`Median views 0 - check titles`);

  console.log(`  count=${items.length} median=${median} spread=${Math.round(spread)}x tiers=${JSON.stringify(tierCounts)}`);
  if (warnings.length) console.log(`  ⚠ ${warnings.join(' | ')}`);

  return {
    id: t.id, prompt: t.prompt, category: t.category,
    count: items.length, medianViews: median, spread: Math.round(spread),
    splitUsed: override.split, note: override.note || '',
    tierCounts, tierExamples: examples, warnings,
  };
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const toRun = LIMIT > 0 ? templates.slice(0, LIMIT) : templates;
  console.log(`Calibrating ${toRun.length}/${templates.length} of YOUR templates`);

  const results = [];
  for (const t of toRun) {
    try { results.push(await calibrateOne(t)); }
    catch (e) { console.error(`  ✗ ${t.id}: ${e.message}`); results.push({ id: t.id, error: e.message }); }
  }

  let md = `# Calibration — ${new Date().toISOString().slice(0,10)}\n\n| Template | Count | Median | Spread | Split Used | Tiers 1/2/3/4 | Notes |\n|---|---|---|---|---|---|---|\n`;
  for (const r of results) {
    if (r.error) { md += `| ${r.id} | - | - | - | - | - | ERROR ${r.error} |\n`; continue; }
    if (r.skipped) { md += `| ${r.id} | - | - | - | - | - | SKIPPED: ${r.note} |\n`; continue; }
    md += `| ${r.id} | ${r.count} | ${r.medianViews} | ${r.spread}x | ${r.splitUsed.join('/')} | ${r.tierCounts[1]}/${r.tierCounts[2]}/${r.tierCounts[3]}/${r.tierCounts[4]} | ${r.warnings.join('; ') || r.note} |\n`;
  }
  md += `\n## Examples\n\n`;
  for (const r of results) {
    if (!r.tierExamples) continue;
    md += `### ${r.id} — ${r.prompt}\n`;
    for (const tier of [1,2,3,4]) md += `- Tier ${tier}: ${r.tierExamples[tier].join(', ')}\n`;
    md += `\n`;
  }

  fs.writeFileSync(path.join(OUT_DIR, 'calibration.json'), JSON.stringify(results, null, 2));
  fs.writeFileSync(path.join(OUT_DIR, 'calibration.md'), md);
  console.log(`\n✅ Wrote ${OUT_DIR}/calibration.md`);
}
main().catch(e => { console.error(e); process.exit(1); });
EOF
node --check scripts/wikidata/calibrate.mjs && echo ok
