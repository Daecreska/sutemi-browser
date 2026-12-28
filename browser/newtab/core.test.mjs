import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_QUICK_LINKS,
  addQuickLink,
  formatClock,
  looksLikeUrl,
  mergePrefs,
  normalizeSafeUrl,
  removeQuickLink,
  reorderQuickLinks,
  resolveOmniboxTarget,
  sanitizeQuickLinks,
  updateQuickLink,
} from './core.mjs';

test('normalizeSafeUrl allows https/http and blocks unsafe schemes', () => {
  assert.equal(normalizeSafeUrl('github.com'), 'https://github.com/');
  assert.equal(normalizeSafeUrl('http://localhost:3000/test'), 'http://localhost:3000/test');
  assert.equal(normalizeSafeUrl('javascript:alert(1)'), null);
  assert.equal(normalizeSafeUrl('data:text/html,<h1>hi</h1>'), null);
  assert.equal(normalizeSafeUrl('file:///etc/passwd'), null);
  assert.equal(normalizeSafeUrl('   '), null);
});

test('looksLikeUrl differentiates URLs from search queries', () => {
  assert.equal(looksLikeUrl('github.com/zen-browser/surfer'), true);
  assert.equal(looksLikeUrl('https://duckduckgo.com'), true);
  assert.equal(looksLikeUrl('localhost:8080'), true);
  assert.equal(looksLikeUrl('firefox privacy settings'), false);
  assert.equal(looksLikeUrl('аниме обои'), false);
});

test('resolveOmniboxTarget routes URLs directly and encodes searches', () => {
  assert.equal(resolveOmniboxTarget('github.com', 'duckduckgo'), 'https://github.com/');
  assert.equal(
    resolveOmniboxTarget('установка firefox', 'brave'),
    `https://search.brave.com/search?q=${encodeURIComponent('установка firefox')}`,
  );
  assert.equal(resolveOmniboxTarget('   ', 'duckduckgo'), null);
});

test('quick links CRUD and reorder work immutably with validation', () => {
  const initial = [...DEFAULT_QUICK_LINKS];
  const bad = addQuickLink(initial, { title: 'Evil', url: 'javascript:void(0)' });
  assert.equal(bad.ok, false);
  assert.equal(bad.links.length, initial.length);

  const emptyTitle = addQuickLink(initial, { title: ' ', url: 'https://example.com' });
  assert.equal(emptyTitle.ok, false);

  const added = addQuickLink(
    initial,
    { title: 'Mozilla', url: 'mozilla.org', glyph: 'globe' },
    () => 'mozilla',
  );
  assert.equal(added.ok, true);
  assert.equal(added.links.length, initial.length + 1);
  assert.equal(added.links.at(-1)?.url, 'https://mozilla.org/');

  const updated = updateQuickLink(added.links, 'mozilla', {
    title: 'MDN',
    url: 'developer.mozilla.org',
    glyph: 'code',
  });
  assert.equal(updated.ok, true);
  assert.equal(updated.links.find((x) => x.id === 'mozilla')?.title, 'MDN');

  const reordered = reorderQuickLinks(updated.links, 'mozilla', 'youtube');
  assert.equal(reordered[0].id, 'mozilla');
  assert.equal(reordered[1].id, 'youtube');

  const removed = removeQuickLink(reordered, 'mozilla');
  assert.equal(removed.some((x) => x.id === 'mozilla'), false);
});

test('sanitizeQuickLinks and mergePrefs guard against corrupted localStorage data', () => {
  const sanitized = sanitizeQuickLinks([
    { id: 'ok', title: 'Valid', url: 'example.com' },
    { id: 'bad', title: 'Bad', url: 'javascript:alert(1)' },
    null,
  ]);
  assert.equal(sanitized.length, 1);
  assert.equal(sanitized[0].url, 'https://example.com/');

  const prefs = mergePrefs({
    engineId: 'nonexistent',
    showMascot: false,
    customMascotDataUrl: 'javascript:alert(1)',
  });
  assert.equal(prefs.engineId, 'duckduckgo');
  assert.equal(prefs.showMascot, false);
  assert.equal(prefs.customMascotDataUrl, null);
});

test('formatClock outputs HH:MM and capitalized localized date', () => {
  const sample = new Date(2026, 11, 25, 15, 3);
  const formatted = formatClock(sample, 'ru-RU');
  assert.equal(formatted.time, '15:03');
  assert.ok(formatted.date.length > 0);
  assert.equal(formatted.date[0], formatted.date[0].toUpperCase());
});
