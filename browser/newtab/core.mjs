/**
 * SUTEMI New Tab — Pure decoupled logic (no DOM dependencies).
 * Tested directly via `node --test browser/newtab/core.test.mjs`.
 */

import {
  GOOGLE_LANG_OPTIONS,
  SEARCH_MODES,
  buildSearchUrl,
  getGoogleLangConfig,
} from '../shared/search-ai.mjs';

export { GOOGLE_LANG_OPTIONS, SEARCH_MODES };

export const SEARCH_ENGINES = [
  {
    id: 'google',
    name: 'Google',
    short: 'GGL',
    urlTemplate: 'https://www.google.com/search?q={query}&hl=ru',
  },
  {
    id: 'duckduckgo',
    name: 'DuckDuckGo',
    short: 'DDG',
    urlTemplate: 'https://duckduckgo.com/?q={query}',
  },
  {
    id: 'brave',
    name: 'Brave Search',
    short: 'BRV',
    urlTemplate: 'https://search.brave.com/search?q={query}',
  },
  {
    id: 'startpage',
    name: 'Startpage',
    short: 'STP',
    urlTemplate: 'https://www.startpage.com/sp/search?query={query}',
  },
  {
    id: 'yandex',
    name: 'Яндекс',
    short: 'YDX',
    urlTemplate: 'https://yandex.ru/search/?text={query}',
  },
  {
    id: 'wikipedia-ru',
    name: 'Википедия',
    short: 'WKP',
    urlTemplate: 'https://ru.wikipedia.org/w/index.php?search={query}',
  },
  {
    id: 'custom',
    name: 'Свой поисковик',
    short: 'URL',
    urlTemplate: '',
  },
];

export const DEFAULT_QUICK_LINKS = [
  { id: 'youtube', title: 'YouTube', url: 'https://www.youtube.com', glyph: 'play' },
  { id: 'telegram', title: 'Telegram', url: 'https://web.telegram.org', glyph: 'send' },
  { id: 'github', title: 'GitHub', url: 'https://github.com', glyph: 'code' },
  { id: 'reddit', title: 'Reddit', url: 'https://www.reddit.com', glyph: 'message' },
];

export const DEFAULT_PREFS = {
  engineId: 'google',
  searchMode: 'all',
  googleLang: 'ru',
  customEngineUrl: '',
  showMascot: true,
  showStars: true,
  animationsPaused: false,
  customMascotDataUrl: null,
};

/**
 * Normalizes a user-supplied URL for quick links, rejecting unsafe schemes.
 * Returns normalized HTTPS/HTTP URL string or null if invalid/unsafe.
 */
export function normalizeSafeUrl(raw) {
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

  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed);
  const candidate = hasScheme ? trimmed : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    if (!parsed.hostname || parsed.hostname.includes(' ')) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Detects whether omnibox input looks like a direct URL/domain or a search query.
 */
export function looksLikeUrl(raw) {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;

  if (/^https?:\/\//i.test(trimmed)) return true;
  if (/^localhost(:\d+)?(\/.*)?$/i.test(trimmed)) return true;
  if (/^\d{1,3}(\.\d{1,3}){3}(:\d+)?(\/.*)?$/.test(trimmed)) return true;

  // Domain with a TLD of 2+ letters (e.g. github.com, example.ru/path)
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+\.[a-z]{2,}(:\d+)?(\/.*)?$/i.test(trimmed) ||
    /^[a-z0-9-]+\.[a-z]{2,}(:\d+)?(\/.*)?$/i.test(trimmed);
}

/**
 * Resolves a search bar submission into a safe destination URL.
 * Supports clean Google Search modes (`all`, `images` udm=2, `videos` udm=7, `ai` udm=50),
 * Russian `hl=ru` default, zero partner attribution (`client=firefox-b-d` / `channel=entpr`),
 * Yandex, and custom URL template.
 */
export function resolveOmniboxTarget(
  raw,
  engineId = 'google',
  options = {},
) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const mode = SEARCH_MODES.some((m) => m.id === options?.mode) ? options.mode : 'all';
  const lang = getGoogleLangConfig(options?.lang ?? 'ru').id;
  const customTemplate = typeof options?.customTemplate === 'string' ? options.customTemplate.trim() : '';

  if (mode !== 'ai' && looksLikeUrl(trimmed)) {
    const normalized = normalizeSafeUrl(trimmed);
    if (normalized) return normalized;
  }

  return buildSearchUrl({
    query: trimmed,
    engineId: SEARCH_ENGINES.some((e) => e.id === engineId) ? engineId : 'google',
    mode,
    lang,
    customTemplate,
  });
}

/**
 * Validates and appends a quick link, returning a new array (immutable).
 */
export function addQuickLink(links, draft, idFactory = () => `link-${Date.now()}`) {
  const title = typeof draft?.title === 'string' ? draft.title.trim() : '';
  const safeUrl = normalizeSafeUrl(draft?.url ?? '');
  if (!title) {
    return { ok: false, error: 'Введите название ссылки.', links };
  }
  if (!safeUrl) {
    return { ok: false, error: 'Введите корректный http/https адрес.', links };
  }
  const glyph = typeof draft?.glyph === 'string' && draft.glyph ? draft.glyph : 'globe';
  const entry = { id: idFactory(), title: title.slice(0, 32), url: safeUrl, glyph };
  return { ok: true, error: null, links: [...links, entry] };
}

/**
 * Updates an existing quick link by id.
 */
export function updateQuickLink(links, id, patch) {
  const title = typeof patch?.title === 'string' ? patch.title.trim() : '';
  const safeUrl = normalizeSafeUrl(patch?.url ?? '');
  if (!title) {
    return { ok: false, error: 'Введите название ссылки.', links };
  }
  if (!safeUrl) {
    return { ok: false, error: 'Введите корректный http/https адрес.', links };
  }
  const next = links.map((item) =>
    item.id === id
      ? {
          ...item,
          title: title.slice(0, 32),
          url: safeUrl,
          glyph: typeof patch?.glyph === 'string' && patch.glyph ? patch.glyph : item.glyph,
        }
      : item,
  );
  return { ok: true, error: null, links: next };
}

/**
 * Removes a quick link by id.
 */
export function removeQuickLink(links, id) {
  return links.filter((item) => item.id !== id);
}

/**
 * Reorders quick links by moving item with sourceId to the index of targetId.
 */
export function reorderQuickLinks(links, sourceId, targetId) {
  if (!sourceId || !targetId || sourceId === targetId) return [...links];
  const from = links.findIndex((item) => item.id === sourceId);
  const to = links.findIndex((item) => item.id === targetId);
  if (from === -1 || to === -1) return [...links];

  const copy = [...links];
  const [moved] = copy.splice(from, 1);
  copy.splice(to, 0, moved);
  return copy;
}

/**
 * Formats local clock time (HH:MM) and localized date string (ru-RU default).
 */
export function formatClock(date, locale = 'ru-RU') {
  const safeDate = date instanceof Date ? date : new Date();
  const hours = String(safeDate.getHours()).padStart(2, '0');
  const minutes = String(safeDate.getMinutes()).padStart(2, '0');
  const formattedDate = new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(safeDate);
  const capitalizedDate =
    formattedDate.charAt(0).toUpperCase() + formattedDate.slice(1);
  return {
    time: `${hours}:${minutes}`,
    date: capitalizedDate,
  };
}

/**
 * Safely parses stored prefs JSON, falling back cleanly to DEFAULT_PREFS.
 */
export function mergePrefs(rawPrefs) {
  const base = { ...DEFAULT_PREFS };
  if (!rawPrefs || typeof rawPrefs !== 'object') return base;

  if (SEARCH_ENGINES.some((e) => e.id === rawPrefs.engineId)) {
    base.engineId = rawPrefs.engineId;
  }
  if (SEARCH_MODES.some((m) => m.id === rawPrefs.searchMode)) {
    base.searchMode = rawPrefs.searchMode;
  }
  if (GOOGLE_LANG_OPTIONS.some((l) => l.id === rawPrefs.googleLang)) {
    base.googleLang = rawPrefs.googleLang;
  }
  if (typeof rawPrefs.customEngineUrl === 'string') {
    const trimmed = rawPrefs.customEngineUrl.trim();
    if (/^https?:\/\//i.test(trimmed) && (trimmed.includes('{query}') || trimmed.includes('{searchTerms}'))) {
      base.customEngineUrl = trimmed.slice(0, 512);
    }
  }
  if (typeof rawPrefs.showMascot === 'boolean') base.showMascot = rawPrefs.showMascot;
  if (typeof rawPrefs.showStars === 'boolean') base.showStars = rawPrefs.showStars;
  if (typeof rawPrefs.animationsPaused === 'boolean') {
    base.animationsPaused = rawPrefs.animationsPaused;
  }
  if (
    typeof rawPrefs.customMascotDataUrl === 'string' &&
    rawPrefs.customMascotDataUrl.startsWith('data:image/')
  ) {
    base.customMascotDataUrl = rawPrefs.customMascotDataUrl;
  }
  return base;
}

/**
 * Sanitizes persisted quick links array so corrupt storage never breaks rendering.
 */
export function sanitizeQuickLinks(raw) {
  if (!Array.isArray(raw)) return [...DEFAULT_QUICK_LINKS];
  const valid = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const safeUrl = normalizeSafeUrl(item.url);
    const title = typeof item.title === 'string' ? item.title.trim() : '';
    const id = typeof item.id === 'string' ? item.id.trim() : '';
    if (!safeUrl || !title || !id) continue;
    valid.push({
      id,
      title: title.slice(0, 32),
      url: safeUrl,
      glyph: typeof item.glyph === 'string' && item.glyph ? item.glyph : 'globe',
    });
  }
  return valid;
}
