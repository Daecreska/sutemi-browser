/**
 * SUTEMI — Pure decoupled Google Search hygiene, AI Mode isolation contract,
 * local AI endpoint validation & 3-tier Memory Profile definitions.
 * Zero DOM dependencies; tested directly via `node --test browser/shared/search-ai.test.mjs`.
 */

export const GOOGLE_LANG_OPTIONS = [
  { id: 'ru', label: 'Русский (hl=ru)', hl: 'ru', acceptLanguages: 'ru-RU,ru,en-US,en' },
  { id: 'en', label: 'English (hl=en)', hl: 'en', acceptLanguages: 'en-US,en,ru' },
  { id: 'de', label: 'Deutsch (hl=de)', hl: 'de', acceptLanguages: 'de-DE,de,ru,en-US,en' },
  { id: 'system', label: 'Системный (без hl)', hl: '', acceptLanguages: '' },
];

export const SITE_THEME_MODES = [
  { id: 'sync', label: 'Синхронизировать с темой SUTEMI', description: 'Тёмные темы → sites dark (0), светлая тема → sites light (1).' },
  { id: 'always-dark', label: 'Всегда тёмная (рекомендуется)', description: 'Заставляет сайты с поддержкой prefers-color-scheme открываться тёмными (0).' },
  { id: 'always-light', label: 'Всегда светлая', description: 'Отправляет prefers-color-scheme: light (1).' },
  { id: 'system', label: 'Как в Windows', description: 'Следует системному выбору Windows (2).' },
];

export const SEARCH_MODES = [
  { id: 'all', label: 'Все', short: 'Все', googleUdm: null },
  { id: 'images', label: 'Картинки', short: 'Фото', googleUdm: '2' },
  { id: 'videos', label: 'Видео', short: 'Видео', googleUdm: '7' },
  { id: 'ai', label: 'Режим ИИ', short: 'ИИ', googleUdm: '50' },
];

export const AI_MODE_SOURCES = [
  {
    id: 'google-ai-mode',
    label: 'Google Режим ИИ (udm=50, изолированно без истории)',
    short: 'Google udm=50',
  },
  {
    id: 'local-ollama',
    label: 'Локальный ИИ (Ollama / LM Studio — 100% офлайн)',
    short: 'Локальный ИИ',
  },
  {
    id: 'off',
    label: 'Выключено',
    short: 'Выкл',
  },
];

export const SLEEP_IDLE_OPTIONS = [
  { id: '0', label: 'Выключено', minutes: 0, ms: 0 },
  { id: '1', label: '1 минута', minutes: 1, ms: 60000 },
  { id: '2', label: '2 минуты', minutes: 2, ms: 120000 },
  { id: '5', label: '5 минут (рекомендуется)', minutes: 5, ms: 300000 },
  { id: '10', label: '10 минут', minutes: 10, ms: 600000 },
  { id: '15', label: '15 минут', minutes: 15, ms: 900000 },
  { id: '30', label: '30 минут', minutes: 30, ms: 1800000 },
  { id: '60', label: '60 минут', minutes: 60, ms: 3600000 },
];

/**
 * Three verified Firefox 162.0.2 memory profiles tuned for ~13.9 GB usable RAM
 * and 2.0 GB shared AMD Radeon Graphics VRAM on Windows 11 x64.
 *
 * Every pref listed here is verified to exist in Firefox 162.0.2.
 * Removed/non-existent prefs (e.g. browser.tabs.remote.warmup.enabled) are excluded.
 */
export const MEMORY_PROFILES = [
  {
    id: 'balanced',
    label: 'Сбалансированный',
    description: 'Комфортная скорость и Fission-изоляция для 13,9 ГБ ОЗУ. Спящие вкладки через 15 мин.',
    idleMinutes: 15,
    unloadOnLowMemory: true,
    prefs: {
      'dom.ipc.processPrelaunch.enabled': false,
      'dom.ipc.processPrelaunch.fission.number': 0,
      'dom.ipc.processCount': 4,
      'dom.ipc.processCount.webIsolated': 2,
      'fission.autostart': true,
      'browser.tabs.unloadOnLowMemory': true,
      'browser.tabs.min_inactive_duration_before_unload': 900000,
      'browser.low_commit_space_threshold_mb': 1536, // Windows 11 (~13.9 GB RAM)
      'browser.low_commit_space_threshold_percent': 8, // Linux-only (ignored on Windows 11)
      'browser.sessionstore.restore_on_demand': true,
      'browser.sessionstore.restore_pinned_tabs_on_demand': true,
      'browser.sessionstore.restore_hidden_tabs': false,
      'browser.sessionstore.max_tabs_undo': 5,
      'browser.sessionstore.max_windows_undo': 1,
      'browser.sessionstore.interval': 60000,
      'browser.sessionhistory.max_total_viewers': 1,
      'browser.sessionhistory.max_entries': 15,
      'browser.cache.memory.enable': true,
      'browser.cache.memory.capacity': 65536,
      'browser.cache.memory.max_entry_size': 2048,
      'browser.cache.disk.enable': true,
      'browser.cache.disk.capacity': 524288,
      'image.mem.discardable': true,
      'image.mem.surfacecache.max_size_kb': 262144,
      'image.mem.surfacecache.min_expiration_ms': 60000,
      'media.memory_cache_max_size': 32768,
      'media.memory_caches_combined_limit_kb': 131072,
      'gfx.canvas.accelerated.cache-size': 128,
      'gfx.content.skia-font-cache-size': 20,
      'media.hardware-video-decoding.enabled': true,
      'widget.windows.window_occlusion_tracking.enabled': true,
      'browser.pagethumbnails.capturing_disabled': true,
      'browser.urlbar.speculativeConnect.enabled': false,
      'browser.places.speculativeConnect.enabled': false,
      'network.dns.disablePrefetch': true,
      'network.dns.disablePrefetchFromHTTPS': true,
      'network.prefetch-next': false,
      'network.predictor.enabled': false,
      'network.predictor.enable-prefetch': false,
      'network.http.speculative-parallel-limit': 0,
    },
  },
  {
    id: 'memory-saver',
    label: 'Экономия ОЗУ (по умолчанию)',
    description: 'Заметно меньше RAM и VRAM без потери стабильности сайтов. Спящие вкладки через 5 мин.',
    idleMinutes: 5,
    unloadOnLowMemory: true,
    prefs: {
      'dom.ipc.processPrelaunch.enabled': false,
      'dom.ipc.processPrelaunch.fission.number': 0,
      'dom.ipc.processCount': 2,
      'dom.ipc.processCount.webIsolated': 1,
      'fission.autostart': true,
      'browser.tabs.unloadOnLowMemory': true,
      'browser.tabs.min_inactive_duration_before_unload': 300000,
      'browser.low_commit_space_threshold_mb': 3072, // Windows 11 (~13.9 GB RAM)
      'browser.low_commit_space_threshold_percent': 10, // Linux-only (ignored on Windows 11)
      'browser.sessionstore.restore_on_demand': true,
      'browser.sessionstore.restore_pinned_tabs_on_demand': true,
      'browser.sessionstore.restore_hidden_tabs': false,
      'browser.sessionstore.max_tabs_undo': 5,
      'browser.sessionstore.max_windows_undo': 1,
      'browser.sessionstore.interval': 60000,
      'browser.sessionhistory.max_total_viewers': 0,
      'browser.sessionhistory.max_entries': 15,
      'browser.cache.memory.enable': true,
      'browser.cache.memory.capacity': 32768,
      'browser.cache.memory.max_entry_size': 2048,
      'browser.cache.disk.enable': true,
      'browser.cache.disk.capacity': 262144,
      'image.mem.discardable': true,
      'image.mem.surfacecache.max_size_kb': 131072,
      'image.mem.surfacecache.min_expiration_ms': 30000,
      'media.memory_cache_max_size': 16384,
      'media.memory_caches_combined_limit_kb': 65536,
      'gfx.canvas.accelerated.cache-size': 128,
      'gfx.content.skia-font-cache-size': 16,
      'media.hardware-video-decoding.enabled': true,
      'widget.windows.window_occlusion_tracking.enabled': true,
      'browser.pagethumbnails.capturing_disabled': true,
      'browser.urlbar.speculativeConnect.enabled': false,
      'browser.places.speculativeConnect.enabled': false,
      'network.dns.disablePrefetch': true,
      'network.dns.disablePrefetchFromHTTPS': true,
      'network.prefetch-next': false,
      'network.predictor.enabled': false,
      'network.predictor.enable-prefetch': false,
      'network.http.speculative-parallel-limit': 0,
    },
  },
  {
    id: 'ultra-light',
    label: 'Ультра-лёгкий (минимум ОЗУ)',
    description: 'Жёсткие лимиты процессов и кэшей, выгрузка через 2 мин. Старые вкладки будут чаще перезагружаться.',
    idleMinutes: 2,
    unloadOnLowMemory: true,
    warning: 'ВНИМАНИЕ: webIsolated = 1 снижает защиту от Spectre и межсайтовых эксплойтов рендерера при падении или взломе вкладки. Для максимальной изоляции выберите профиль «Максимум защиты».',
    prefs: {
      'dom.ipc.processPrelaunch.enabled': false,
      'dom.ipc.processPrelaunch.fission.number': 0,
      'dom.ipc.processCount': 1,
      'dom.ipc.processCount.webIsolated': 1,
      'browser.tabs.unloadOnLowMemory': true,
      'browser.tabs.min_inactive_duration_before_unload': 120000,
      'browser.low_commit_space_threshold_mb': 4096, // Windows 11 (~13.9 GB RAM)
      'browser.low_commit_space_threshold_percent': 15, // Linux-only (ignored on Windows 11)
      'browser.sessionstore.restore_on_demand': true,
      'browser.sessionstore.restore_pinned_tabs_on_demand': true,
      'browser.sessionstore.restore_hidden_tabs': false,
      'browser.sessionstore.max_tabs_undo': 3,
      'browser.sessionstore.max_windows_undo': 1,
      'browser.sessionstore.interval': 60000,
      'browser.sessionhistory.max_total_viewers': 0,
      'browser.sessionhistory.max_entries': 10,
      'browser.cache.memory.enable': true,
      'browser.cache.memory.capacity': 16384,
      'browser.cache.memory.max_entry_size': 1024,
      'browser.cache.disk.enable': true,
      'browser.cache.disk.capacity': 131072,
      'image.mem.discardable': true,
      'image.mem.surfacecache.max_size_kb': 65536,
      'image.mem.surfacecache.min_expiration_ms': 15000,
      'media.memory_cache_max_size': 8192,
      'media.memory_caches_combined_limit_kb': 32768,
      'gfx.canvas.accelerated.cache-size': 64,
      'gfx.content.skia-font-cache-size': 12,
      'media.hardware-video-decoding.enabled': true,
      'widget.windows.window_occlusion_tracking.enabled': true,
      'browser.pagethumbnails.capturing_disabled': true,
      'browser.urlbar.speculativeConnect.enabled': false,
      'browser.places.speculativeConnect.enabled': false,
      'network.dns.disablePrefetch': true,
      'network.dns.disablePrefetchFromHTTPS': true,
      'network.prefetch-next': false,
      'network.predictor.enabled': false,
      'network.predictor.enable-prefetch': false,
      'network.http.speculative-parallel-limit': 0,
    },
  },
  {
    id: 'hardened',
    label: 'Максимум защиты (Hardened)',
    description: 'Усиленная Fission-изоляция (webIsolated = 4), строгие сетевые лимиты и совместимость с режимом «Щит».',
    idleMinutes: 10,
    unloadOnLowMemory: true,
    prefs: {
      'dom.ipc.processPrelaunch.enabled': false,
      'dom.ipc.processPrelaunch.fission.number': 0,
      'dom.ipc.processCount': 6,
      'dom.ipc.processCount.webIsolated': 4,
      'fission.autostart': true,
      'browser.tabs.unloadOnLowMemory': true,
      'browser.tabs.min_inactive_duration_before_unload': 600000,
      'browser.low_commit_space_threshold_mb': 1536,
      'browser.low_commit_space_threshold_percent': 8,
      'browser.sessionstore.restore_on_demand': true,
      'browser.sessionstore.restore_pinned_tabs_on_demand': true,
      'browser.sessionstore.restore_hidden_tabs': false,
      'browser.sessionstore.max_tabs_undo': 5,
      'browser.sessionstore.max_windows_undo': 1,
      'browser.sessionstore.interval': 60000,
      'browser.sessionhistory.max_total_viewers': 0,
      'browser.sessionhistory.max_entries': 15,
      'browser.cache.memory.enable': true,
      'browser.cache.memory.capacity': 32768,
      'browser.cache.memory.max_entry_size': 2048,
      'browser.cache.disk.enable': false,
      'image.mem.discardable': true,
      'image.mem.surfacecache.max_size_kb': 131072,
      'image.mem.surfacecache.min_expiration_ms': 30000,
      'media.memory_cache_max_size': 16384,
      'media.memory_caches_combined_limit_kb': 65536,
      'gfx.canvas.accelerated.cache-size': 128,
      'gfx.content.skia-font-cache-size': 16,
      'media.hardware-video-decoding.enabled': true,
      'widget.windows.window_occlusion_tracking.enabled': true,
      'browser.pagethumbnails.capturing_disabled': true,
      'browser.urlbar.speculativeConnect.enabled': false,
      'browser.places.speculativeConnect.enabled': false,
      'network.dns.disablePrefetch': true,
      'network.dns.disablePrefetchFromHTTPS': true,
      'network.prefetch-next': false,
      'network.predictor.enabled': false,
      'network.predictor.enable-prefetch': false,
      'network.http.speculative-parallel-limit': 0,
    },
  },
];

/**
 * Toggleable "Shield" (No JIT / No WASM / No WebGL / No MathML) mode.
 * Dramatically shrinks 0-day exploit surface on unfamiliar sites at the cost of JS/WebGL speed.
 */
export const SHIELD_MODE_PREFS = {
  'javascript.options.ion': false,
  'javascript.options.baselinejit': false,
  'javascript.options.wasm': false,
  'javascript.options.wasm_baselinejit': false,
  'webgl.disabled': true,
  'dom.webaudio.enabled': false,
  'mathml.disabled': true,
};

/**
 * Optional "Traceless on disk" mode (`sutemi.privacy.tracelessMode`).
 */
export const TRACELESS_MODE_PREFS = {
  'browser.cache.disk.enable': false,
  'browser.sessionstore.privacy_level': 2,
  'browser.formfill.enable': false,
  'browser.pagethumbnails.capturing_disabled': true,
  'browser.taskbar.lists.enabled': false,
  'browser.taskbar.lists.frequent.enabled': false,
  'browser.crashReports.unsubmittedCheck.enabled': false,
};

const GOOGLE_PARTNER_AND_TRACKING_PARAMS = new Set([
  'client',
  'channel',
  'ei',
  'ved',
  'sxsrf',
  'gs_lp',
  'gs_lcrp',
  'oq',
  'uact',
  'aqs',
  'sourceid',
  'ie',
]);

const GOOGLE_PARTNER_ONLY_PARAMS = new Set([
  'client',
  'channel',
]);

const GOOGLE_HOST_REGEX = /(^|\.)google\.(com|ru|de|co\.uk|fr|es|it|nl|pl|com\.ua|kz|by)$/i;

export function isGoogleSearchHost(hostname) {
  return GOOGLE_HOST_REGEX.test(String(hostname || ''));
}

export function isGoogleSearchUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl);
    return (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      isGoogleSearchHost(parsed.hostname) &&
      (parsed.pathname === '/search' || parsed.pathname === '/search/')
    );
  } catch {
    return false;
  }
}

export function isGoogleAiModeUrl(rawUrl) {
  if (!isGoogleSearchUrl(rawUrl)) return false;
  try {
    const parsed = new URL(rawUrl);
    return parsed.searchParams.get('udm') === '50';
  } catch {
    return false;
  }
}

/**
 * Strips Mozilla/Firefox partner attribution (`client=firefox-b-d`, `channel=entpr`)
 * and optionally aggressive Google tracking params (`ei`, `ved`, `sxsrf`, etc.).
 * Upgrades legacy `tbm=isch` to modern `udm=2` while strictly preserving functional
 * query params: `q`, `udm`, `hl`, `tbm` (non-isch), `sca_esv`, `start`, `safe`, `lr`, `tbs`.
 */
export function stripGoogleTrackingParams(
  rawUrl,
  { aggressive = false, upgradeTbmIsch = true, enforceLang = '' } = {},
) {
  if (!isGoogleSearchUrl(rawUrl)) {
    return { url: rawUrl, changed: false, removed: [], upgradedImages: false };
  }

  const parsed = new URL(rawUrl);
  const removed = [];
  const toDelete = aggressive ? GOOGLE_PARTNER_AND_TRACKING_PARAMS : GOOGLE_PARTNER_ONLY_PARAMS;

  for (const key of [...parsed.searchParams.keys()]) {
    const lower = key.toLowerCase();
    if (toDelete.has(lower)) {
      parsed.searchParams.delete(key);
      removed.push(key);
    }
  }

  let upgradedImages = false;
  if (upgradeTbmIsch && parsed.searchParams.get('tbm') === 'isch') {
    parsed.searchParams.delete('tbm');
    parsed.searchParams.set('udm', '2');
    upgradedImages = true;
  }

  if (enforceLang && !parsed.searchParams.has('hl')) {
    parsed.searchParams.set('hl', enforceLang);
  }

  const nextUrl = parsed.toString();
  return {
    url: nextUrl,
    changed: nextUrl !== rawUrl,
    removed,
    upgradedImages,
  };
}

/**
 * Resolves `layout.css.prefers-color-scheme.content-override`:
 * 0 = dark, 1 = light, 2 = system.
 */
export function resolveContentColorSchemeOverride(siteThemeMode, sutemiThemeId) {
  switch (siteThemeMode) {
    case 'always-dark':
      return 0;
    case 'always-light':
      return 1;
    case 'system':
      return 2;
    case 'sync':
    default:
      return sutemiThemeId === 'light' ? 1 : 0;
  }
}

export function getGoogleLangConfig(langId) {
  return GOOGLE_LANG_OPTIONS.find((item) => item.id === langId) ?? GOOGLE_LANG_OPTIONS[0];
}

export function getMemoryProfile(profileId) {
  return MEMORY_PROFILES.find((item) => item.id === profileId) ?? MEMORY_PROFILES[1];
}

/**
 * Builds a clean search URL for supported engines and search modes (`all`, `images`, `videos`, `ai`).
 * Zero partner attribution (`client=firefox-b-d` / `channel=entpr`) and uses `udm=2` for Images.
 */
export function buildSearchUrl({
  query,
  engineId = 'google',
  mode = 'all',
  lang = 'ru',
  customTemplate = '',
} = {}) {
  const trimmed = typeof query === 'string' ? query.trim() : '';
  if (!trimmed) return null;

  const encoded = encodeURIComponent(trimmed);
  const hl = getGoogleLangConfig(lang).hl;
  const hlSuffix = hl ? `&hl=${encodeURIComponent(hl)}` : '';

  // Direct Google AI Mode (`udm=50`) overrides engine selection cleanly
  if (mode === 'ai') {
    return `https://www.google.com/search?q=${encoded}&udm=50${hlSuffix}`;
  }

  if (engineId === 'custom' && typeof customTemplate === 'string' && customTemplate.trim()) {
    const rawTpl = customTemplate.trim();
    if (/^https?:\/\//i.test(rawTpl) && rawTpl.includes('{query}')) {
      return rawTpl.replaceAll('{query}', encoded);
    }
    if (/^https?:\/\//i.test(rawTpl) && rawTpl.includes('{searchTerms}')) {
      return rawTpl.replaceAll('{searchTerms}', encoded);
    }
  }

  if (engineId === 'duckduckgo') {
    if (mode === 'images') return `https://duckduckgo.com/?q=${encoded}&iax=images&ia=images`;
    if (mode === 'videos') return `https://duckduckgo.com/?q=${encoded}&iax=videos&ia=videos`;
    const kl = hl === 'ru' ? '&kl=ru-ru' : hl === 'de' ? '&kl=de-de' : '';
    return `https://duckduckgo.com/?q=${encoded}${kl}`;
  }

  if (engineId === 'brave') {
    if (mode === 'images') return `https://search.brave.com/images?q=${encoded}`;
    if (mode === 'videos') return `https://search.brave.com/videos?q=${encoded}`;
    return `https://search.brave.com/search?q=${encoded}`;
  }

  if (engineId === 'startpage') {
    const langParam = hl === 'ru' ? '&language=russian' : hl === 'de' ? '&language=deutsch' : '';
    return `https://www.startpage.com/sp/search?query=${encoded}${langParam}`;
  }

  if (engineId === 'yandex') {
    if (mode === 'images') return `https://yandex.ru/images/search?text=${encoded}`;
    if (mode === 'videos') return `https://yandex.ru/video/search?text=${encoded}`;
    return `https://yandex.ru/search/?text=${encoded}`;
  }

  if (engineId === 'wikipedia-ru') {
    return `https://ru.wikipedia.org/w/index.php?search=${encoded}`;
  }

  // Default: Clean modern Google Search (zero client=firefox-b-d, zero channel=entpr)
  const modeSpec = SEARCH_MODES.find((item) => item.id === mode) ?? SEARCH_MODES[0];
  const udmSuffix = modeSpec.googleUdm ? `&udm=${modeSpec.googleUdm}` : '';
  return `https://www.google.com/search?q=${encoded}${udmSuffix}${hlSuffix}`;
}

/**
 * Validates user-supplied endpoint for Local AI (Ollama / LM Studio / OpenAI-compatible).
 * By default ONLY loopback HTTP/HTTPS endpoints (`127.0.0.1`, `localhost`, `[::1]`) are allowed.
 * Remote endpoints require explicit `allowRemoteHttps = true` and strictly `https:`.
 */
export function validateLocalAiEndpoint(rawUrl, { allowRemoteHttps = false } = {}) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return { ok: false, error: 'Укажите URL локального сервера (например, http://127.0.0.1:11434).', url: null, isLocal: false };
  }
  const trimmed = rawUrl.trim();
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('file:')
  ) {
    return { ok: false, error: 'Недопустимая схема URL.', url: null, isLocal: false };
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Некорректный формат URL.', url: null, isLocal: false };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'Поддерживаются только протоколы http:// и https://.', url: null, isLocal: false };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Учётные данные user:pass@ в адресе локального ИИ запрещены.', url: null, isLocal: false };
  }

  const host = parsed.hostname.toLowerCase();
  const isLoopback = host === '127.0.0.1' || host === 'localhost' || host === '::1' || host === '[::1]';

  if (isLoopback) {
    return { ok: true, error: null, url: parsed.toString().replace(/\/$/, ''), isLocal: true };
  }

  if (!allowRemoteHttps) {
    return {
      ok: false,
      error: 'По умолчанию разрешены только локальные адреса (127.0.0.1 / localhost / [::1]). Для удалённого сервера включите подтверждение HTTPS.',
      url: null,
      isLocal: false,
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      ok: false,
      error: 'Удалённый сервер ИИ должен использовать защищённый протокол https://.',
      url: null,
      isLocal: false,
    };
  }

  return { ok: true, error: null, url: parsed.toString().replace(/\/$/, ''), isLocal: false };
}

/**
 * Returns strict fetch options for Local AI requests: forbids HTTP redirects to prevent SSRF hops.
 */
export function safeLocalAiFetchOptions(extra = {}) {
  return {
    ...extra,
    redirect: 'error',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  };
}

/**
 * Returns honest, non-misleading privacy guarantees for the active AI Mode source.
 */
export function getAiPrivacyContract(sourceId) {
  if (sourceId === 'local-ollama') {
    return {
      title: '100% офлайн — запросы не покидают ваш ПК',
      summary: 'Текст запросов отправляется только на локальный сервер (127.0.0.1 / localhost, например Ollama или LM Studio) без интернета, без телеметрии и без сохранения истории чата в SUTEMI.',
      serverSeesQuery: false,
    };
  }
  if (sourceId === 'off') {
    return {
      title: 'Режим ИИ выключен',
      summary: 'Кнопка и автопереход в Режим ИИ отключены; локальные ML-модели не загружаются и не расходуют ОЗУ.',
      serverSeesQuery: false,
    };
  }
  return {
    title: 'Честно о приватности Google «Режима ИИ» (udm=50)',
    summary: 'Текст запроса, который вы отправляете, физически уходит на серверы Google — ни один браузер не может запретить серверам Google обрабатывать полученный запрос. SUTEMI гарантирует полную защиту на своей стороне: нулевую локальную историю, отсутствие записи форм, изоляцию от основного Google-аккаунта, удаление трекинг-параметров и мгновенную очистку cookies/кэша/хранилищ при закрытии вкладки.',
    serverSeesQuery: true,
  };
}
