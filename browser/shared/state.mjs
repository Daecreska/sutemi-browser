/**
 * SUTEMI Stage 3 (v0.3) — Shared pure state, themes, Notes, Read Later & Command Palette logic.
 * Zero DOM or external dependencies; tested via `node --test browser/shared/state.test.mjs`.
 */

export const STORAGE_KEYS = {
  stage3Prefs: 'sutemi.stage3.prefs.v1',
  notes: 'sutemi.notes.v1',
  readLater: 'sutemi.readlater.v1',
  settings: 'sutemi.settings.v2',
  newtabPrefs: 'sutemi.newtab.prefs.v1',
  newtabLinks: 'sutemi.newtab.links.v1',
  characterPacks: 'sutemi.characterPacks.v1',
};

export const THEMES = [
  {
    id: 'dark',
    label: 'Dark',
    description: 'Сбалансированная графитовая палитра (по умолчанию).',
    swatchBg: '#0b0d11',
    swatchSurface: '#171b24',
    swatchAccent: '#9aa7c2',
  },
  {
    id: 'anime-night',
    label: 'Anime Night',
    description: 'Глубокий индиго-ночной оттенок с холодным лунным акцентом.',
    swatchBg: '#0d111b',
    swatchSurface: '#1b2233',
    swatchAccent: '#8fb4e8',
  },
  {
    id: 'monochrome',
    label: 'Monochrome',
    description: 'Строгая чёрно-белая тушь без цветового подтона.',
    swatchBg: '#0a0a0a',
    swatchSurface: '#1a1a1a',
    swatchAccent: '#d4d4d4',
  },
  {
    id: 'midnight-lavender',
    label: 'Midnight Lavender',
    description: 'Глубокий графит #07080b с мягким лавандовым акцентом #b4a0f5 (без неона).',
    swatchBg: '#07080b',
    swatchSurface: '#171a25',
    swatchAccent: '#b4a0f5',
  },
  {
    id: 'light',
    label: 'Light',
    description: 'Чистая светлая бумага для дневного освещения.',
    swatchBg: '#f8f9fb',
    swatchSurface: '#ffffff',
    swatchAccent: '#3d4d6b',
  },
];

export const PARTICLE_MODES = [
  { id: 'off', label: 'Выкл' },
  { id: 'dust', label: 'Звёздная пыль' },
  { id: 'petals', label: 'Лепестки' },
  { id: 'snow', label: 'Снег' },
];

export const DEFAULT_STAGE3_PREFS = {
  theme: 'dark',
  showStars: true,
  meteorShower: true,
  particleMode: 'dust',
  cursorTrail: false,
  mascotBlink: true,
  mascotBreathing: true,
  mascotParallax: true,
  showSplash: true,
  animationsPaused: false,
};

export const DEFAULT_NOTES = [
  {
    id: 'welcome-note',
    title: 'Добро пожаловать в SUTEMI v0.3',
    body: 'Все заметки и список «Читать позже» хранятся только локально в этом профиле браузера. Доступны быстрые команды (Ctrl+K) и экспорт в JSON.',
    updatedAt: 1735372800000,
  },
];

export function sanitizeThemeId(raw) {
  return THEMES.some((t) => t.id === raw) ? raw : 'dark';
}

export function mergeStage3Prefs(raw) {
  const base = { ...DEFAULT_STAGE3_PREFS };
  if (!raw || typeof raw !== 'object') return base;
  base.theme = sanitizeThemeId(raw.theme);
  if (PARTICLE_MODES.some((p) => p.id === raw.particleMode)) {
    base.particleMode = raw.particleMode;
  }
  for (const key of [
    'showStars',
    'meteorShower',
    'cursorTrail',
    'mascotBlink',
    'mascotBreathing',
    'mascotParallax',
    'showSplash',
    'animationsPaused',
  ]) {
    if (typeof raw[key] === 'boolean') base[key] = raw[key];
  }
  return base;
}

export function normalizeSafeHttpUrl(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('file:')
  ) {
    return null;
  }
  const candidate = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (!parsed.hostname || parsed.hostname.includes(' ')) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

/* ---------- Notes ---------- */
export function sanitizeNotes(raw) {
  if (!Array.isArray(raw)) return [...DEFAULT_NOTES];
  const valid = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : null;
    const title = typeof item.title === 'string' ? item.title.trim().slice(0, 120) : '';
    const body = typeof item.body === 'string' ? item.body.slice(0, 20000) : '';
    if (!id || (!title && !body.trim())) continue;
    valid.push({
      id,
      title: title || 'Без названия',
      body,
      updatedAt: Number.isFinite(item.updatedAt) ? item.updatedAt : Date.now(),
    });
  }
  return valid;
}

export function createNote(notes, draft, idFactory = () => `note-${Date.now()}-${Math.floor(Math.random() * 1000)}`) {
  const title = typeof draft?.title === 'string' ? draft.title.trim().slice(0, 120) : '';
  const body = typeof draft?.body === 'string' ? draft.body.slice(0, 20000) : '';
  if (!title && !body.trim()) {
    return { ok: false, error: 'Введите заголовок или текст заметки.', notes };
  }
  const note = {
    id: idFactory(),
    title: title || 'Без названия',
    body,
    updatedAt: Date.now(),
  };
  return { ok: true, error: null, note, notes: [note, ...notes] };
}

export function updateNote(notes, id, patch) {
  const title = typeof patch?.title === 'string' ? patch.title.trim().slice(0, 120) : '';
  const body = typeof patch?.body === 'string' ? patch.body.slice(0, 20000) : '';
  if (!title && !body.trim()) {
    return { ok: false, error: 'Заметка не может быть пустой.', notes };
  }
  const next = notes.map((n) =>
    n.id === id
      ? { ...n, title: title || 'Без названия', body, updatedAt: Date.now() }
      : n,
  );
  return { ok: true, error: null, notes: next };
}

export function deleteNote(notes, id) {
  return notes.filter((n) => n.id !== id);
}

/* ---------- Read Later ---------- */
export function sanitizeReadLater(raw) {
  if (!Array.isArray(raw)) return [];
  const valid = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : null;
    const url = normalizeSafeHttpUrl(item.url);
    const title = typeof item.title === 'string' ? item.title.trim().slice(0, 120) : '';
    if (!id || !url) continue;
    valid.push({
      id,
      title: title || new URL(url).hostname,
      url,
      done: Boolean(item.done),
      addedAt: Number.isFinite(item.addedAt) ? item.addedAt : Date.now(),
    });
  }
  return valid;
}

export function addReadLaterItem(items, draft, idFactory = () => `rl-${Date.now()}-${Math.floor(Math.random() * 1000)}`) {
  const safeUrl = normalizeSafeHttpUrl(draft?.url ?? '');
  if (!safeUrl) {
    return { ok: false, error: 'Введите корректный http/https адрес.', items };
  }
  const rawTitle = typeof draft?.title === 'string' ? draft.title.trim().slice(0, 120) : '';
  const title = rawTitle || new URL(safeUrl).hostname;
  if (items.some((x) => x.url === safeUrl)) {
    return { ok: false, error: 'Эта ссылка уже есть в списке.', items };
  }
  const entry = { id: idFactory(), title, url: safeUrl, done: false, addedAt: Date.now() };
  return { ok: true, error: null, item: entry, items: [entry, ...items] };
}

export function toggleReadLaterDone(items, id) {
  return items.map((x) => (x.id === id ? { ...x, done: !x.done } : x));
}

export function removeReadLaterItem(items, id) {
  return items.filter((x) => x.id !== id);
}

/* ---------- Workspace Export / Import ---------- */
export function buildWorkspaceExport({ notes = [], readLater = [], stage3Prefs = DEFAULT_STAGE3_PREFS }) {
  return JSON.stringify(
    {
      format: 'sutemi-workspace-v1',
      exportedAt: new Date().toISOString(),
      stage3Prefs: mergeStage3Prefs(stage3Prefs),
      notes: sanitizeNotes(notes),
      readLater: sanitizeReadLater(readLater),
    },
    null,
    2,
  );
}

export function parseWorkspaceImport(jsonText) {
  if (typeof jsonText !== 'string' || !jsonText.trim()) {
    return { ok: false, error: 'Файл импорта пуст.' };
  }
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { ok: false, error: 'Некорректный JSON-файл.' };
  }
  if (!parsed || typeof parsed !== 'object' || parsed.format !== 'sutemi-workspace-v1') {
    return { ok: false, error: 'Неподдерживаемый формат (ожидается sutemi-workspace-v1).' };
  }
  return {
    ok: true,
    error: null,
    data: {
      stage3Prefs: mergeStage3Prefs(parsed.stage3Prefs),
      notes: sanitizeNotes(parsed.notes),
      readLater: sanitizeReadLater(parsed.readLater),
    },
  };
}

/* ---------- Command Palette ---------- */
export function filterCommands(commands, query) {
  if (!Array.isArray(commands)) return [];
  const q = typeof query === 'string' ? query.trim().toLowerCase() : '';
  if (!q) return commands;
  return commands.filter(
    (cmd) =>
      cmd.title.toLowerCase().includes(q) ||
      (cmd.hint && cmd.hint.toLowerCase().includes(q)) ||
      (cmd.keywords && cmd.keywords.toLowerCase().includes(q)),
  );
}
