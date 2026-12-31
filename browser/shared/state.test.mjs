import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addReadLaterItem,
  buildWorkspaceExport,
  createNote,
  deleteNote,
  filterCommands,
  mergeStage3Prefs,
  parseWorkspaceImport,
  removeReadLaterItem,
  sanitizeNotes,
  sanitizeReadLater,
  sanitizeThemeId,
  toggleReadLaterDone,
  updateNote,
} from './state.mjs';

test('theme and Stage 3 prefs sanitize safely', () => {
  assert.equal(sanitizeThemeId('anime-night'), 'anime-night');
  assert.equal(sanitizeThemeId('midnight-lavender'), 'midnight-lavender');
  assert.equal(sanitizeThemeId('light'), 'light');
  assert.equal(sanitizeThemeId('neon-pink'), 'dark');

  const merged = mergeStage3Prefs({
    theme: 'midnight-lavender',
    particleMode: 'petals',
    cursorTrail: true,
    mascotBreathing: false,
    mascotParallax: true,
    showSplash: false,
    mascotBlink: 'invalid',
  });
  assert.equal(merged.theme, 'midnight-lavender');
  assert.equal(merged.particleMode, 'petals');
  assert.equal(merged.cursorTrail, true);
  assert.equal(merged.mascotBreathing, false);
  assert.equal(merged.mascotParallax, true);
  assert.equal(merged.showSplash, false);
  assert.equal(merged.mascotBlink, true);
});

test('notes CRUD validates empty drafts and preserves immutability', () => {
  const empty = createNote([], { title: ' ', body: '  ' });
  assert.equal(empty.ok, false);

  const created = createNote([], { title: 'Идея', body: 'Тест заметки' }, () => 'n1');
  assert.equal(created.ok, true);
  assert.equal(created.notes.length, 1);

  const updated = updateNote(created.notes, 'n1', { title: 'Обновлено', body: 'Новый текст' });
  assert.equal(updated.ok, true);
  assert.equal(updated.notes[0].title, 'Обновлено');

  const cleared = deleteNote(updated.notes, 'n1');
  assert.equal(cleared.length, 0);
  assert.equal(sanitizeNotes([{ id: 'x', title: '', body: '' }, null]).length, 0);
});

test('read later validates URLs, blocks unsafe schemes, and toggles done', () => {
  const bad = addReadLaterItem([], { title: 'Bad', url: 'javascript:alert(1)' });
  assert.equal(bad.ok, false);

  const added = addReadLaterItem([], { title: 'Mozilla', url: 'mozilla.org' }, () => 'r1');
  assert.equal(added.ok, true);
  assert.equal(added.items[0].url, 'https://mozilla.org/');

  const dup = addReadLaterItem(added.items, { title: 'Dup', url: 'https://mozilla.org/' });
  assert.equal(dup.ok, false);

  const toggled = toggleReadLaterDone(added.items, 'r1');
  assert.equal(toggled[0].done, true);

  const removed = removeReadLaterItem(toggled, 'r1');
  assert.equal(removed.length, 0);
  assert.equal(sanitizeReadLater([{ id: 'x', url: 'data:text/html,hi' }]).length, 0);
});

test('workspace export/import round-trips and rejects invalid JSON/format', () => {
  const json = buildWorkspaceExport({
    stage3Prefs: { theme: 'anime-night', cursorTrail: true, showSplash: false },
    notes: [{ id: 'n1', title: 'Заметка', body: 'Текст', updatedAt: 1 }],
    readLater: [{ id: 'r1', title: 'Docs', url: 'https://developer.mozilla.org/', done: false, addedAt: 1 }],
  });
  const ok = parseWorkspaceImport(json);
  assert.equal(ok.ok, true);
  assert.equal(ok.data.stage3Prefs.theme, 'anime-night');
  assert.equal(ok.data.stage3Prefs.cursorTrail, true);
  assert.equal(ok.data.notes.length, 1);
  assert.equal(ok.data.readLater.length, 1);

  assert.equal(parseWorkspaceImport('{bad').ok, false);
  assert.equal(parseWorkspaceImport('{"format":"other"}').ok, false);
});

test('filterCommands matches title, hint, and keywords case-insensitively', () => {
  const cmds = [
    { id: 'notes', title: 'Открыть Заметки', hint: 'Локальные записи', keywords: 'notes' },
    { id: 'theme', title: 'Тема Light', hint: 'Светлая', keywords: 'theme daylight' },
  ];
  assert.equal(filterCommands(cmds, 'замет').length, 1);
  assert.equal(filterCommands(cmds, 'daylight').length, 1);
  assert.equal(filterCommands(cmds, '').length, 2);
});
