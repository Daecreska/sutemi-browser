import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CHANGELOG_ENTRIES,
  CURRENT_VERSION,
  compareSemver,
  evaluateUpdateCheck,
  isValidHttpsFeedUrl,
  sanitizeUpdateConfig,
} from './model.mjs';

test('compareSemver orders versions properly', () => {
  assert.equal(compareSemver('0.4.0', '0.3.0'), 1);
  assert.equal(compareSemver('0.4.0', '0.4.0'), 0);
  assert.equal(compareSemver('0.4.0', '0.4.1'), -1);
  assert.equal(compareSemver('v1.0.0', '0.9.9'), 1);
});

test('changelog covers 0.1 through 0.4 in descending order', () => {
  const versions = CHANGELOG_ENTRIES.map((e) => e.version);
  assert.deepEqual(versions, ['0.4.0', '0.3.0', '0.2.0', '0.1.0']);
  assert.equal(versions[0], CURRENT_VERSION);
  for (const entry of CHANGELOG_ENTRIES) {
    assert.ok(entry.title.length > 0);
    assert.ok(entry.highlights.length >= 3);
  }
});

test('evaluateUpdateCheck honestly reports unconfigured when feedUrl is empty', () => {
  const res = evaluateUpdateCheck({ feedUrl: '' });
  assert.equal(res.status, 'unconfigured');
  assert.equal(res.availableVersion, null);
  assert.ok(!/последняя версия|актуальная версия/i.test(res.detail));
});

test('evaluateUpdateCheck rejects non-https feed URLs', () => {
  assert.equal(isValidHttpsFeedUrl('http://example.com/update.xml'), false);
  assert.equal(isValidHttpsFeedUrl('javascript:alert(1)'), false);
  assert.equal(isValidHttpsFeedUrl('https://github.com/org/sutemi/releases/latest/download/update.xml'), true);

  const res = evaluateUpdateCheck({ feedUrl: 'http://insecure.example/update.xml' });
  assert.equal(res.status, 'invalid-url');
});

test('evaluateUpdateCheck handles signed update available and up-to-date responses', () => {
  const cfg = sanitizeUpdateConfig({
    currentVersion: '0.4.0',
    feedUrl: 'https://github.com/org/sutemi/releases/latest/download/feed.json',
    allowUnsignedInstall: true,
  });
  assert.equal(cfg.allowUnsignedInstall, false);

  const avail = evaluateUpdateCheck(cfg, { version: '0.4.1' });
  assert.equal(avail.status, 'update-available');
  assert.equal(avail.availableVersion, '0.4.1');

  const current = evaluateUpdateCheck(cfg, { version: '0.4.0' });
  assert.equal(current.status, 'up-to-date');

  const offline = evaluateUpdateCheck(cfg, null);
  assert.equal(offline.status, 'network-unavailable');
});
