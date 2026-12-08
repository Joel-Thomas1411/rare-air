// scripts/wikidata/cache.mjs
import fs from "node:fs";

const CACHE_PATH = new URL("./cache.json", import.meta.url);

export function loadCache() {
  try {
    return JSON.parse(fs.readFileSync(CACHE_PATH, "utf8"));
  } catch {
    return {};
  }
}

export function saveCache(cache) {
  fs.writeFileSync(CACHE_PATH, JSON.stringify(cache, null, 2) + "\n");
}

export function getCached(cache, templateId) {
  return cache[templateId] || null;
}

export function addToCache(cache, templateId, answers) {
  cache[templateId] = {
    updated: new Date().toISOString().split("T")[0],
    answers: answers
  };
  saveCache(cache);
  return cache;
}
