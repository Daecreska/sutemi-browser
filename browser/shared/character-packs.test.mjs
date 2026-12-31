import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cycleNextPackOrFrame,
  deletePackById,
  detectSlotFromFilename,
  extractMutedAccentFromPixels,
  isAllowedPackImage,
  pairBlinkFrames,
  sanitizePackStore,
  selectActiveFrame,
} from './character-packs.mjs';

test('isAllowedPackImage accepts static formats and rejects GIF/MP4/WebM', () => {
  assert.equal(isAllowedPackImage('hero.webp', 'image/webp'), true);
  assert.equal(isAllowedPackImage('hero.avif', 'image/avif'), true);
  assert.equal(isAllowedPackImage('hero.png', 'image/png'), true);
  assert.equal(isAllowedPackImage('hero.jpg', 'image/jpeg'), true);

  assert.equal(isAllowedPackImage('anim.gif', 'image/gif'), false);
  assert.equal(isAllowedPackImage('loop.mp4', 'video/mp4'), false);
  assert.equal(isAllowedPackImage('loop.webm', 'video/webm'), false);
  assert.equal(isAllowedPackImage('rig.moc3', ''), false);
});

test('pairBlinkFrames pairs eyes-open/eyes-closed and detects day/night slots', () => {
  const pairs = pairBlinkFrames([
    { name: 'sakura-day-eyes-open.png' },
    { name: 'sakura-day-eyes-closed.png' },
    { name: 'sakura-night.webp' },
  ]);
  assert.equal(pairs.length, 2);
  const day = pairs.find((p) => p.slot === 'day');
  const night = pairs.find((p) => p.slot === 'night');
  assert.ok(day);
  assert.equal(day.open.name, 'sakura-day-eyes-open.png');
  assert.equal(day.closed.name, 'sakura-day-eyes-closed.png');
  assert.ok(night);
  assert.equal(night.closed, null);
  assert.equal(detectSlotFromFilename('art_night_01.avif'), 'night');
  assert.equal(detectSlotFromFilename('art-morning.webp'), 'day');
});

test('extractMutedAccentFromPixels returns restrained hex ignoring transparency', () => {
  const pixels = new Uint8ClampedArray([
    0, 0, 0, 0,       // transparent (ignored)
    10, 10, 10, 255,  // near-black (ignored)
    180, 160, 245, 255, // lavender
    170, 150, 240, 255, // lavender
  ]);
  const hex = extractMutedAccentFromPixels(pixels);
  assert.match(hex, /^#[0-9a-f]{6}$/);
  assert.notEqual(hex, '#000000');
  assert.notEqual(hex, '#ffffff');
});

test('selectActiveFrame handles single, random, day-night and cycling cleanly', () => {
  const store = sanitizePackStore({
    mode: 'day-night',
    activePackId: 'p1',
    packs: [
      {
        id: 'p1',
        name: 'Pack One',
        frames: [
          { id: 'f-day', label: 'Day', slot: 'day', eyesOpenDataUrl: 'data:image/webp;base64,AAA=' },
          { id: 'f-night', label: 'Night', slot: 'night', eyesOpenDataUrl: 'data:image/webp;base64,BBB=', accentHex: '#b4a0f5' },
        ],
      },
      {
        id: 'p2',
        name: 'Pack Two',
        frames: [
          { id: 'f2', label: 'Solo', slot: 'any', eyesOpenDataUrl: 'data:image/webp;base64,CCC=' },
        ],
      },
    ],
  });

  assert.equal(selectActiveFrame(store, { hour: 10 }).frame.id, 'f-day');
  assert.equal(selectActiveFrame(store, { hour: 23 }).frame.id, 'f-night');

  const randStore = { ...store, mode: 'random' };
  const picked = selectActiveFrame(randStore, { lastFrameId: 'f-day', rng: () => 0.1 });
  assert.equal(picked.frame.id, 'f-night');

  const c1 = cycleNextPackOrFrame({ ...store, activeFrameId: 'f-day' });
  assert.equal(c1.frame.id, 'f-night');
  const c2 = cycleNextPackOrFrame(c1.store);
  assert.equal(c2.pack.id, 'p2');
  assert.equal(c2.frame.id, 'f2');

  const afterDel = deletePackById(store, 'p1');
  assert.equal(afterDel.packs.length, 1);
  assert.equal(afterDel.activePackId, 'p2');
});
