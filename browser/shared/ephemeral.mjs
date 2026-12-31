/**
 * SUTEMI — Pure decoupled logic for Smart Ephemeral Rooms & Clean Clipboard.
 * Zero DOM dependencies; tested directly via `node --test browser/shared/ephemeral.test.mjs`.
 *
 * NOTE: Firefox `ContextualIdentityService` does NOT have a native `disableHistory: true`
 * property. Real isolation is executed by `sutemi-features/SutemiEphemeral.sys.mjs` using
 * Places history cleanup, formhistory suppression, sessionstore exclusion, and
 * `Services.clearData` (with automatic Private Browsing fallback when unavailable or strict).
 */

export const EPHEMERAL_CONTAINER_NAME = 'Эфемерная комната';
export const EPHEMERAL_AI_CONTAINER_NAME = 'ИИ (Без истории)';

export const EPHEMERAL_STRIP_PARAMS = new Set([
  'client',
  'channel',
  'fbclid',
  'gclid',
  'dclid',
  'msclkid',
  'ei',
  'ved',
  'sxsrf',
  'gs_lp',
  'gs_lcrp',
  'oq',
  'uact',
  'aqs',
  'sourceid',
  'si',
  'igsh',
  'igshid',
  'yclid',
  'mc_cid',
  'mc_eid',
]);

export const PRESERVED_SEARCH_PARAMS = new Set(['q', 'udm', 'hl', 'tbm', 'start', 'safe', 'lr', 'tbs']);

/**
 * Exact `nsIClearDataService` categories cleared for an ephemeral `userContextId`.
 */
export const EPHEMERAL_CLEAR_DATA_CATEGORIES = [
  'cookies',
  'localStorage',
  'sessionStorage',
  'IndexedDB',
  'cache',
  'serviceWorkers',
  'imageCache',
  'fontCache',
];

export const EPHEMERAL_MODES = [
  { id: 'container', label: 'Эфемерный контейнер (вкладка с очисткой)' },
  { id: 'private-window', label: 'Максимальная строгость (приватное окно)' },
];

/**
 * Returns true if a query parameter name is a tracking parameter that should be stripped
 * in Ephemeral Rooms and Clean Clipboard.
 */
export function isTrackingQueryParam(name) {
  const lower = String(name || '').trim().toLowerCase();
  if (!lower || PRESERVED_SEARCH_PARAMS.has(lower)) return false;
  if (lower.startsWith('utm_')) return true;
  return EPHEMERAL_STRIP_PARAMS.has(lower);
}

/**
 * Strips tracking parameters from any http/https URL while preserving functional params
 * such as `q`, `udm`, `hl`, `tbm`, `start`. Also upgrades Google `tbm=isch` to `udm=2`.
 */
export function cleanTrackingUrl(rawUrl, { upgradeGoogleImages = true } = {}) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return { url: rawUrl, changed: false, removed: [] };
  }
  const trimmed = rawUrl.trim();
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { url: rawUrl, changed: false, removed: [] };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { url: rawUrl, changed: false, removed: [] };
  }

  const removed = [];
  for (const key of [...parsed.searchParams.keys()]) {
    if (isTrackingQueryParam(key)) {
      parsed.searchParams.delete(key);
      removed.push(key);
    }
  }

  if (
    upgradeGoogleImages &&
    /(^|\.)google\.(com|ru|de|co\.uk|fr|es|it|nl|pl|com\.ua|kz|by)$/i.test(parsed.hostname) &&
    (parsed.pathname === '/search' || parsed.pathname === '/search/') &&
    parsed.searchParams.get('tbm') === 'isch'
  ) {
    parsed.searchParams.delete('tbm');
    parsed.searchParams.set('udm', '2');
    removed.push('tbm=isch->udm=2');
  }

  const nextUrl = parsed.toString();
  return {
    url: nextUrl,
    changed: nextUrl !== trimmed,
    removed,
  };
}

/**
 * Clean Clipboard helper: cleans tracking parameters from copied URLs without
 * modifying non-URL text snippets.
 */
export function cleanClipboardText(text) {
  if (typeof text !== 'string') return { text, changed: false, removed: [] };
  const trimmed = text.trim();
  if (!/^https?:\/\/\S+$/i.test(trimmed)) {
    return { text, changed: false, removed: [] };
  }
  const res = cleanTrackingUrl(trimmed);
  if (!res.changed) return { text, changed: false, removed: [] };
  return { text: res.url, changed: true, removed: res.removed };
}

/**
 * Decides whether to open an ephemeral request in a disposable container tab
 * or fall back to a native Firefox Private Browsing window (`private_browsing`).
 */
export function resolveEphemeralLaunchStrategy({
  preferredMode = 'container',
  moduleReady = true,
  hasContextId = true,
  noHistory = true,
} = {}) {
  if (preferredMode === 'private-window') {
    return {
      strategy: 'private_window',
      reason: 'Выбран режим максимальной строгости (приватное окно Firefox).',
    };
  }
  if (!moduleReady || !hasContextId) {
    return {
      strategy: 'private_window',
      reason: 'Модуль эфемерного контейнера недоступен — автоматический fallback в приватное окно.',
    };
  }
  if (!noHistory) {
    return {
      strategy: 'container_tab',
      reason: 'Контейнер изолирует cookies и хранилища; очистка истории отключена пользователем.',
    };
  }
  return {
    strategy: 'container_tab',
    reason: 'Одноразовый контейнер с очисткой истории, formhistory и данных сайта при закрытии.',
  };
}

/**
 * Honest privacy warning for cloud Google AI Mode (`udm=50`).
 */
export function getEphemeralHonestyNotice(url = '') {
  const isGoogleAi = /google\./i.test(url) && /(?:^|[?&])udm=50(?:&|$)/.test(url);
  if (isGoogleAi) {
    return 'Браузер SUTEMI гарантирует отсутствие локального следа, но не может запретить серверам Google обрабатывать отправленный текст запроса. Для 100% офлайн-ИИ используйте локальный Ollama / LM Studio.';
  }
  return 'В эфемерном контейнере движок Gecko может кратковременно касаться in-memory структур до закрытия вкладки. Для абсолютного нуля записей с первой миллисекунды используйте приватное окно Firefox.';
}

/**
 * Validates that a trigger key event matches `Alt + middle click` or `Alt + Enter`.
 */
export function isEphemeralClickShortcut(event) {
  return Boolean(event && event.altKey && event.button === 1);
}

export function isEphemeralEnterShortcut(event) {
  return Boolean(event && event.altKey && event.key === 'Enter');
}
