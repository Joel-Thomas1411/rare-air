// Scorecard choice only; invitation links and game state are independent.
export const shareLinkStorageKey = "rare:share-link";

export function createSharePreference({ storage, events } = {}) {
  const read = () => {
    try { return JSON.parse(storage?.getItem(shareLinkStorageKey) ?? "true") !== false; }
    catch { return true; }
  };
  let includeLink = read();
  const listeners = new Set();
  const apply = value => {
    includeLink = value;
    for (const listener of listeners) listener(includeLink);
  };
  const onStorage = event => {
    if (event.key === shareLinkStorageKey || event.key === null) apply(read());
  };
  events?.addEventListener?.("storage", onStorage);
  return {
    includesLink: () => includeLink,
    setIncludeLink(value) {
      const enabled = Boolean(value);
      try { storage?.setItem(shareLinkStorageKey, JSON.stringify(enabled)); } catch { /* Session choice remains usable. */ }
      apply(enabled);
    },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    destroy() { events?.removeEventListener?.("storage", onStorage); listeners.clear(); },
  };
}

export function formatFlightShare(lines, link, includeLink = true) {
  return (includeLink ? [...lines, link] : lines).join("\n");
}

let storage;
try { storage = globalThis.localStorage; } catch { /* Storage getter may be denied. */ }
export const sharePreference = createSharePreference({ storage, events: globalThis.window });
