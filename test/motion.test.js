import test from 'node:test';
import assert from 'node:assert/strict';
import { createMotionPreference, motionStorageKey } from '../public/motion.js';

function fixture(initial = null, system = false, denied = false) {
  const values = new Map(initial === null ? [] : [[motionStorageKey, initial]]);
  const classes = new Set();
  const root = { dataset: {}, classList: { toggle(name, on) { on ? classes.add(name) : classes.delete(name); } } };
  const media = new EventTarget(); media.matches = system;
  const events = new EventTarget();
  const storage = {
    getItem(key) { if (denied) throw Error('denied'); return values.get(key) ?? null; },
    setItem(key, value) { if (denied) throw Error('denied'); values.set(key, value); },
  };
  const preference = createMotionPreference({ storage, media, root, events });
  return { preference, media, events, root, classes, values, storage };
}

test('system reduced motion wins, then restores the saved manual choice', () => {
  const f = fixture('false', true);
  assert.deepEqual(f.preference.state(), { manual: false, system: true, reduced: true });
  f.preference.setManual(false);
  assert.equal(f.root.dataset.skyMotion, 'calm');
  f.media.matches = false; f.media.dispatchEvent(new Event('change'));
  assert.equal(f.root.dataset.skyMotion, 'full');
  f.preference.setManual(true);
  f.media.matches = true; f.media.dispatchEvent(new Event('change'));
  f.media.matches = false; f.media.dispatchEvent(new Event('change'));
  assert.equal(f.root.dataset.skyMotion, 'calm');
});

test('manual preference survives another controller, without storing gameplay data', () => {
  const f = fixture(); f.preference.setManual(true);
  assert.deepEqual([...f.values.entries()], [[motionStorageKey, 'true']]);
  const restored = createMotionPreference({ storage: f.storage });
  assert.equal(restored.state().reduced, true);
  restored.setManual(false);
  assert.equal(f.values.get(motionStorageKey), 'false');
});

test('blocked or malformed storage does not prevent a session preference', () => {
  for (const initial of ['corrupt', 'null', '"true"']) assert.equal(fixture(initial).preference.state().manual, false);
  const f = fixture(null, false, true); f.preference.setManual(true);
  assert.equal(f.preference.state().reduced, true);
  assert.equal(f.classes.has('calmer-sky'), true);
});

test('other tabs can change or clear the preference; unrelated storage is ignored', () => {
  const f = fixture(); f.values.set(motionStorageKey, 'true');
  const event = key => Object.assign(new Event('storage'), { key });
  f.events.dispatchEvent(event('other'));
  assert.equal(f.preference.state().reduced, false);
  f.events.dispatchEvent(event(motionStorageKey));
  assert.equal(f.preference.state().reduced, true);
  f.values.clear(); f.events.dispatchEvent(event(null));
  assert.equal(f.preference.state().reduced, false);
});

test('subscribers get actual state changes and are released on cleanup', () => {
  const f = fixture(); let changes = 0;
  const stop = f.preference.subscribe(() => changes++);
  f.preference.setManual(true); f.preference.setManual(true);
  assert.equal(changes, 1);
  stop(); f.preference.setManual(false); assert.equal(changes, 1);
  f.preference.destroy(); f.media.matches = true; f.media.dispatchEvent(new Event('change'));
  assert.equal(f.root.dataset.skyMotion, 'full');
});
