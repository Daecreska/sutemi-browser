import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EPHEMERAL_CLEAR_DATA_CATEGORIES,
  cleanClipboardText,
  cleanTrackingUrl,
  getEphemeralHonestyNotice,
  isEphemeralClickShortcut,
  isEphemeralEnterShortcut,
  resolveEphemeralLaunchStrategy,
} from './ephemeral.mjs';

test('cleanTrackingUrl strips Google partner and ad trackers while preserving search params', () => {
  const input =
    'https://www.google.com/search?client=firefox-b-d&channel=entpr&q=sutemi&udm=50&hl=ru&ei=abc&ved=def&sxsrf=ghi&utm_source=x&fbclid=1&gclid=2&si=3&igsh=4&start=10';
  const res = cleanTrackingUrl(input);
  assert.equal(res.changed, true);
  assert.equal(res.url, 'https://www.google.com/search?q=sutemi&udm=50&hl=ru&start=10');
  assert.ok(res.removed.includes('client'));
  assert.ok(res.removed.includes('utm_source'));
  assert.ok(res.removed.includes('fbclid'));
  assert.ok(res.removed.includes('igsh'));
});

test('cleanTrackingUrl upgrades Google tbm=isch to udm=2 and blocks unsafe schemes', () => {
  const img = cleanTrackingUrl('https://www.google.com/search?q=anime&tbm=isch&hl=ru');
  assert.equal(img.url, 'https://www.google.com/search?q=anime&hl=ru&udm=2');

  const js = cleanTrackingUrl('javascript:alert(1)');
  assert.equal(js.changed, false);
  assert.equal(js.url, 'javascript:alert(1)');
});

test('cleanClipboardText cleans single URLs and leaves plain text untouched', () => {
  const urlRes = cleanClipboardText('https://example.com/post?utm_medium=social&si=xyz&id=42');
  assert.equal(urlRes.changed, true);
  assert.equal(urlRes.text, 'https://example.com/post?id=42');

  const plainRes = cleanClipboardText('Обычный текст с ?utm_source=test внутри');
  assert.equal(plainRes.changed, false);
  assert.equal(plainRes.text, 'Обычный текст с ?utm_source=test внутри');
});

test('resolveEphemeralLaunchStrategy falls back to private window when strict or module unavailable', () => {
  assert.equal(
    resolveEphemeralLaunchStrategy({ preferredMode: 'private-window', moduleReady: true, hasContextId: true }).strategy,
    'private_window',
  );
  assert.equal(
    resolveEphemeralLaunchStrategy({ preferredMode: 'container', moduleReady: false, hasContextId: true }).strategy,
    'private_window',
  );
  assert.equal(
    resolveEphemeralLaunchStrategy({ preferredMode: 'container', moduleReady: true, hasContextId: false }).strategy,
    'private_window',
  );
  assert.equal(
    resolveEphemeralLaunchStrategy({ preferredMode: 'container', moduleReady: true, hasContextId: true }).strategy,
    'container_tab',
  );
});

test('ephemeral honesty notice and clearData categories match contract', () => {
  assert.match(getEphemeralHonestyNotice('https://www.google.com/search?q=hi&udm=50'), /серверам Google/i);
  assert.match(getEphemeralHonestyNotice('https://example.com'), /in-memory/i);
  for (const cat of ['cookies', 'localStorage', 'sessionStorage', 'IndexedDB', 'cache', 'serviceWorkers', 'imageCache', 'fontCache']) {
    assert.ok(EPHEMERAL_CLEAR_DATA_CATEGORIES.includes(cat));
  }
  assert.equal(isEphemeralClickShortcut({ altKey: true, button: 1 }), true);
  assert.equal(isEphemeralClickShortcut({ altKey: false, button: 1 }), false);
  assert.equal(isEphemeralEnterShortcut({ altKey: true, key: 'Enter' }), true);
});
