// scripts/wikidata/cache.mjs
// Cache-first: fetch once from Wikidata / 【entity-Wikipedia¦canonical_name=Wikipedia】, save here, reuse forever.
// Manual fixes in this file persist — calibrate.mjs will NOT overwrite a
// cached entry that already has pageviews.
// Format per template:
//   "us-states": {
//     "updated": "2026-12-08T...",
 //     "answers": [
//       { "label": "California", "sitelinks": 312, "pageviews": 182340, "articleTitle": "California", "aliases": [] }
//     ]
//   }

import fs from "node:fs";
import path from "node:path";

const PATH = "scripts/wikidata/cache.json";

function readRaw() {
  try {
    return JSON.parse(fs.readFileSync(PATH, "utf8"));
  } catch {
    return {};
  }
}

function normaliseEntry(entry) {
  // Accept old formats: array of strings, array of { answer }, or { answers: [...] }
  if (Array.isArray(entry)) {
    return { answers: entry, updated: null };
  }
  if (entry && Array.isArray(entry.answers)) {
    return { answers: entry.answers, updated: entry.updated ?? null };
  }
  return { answers: [], updated: null };
}

export function loadCache() {
  const raw = readRaw();
  const cache = {};
  for (const [id, entry] of Object.entries(raw)) {
    const { answers, updated } = normaliseEntry(entry);
    cache[id] = {
      updated,
      answers: answers.map((a) => {
        if (typeof a === "string") {
          return { label: a, sitelinks: 0, pageviews: 0, articleTitle: a, aliases: [] };
        }
        const label = a.label ?? a.answer ?? a.text ?? "";
        return {
          label,
          sitelinks: Number(a.sitelinks ?? 0),
          pageviews: Number(a.pageviews ?? 0),
          articleTitle: a.articleTitle ?? label,
          aliases: Array.isArray(a.aliases) ? a.aliases : [],
        };
      }).filter((a) => a.label),
    };
  }
  return cache;
}

export function getCached(cache, id) {
  const entry = cache?.[id];
  if (!entry || !Array.isArray(entry.answers) || entry.answers.length === 0) return null;
  return entry;
}

export function addToCache(cache, id, answers) {
  cache[id] = {
    updated: new Date().toISOString(),
    answers: (answers || []).map((a) => {
      if (typeof a === "string") {
        return { label: a, sitelinks: 0, pageviews: 0, articleTitle: a, aliases: [] };
      }
      const label = a.label ?? a.answer ?? a.text ?? "";
      return {
        label,
        sitelinks: Number(a.sitelinks ?? 0),
        pageviews: Number(a.pageviews ?? 0),
        articleTitle: a.articleTitle ?? label,
        aliases: Array.isArray(a.aliases) ? a.aliases : [],
      };
    }).filter((a) => a.label),
  };
  fs.mkdirSync(path.dirname(PATH), { recursive: true });
  // Write atomically so a crashed run can't corrupt the cache
  const tmp = PATH + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(cache, null, 2));
  fs.renameSync(tmp, PATH);
}
