// Visual preference only. Never changes game clocks, answers or account state.
export const motionStorageKey = "rare:calmer-sky";

export function createMotionPreference({ storage, media, root, events } = {}) {
  const read = () => {
    try { return JSON.parse(storage?.getItem(motionStorageKey) ?? "false") === true; }
    catch { return false; }
  };
  let manual = read();
  let signature = "";
  const listeners = new Set();
  const state = () => ({ manual, system: Boolean(media?.matches), reduced: manual || Boolean(media?.matches) });
  const apply = () => {
    const value = state();
    root?.classList?.toggle?.("calmer-sky", value.reduced);
    if (root?.dataset) root.dataset.skyMotion = value.reduced ? "calm" : "full";
    const next = JSON.stringify(value);
    if (next === signature) return;
    signature = next;
    for (const listener of listeners) listener(value);
  };
  const onStorage = event => {
    if (event.key !== motionStorageKey && event.key !== null) return;
    manual = read();
    apply();
  };
  media?.addEventListener?.("change", apply);
  events?.addEventListener?.("storage", onStorage);
  apply();
  return {
    state,
    setManual(enabled) {
      manual = Boolean(enabled);
      try { storage?.setItem(motionStorageKey, JSON.stringify(manual)); } catch { /* Session preference still works. */ }
      apply();
    },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    destroy() {
      media?.removeEventListener?.("change", apply);
      events?.removeEventListener?.("storage", onStorage);
      listeners.clear();
    },
  };
}

let storage;
try { storage = globalThis.localStorage; } catch { /* Privacy mode can deny the getter. */ }
export const motionPreference = createMotionPreference({
  storage,
  media: globalThis.matchMedia?.("(prefers-reduced-motion: reduce)"),
  root: globalThis.document?.documentElement,
  events: globalThis.window,
});
