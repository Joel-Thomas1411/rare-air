import test from 'node:test';
import assert from 'node:assert/strict';
import { createSharePreference, formatFlightShare, shareLinkStorageKey } from '../public/sharing.js';

function fixture() {
  const values = new Map();
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  return { values, storage, events: new EventTarget() };
}

test('scorecard link choice defaults on, persists off/on and does not alter score lines or localized link', () => {
  const f = fixture();
  let p = createSharePreference(f);
  const lines = ['RARE FLIGHT ↗ · Offline practice', '⬜🟩🟪🟨⬛', '2,000 m above the everyday', 'How high can you go?'];
  const link = 'https://krillionunlimited.top/ko/';
  assert.equal(formatFlightShare(lines, link, p.includesLink()), lines.join('\n') + '\n' + link);
  p.setIncludeLink(false); p.destroy(); p = createSharePreference(f);
  assert.equal(formatFlightShare(lines, link, p.includesLink()), lines.join('\n'));
  assert.equal(lines.length, 4);
  p.setIncludeLink(true); p.destroy(); p = createSharePreference(f);
  assert.equal(p.includesLink(), true);
  p.destroy();
});

test('denied or malformed storage retains compatible defaults and a session-only opt-out', () => {
  const denied = { getItem() { throw Error('Denied'); }, setItem() { throw Error('Denied'); } };
  for (const storage of [undefined, denied, {getItem: () => '{broken'}]) {
    const p = createSharePreference({storage});
    assert.equal(p.includesLink(), true);
    p.setIncludeLink(false);
    assert.equal(p.includesLink(), false);
    p.destroy();
  }
});

test('another tab preference and storage clear refresh an open control, without unrelated storage changes', () => {
  const f = fixture(), p = createSharePreference(f), observed = [];
  const unsubscribe = p.subscribe(value => observed.push(value));
  const change = key => { const event = new Event('storage'); Object.defineProperty(event, 'key', {value:key}); f.events.dispatchEvent(event); };
  f.values.set(shareLinkStorageKey, 'false'); change('rare:language');
  assert.equal(p.includesLink(), true);
  change(shareLinkStorageKey); assert.equal(p.includesLink(), false);
  f.values.clear(); change(null); assert.equal(p.includesLink(), true);
  assert.deepEqual(observed, [false, true]);
  unsubscribe(); p.destroy(); change(null); assert.deepEqual(observed, [false, true]);
});
