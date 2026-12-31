import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SUTEMI_PACK_MAX_ARCHIVE_BYTES,
  validatePackEntryPath,
  validateSutemiPackArchive,
} from './sutemi-pack.mjs';

const VALID_MANIFEST = {
  format: 'sutemi-pack',
  schemaVersion: 1,
  id: 'midnight-lavender-sample',
  name: 'Лавандовый минимализм',
  author: 'User',
  license: 'personal-use',
  accentHex: '#b4a0f5',
  mode: 'single',
  files: {
    open: 'open.avif',
    blink: 'blink.avif',
    foreground: 'fg.webp',
    preview: 'preview.webp',
  },
  animation: { breathing: true, parallax: true, blinkIntervalMs: 5200 },
};

test('validatePackEntryPath allows static images and manifest, blocks scripts/video/Zip-Slip', () => {
  assert.equal(validatePackEntryPath('manifest.json', 512).ok, true);
  assert.equal(validatePackEntryPath('open.avif', 1024).ok, true);
  assert.equal(validatePackEntryPath('fg.webp', 2048).ok, true);

  assert.equal(validatePackEntryPath('../evil.webp').ok, false);
  assert.equal(validatePackEntryPath('/etc/passwd').ok, false);
  assert.equal(validatePackEntryPath('sub/open.webp').ok, false);
  assert.equal(validatePackEntryPath('payload.js').ok, false);
  assert.equal(validatePackEntryPath('index.html').ok, false);
  assert.equal(validatePackEntryPath('icon.svg').ok, false);
  assert.equal(validatePackEntryPath('loop.gif').ok, false);
  assert.equal(validatePackEntryPath('bg.mp4').ok, false);
  assert.equal(validatePackEntryPath('model.moc3').ok, false);
  assert.equal(validatePackEntryPath('nested.sutemi-pack').ok, false);
});

test('validateSutemiPackArchive accepts valid archive and rejects oversized/missing-entry packs', () => {
  const validEntries = [
    { name: 'manifest.json', size: 400 },
    { name: 'open.avif', size: 120_000 },
    { name: 'blink.avif', size: 118_000 },
    { name: 'fg.webp', size: 95_000 },
    { name: 'preview.webp', size: 18_000 },
  ];
  const ok = validateSutemiPackArchive({
    totalArchiveBytes: 400_000,
    entries: validEntries,
    manifest: VALID_MANIFEST,
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.manifest.accentHex, '#b4a0f5');

  const tooBig = validateSutemiPackArchive({
    totalArchiveBytes: SUTEMI_PACK_MAX_ARCHIVE_BYTES + 1,
    entries: validEntries,
    manifest: VALID_MANIFEST,
  });
  assert.equal(tooBig.ok, false);

  const missingFile = validateSutemiPackArchive({
    totalArchiveBytes: 1000,
    entries: [
      { name: 'manifest.json', size: 400 },
      { name: 'open.avif', size: 500 },
    ],
    manifest: VALID_MANIFEST,
  });
  assert.equal(missingFile.ok, false);
  assert.match(missingFile.error, /отсутствует/i);
});
