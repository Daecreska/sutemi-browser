/**
 * SUTEMI — Pure decoupled Settings, Google Hygiene, AI Mode, Privacy, Filters & Performance model.
 * Verified against Mozilla Firefox 162.0.2 preference names.
 * Generates real `user.js` overrides without dead/removed prefs (no Do Not Track,
 * no browser.tabs.remote.warmup.enabled, no lowered javascript.options.mem.high_water_mark).
 */

import {
  AI_MODE_SOURCES,
  GOOGLE_LANG_OPTIONS,
  MEMORY_PROFILES,
  SITE_THEME_MODES,
  SLEEP_IDLE_OPTIONS,
  getAiPrivacyContract,
  getGoogleLangConfig,
  getMemoryProfile,
  resolveContentColorSchemeOverride,
  validateLocalAiEndpoint,
} from '../shared/search-ai.mjs';

export {
  AI_MODE_SOURCES,
  GOOGLE_LANG_OPTIONS,
  MEMORY_PROFILES,
  SITE_THEME_MODES,
  SLEEP_IDLE_OPTIONS,
  getAiPrivacyContract,
  getGoogleLangConfig,
  getMemoryProfile,
  resolveContentColorSchemeOverride,
  validateLocalAiEndpoint,
};

export const SETTINGS_SECTIONS = [
  { id: 'general', label: 'Общие', icon: 'sliders' },
  { id: 'appearance', label: 'Внешний вид и баннеры', icon: 'palette', banner: true },
  { id: 'newtab', label: 'Главная страница', icon: 'home' },
  { id: 'tabs', label: 'Вкладки', icon: 'layers' },
  { id: 'filters', label: 'Защита и фильтры контента', icon: 'filter', banner: true },
  { id: 'privacy', label: 'Конфиденциальность и безопасность', icon: 'shield', banner: true },
  { id: 'ai', label: 'ИИ-функции и Режим ИИ', icon: 'sparkle', banner: true },
  { id: 'performance', label: 'Память и производительность', icon: 'zap' },
  { id: 'search', label: 'Поиск Google и движки', icon: 'search' },
  { id: 'extensions', label: 'Расширения', icon: 'puzzle' },
  { id: 'downloads', label: 'Загрузки', icon: 'download' },
  { id: 'updates', label: 'Приватность / Обновления', icon: 'refresh' },
];

export const WEBRTC_MODES = [
  { id: 'default', label: 'По умолчанию', prefs: { 'media.peerconnection.enabled': true, 'media.peerconnection.ice.default_address_only': false, 'media.peerconnection.ice.proxy_only_if_behind_proxy': false, 'media.peerconnection.ice.no_host': false } },
  { id: 'default-route', label: 'Только дефолтный маршрут (рекомендуется)', prefs: { 'media.peerconnection.enabled': true, 'media.peerconnection.ice.default_address_only': true, 'media.peerconnection.ice.proxy_only_if_behind_proxy': true, 'media.peerconnection.ice.no_host': false } },
  { id: 'no-host', label: 'Без локального хоста', prefs: { 'media.peerconnection.enabled': true, 'media.peerconnection.ice.default_address_only': true, 'media.peerconnection.ice.proxy_only_if_behind_proxy': true, 'media.peerconnection.ice.no_host': true } },
  { id: 'proxy-only', label: 'Только через прокси', prefs: { 'media.peerconnection.enabled': true, 'media.peerconnection.ice.default_address_only': true, 'media.peerconnection.ice.proxy_only_if_behind_proxy': true, 'media.peerconnection.ice.proxy_only': true } },
  { id: 'disabled', label: 'Полностью выключено', prefs: { 'media.peerconnection.enabled': false } },
];

export const DOH_PROVIDERS = [
  { id: 'system', label: 'Системный DNS (без скрытого перенаправления)', mode: 0, uri: '' },
  { id: 'quad9', label: 'Quad9 (приватный, без логов)', mode: 2, uri: 'https://dns.quad9.net/dns-query' },
  { id: 'mullvad', label: 'Mullvad DNS (no-logging)', mode: 2, uri: 'https://dns.mullvad.net/dns-query' },
  { id: 'cloudflare', label: 'Cloudflare 1.1.1.1', mode: 2, uri: 'https://mozilla.cloudflare-dns.com/dns-query' },
  { id: 'custom', label: 'Свой DoH-URL', mode: 2, uri: '' },
];

/**
 * Synced directly with MEMORY_PROFILES (`balanced`, `memory-saver`, `ultra-light`).
 */
export const MEMORY_MODES = MEMORY_PROFILES.map((profile) => ({
  id: profile.id,
  label: profile.label,
  description: profile.description,
  warning: profile.warning ?? null,
  unloadOnLowMemory: profile.unloadOnLowMemory,
  idleMinutes: profile.idleMinutes,
  idleMs: profile.idleMinutes * 60000,
}));

export const HISTORY_LIMITS = [
  { id: '30', label: '30 дней', maxPages: 12000, ageDays: 30 },
  { id: '90', label: '90 дней', maxPages: 30000, ageDays: 90 },
  { id: '180', label: '180 дней', maxPages: 60000, ageDays: 180 },
  { id: 'unlimited', label: 'Без лимита', maxPages: -1, ageDays: 0 },
];

export const RECALL_MODES = [
  { id: 'off', label: 'Выключено' },
  { id: 'private', label: 'Только в приватных окнах (рекомендуется)' },
  { id: 'always', label: 'Всегда' },
];

export const AI_FEATURES = [
  {
    id: 'translations',
    label: 'Локальный перевод страниц',
    prefKey: 'browser.ai.control.translations',
    policyKey: 'Translations',
    hint: 'Переводит страницы локально на устройстве без отправки текста в сторонние облака.',
  },
  {
    id: 'sidebarChatbot',
    label: 'Чат-бот в сайдбаре',
    prefKey: 'browser.ai.control.sidebarChatbot',
    policyKey: 'SidebarChatbot',
    hint: 'Открывает выбранного вами провайдера (включая локальный сервер Ollama/LM Studio) в боковой панели.',
  },
  {
    id: 'linkPreviewKeyPoints',
    label: 'Предпросмотр ссылок (ключевые пункты)',
    prefKey: 'browser.ai.control.linkPreviewKeyPoints',
    policyKey: 'LinkPreviewKeyPoints',
    hint: 'Краткие пункты при наведении/предпросмотре ссылок.',
  },
  {
    id: 'smartTabGroups',
    label: 'Умные группы вкладок',
    prefKey: 'browser.ai.control.smartTabGroups',
    policyKey: 'SmartTabGroups',
    hint: 'Подсказывает названия и объединение похожих вкладок.',
  },
  {
    id: 'pdfjsAltText',
    label: 'Alt-текст изображений в PDF',
    prefKey: 'browser.ai.control.pdfjsAltText',
    policyKey: 'PDFAltText',
    hint: 'Локально генерирует текстовые описания к изображениям внутри PDF.',
  },
  {
    id: 'smartWindow',
    label: 'Smart Window (контекст окна)',
    prefKey: 'browser.ai.control.smartWindow',
    policyKey: 'SmartWindow',
    hint: 'Экспериментальные подсказки по контексту открытого окна Firefox 162.',
  },
  {
    id: 'speechRecognition',
    label: 'Распознавание речи (политика AIControls)',
    prefKey: 'AIControls.SpeechRecognition',
    policyKey: 'SpeechRecognition',
    hint: 'Управляется политикой AIControls (Locked: false).',
  },
  {
    id: 'customWidgets',
    label: 'Кастомные ИИ-виджеты (CustomWidgets)',
    prefKey: 'browser.ai.control.generatedWidgets',
    policyKey: 'CustomWidgets',
    hint: 'Управляет сгенерированными ИИ-виджетами (policies.json не сбрасывает ваш выбор при перезапуске).',
  },
];

export const AI_CHATBOT_PROVIDERS = [
  { id: 'none', label: 'Не выбран', url: '' },
  { id: 'custom-local', label: 'Свой / локальный сервер (Ollama, LM Studio)', url: '' },
  { id: 'duckai', label: 'Duck.ai', url: 'https://duckduckgo.com/?q=DuckDuckGo+AI+Chat&ia=chat&duckai=1' },
  { id: 'chatgpt', label: 'ChatGPT', url: 'https://chatgpt.com' },
  { id: 'claude', label: 'Claude', url: 'https://claude.ai/new' },
  { id: 'gemini', label: 'Gemini', url: 'https://gemini.google.com' },
];

export const DEFAULT_SETTINGS = {
  // Appearance & Site Theme
  siteThemeMode: 'sync',
  // Google Search Hygiene
  googleSearchLang: 'ru',
  googleStripPartnerParams: true,
  googleUpgradeImagesUdm2: true,
  googleWebcompatUa: false,
  // Privacy & Security
  gpcEnabled: true,
  queryStripping: true,
  bounceTracking: true,
  refererTrimming: true,
  ampRedirectNote: false,
  webrtcMode: 'default-route',
  spoofEnglish: false,
  rfpEnabled: false,
  recallMode: 'private',
  // Toggleable Firefox AI Controls (OFF by default, never hard-locked)
  aiMasterEnabled: false,
  aiFeatures: {
    translations: false,
    sidebarChatbot: false,
    linkPreviewKeyPoints: false,
    smartTabGroups: false,
    pdfjsAltText: false,
    smartWindow: false,
    speechRecognition: false,
    customWidgets: false,
  },
  aiChatbotProvider: 'none',
  aiCustomServerUrl: 'http://127.0.0.1:11434',
  // Dedicated «Режим ИИ» (udm=50 isolated OR local Ollama/LM Studio)
  aiModeSource: 'google-ai-mode',
  aiNoHistory: true,
  aiIsolateGoogleAccount: true,
  aiClearOnTabClose: true,
  aiAllowRemoteHttps: false,
  hideGoogleAiOverviews: false,
  // History & Permissions
  historyRetention: '90',
  clearOnShutdown: false,
  pushEnabled: false,
  containersEnabled: true,
  blockAutoplay: true,
  blockGeo: true,
  blockCameraMic: true,
  blockClipboard: false,
  dohProvider: 'system',
  dohCustomUri: '',
  safeBrowsingEnabled: true,
  // Tabs
  verticalTabs: false,
  compactChrome: true,
  // Performance & RAM savings (AMD Radeon iGPU + 13.9 GB usable RAM)
  memoryMode: 'memory-saver',
  sleepIdleMinutes: 5,
  allowPinnedUnload: false,
  disableAccessibility: false,
  bfcacheViewers: 0,
  disablePrefetch: true,
  hwVideoDecode: true,
  hwAccelEnabled: true,
  gameModeActive: false,
  sleepWhitelist: ['discord.com', 'web.telegram.org'],
  // Filters (uBO-managed catalog state for preset export)
  enabledFilterPresets: [
    'cookie-banners',
    'fanboy-annoyances',
    'anti-ai-suggestions',
    'yt-shorts',
    'yt-end-elements',
    'yt-playables',
  ],
  filterExceptions: [],
  // Art slots
  artSlots: {},
};

export function sanitizeDomain(raw) {
  if (typeof raw !== 'string') return null;
  let cleaned = raw.trim().toLowerCase();
  if (!cleaned) return null;
  cleaned = cleaned.replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '');
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(cleaned)) return null;
  return cleaned;
}

export function addDomainToList(list, rawDomain) {
  const domain = sanitizeDomain(rawDomain);
  if (!domain) return { ok: false, error: 'Введите корректный домен (например, example.com).', list };
  if (list.includes(domain)) return { ok: false, error: 'Домен уже в списке.', list };
  return { ok: true, error: null, list: [...list, domain] };
}

export function removeDomainFromList(list, domain) {
  return list.filter((item) => item !== domain);
}

export function filterContentPresets(presets, query) {
  if (!Array.isArray(presets)) return [];
  const q = typeof query === 'string' ? query.trim().toLowerCase() : '';
  if (!q) return presets;
  return presets.filter(
    (p) =>
      p.title.toLowerCase().includes(q) ||
      p.description.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q),
  );
}

export function formatPrefValue(value) {
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') return String(value);
  return JSON.stringify(String(value));
}

/**
 * Exports verified Firefox 162.0.2 `user.js` preferences from the current Settings state.
 * Never emits dead/removed prefs (`privacy.donottrackheader.enabled`,
 * `browser.tabs.remote.warmup.enabled`, lowered `javascript.options.mem.high_water_mark`).
 */
export function buildUserJsOverrides(state, sutemiThemeId = 'dark') {
  const s = { ...DEFAULT_SETTINGS, ...(state || {}) };
  const colorSchemeOverride = resolveContentColorSchemeOverride(s.siteThemeMode, sutemiThemeId);
  const langCfg = getGoogleLangConfig(s.googleSearchLang);
  const rfpOn = Boolean(s.rfpEnabled);
  const profile = getMemoryProfile(s.memoryMode);
  const idleMinutes = Number.isFinite(Number(s.sleepIdleMinutes))
    ? Math.max(0, Math.min(240, Math.round(Number(s.sleepIdleMinutes))))
    : profile.idleMinutes;

  const lines = [
    '// SUTEMI — Exported user.js overrides (Firefox 162.0.2)',
    '// Place in your SUTEMI/Firefox profile folder and restart.',
    '// Note: Do Not Track (removed in FF135) and browser.tabs.remote.warmup.enabled are excluded.',
    '',
    '// --- Theme & Dark Anti-Flash ---',
    `user_pref("ui.systemUsesDarkTheme", ${colorSchemeOverride === 1 ? 0 : 1});`,
    `user_pref("layout.css.prefers-color-scheme.content-override", ${colorSchemeOverride});`,
    'user_pref("browser.display.background_color.dark", "#0b0d11");',
    '',
    '// --- Language & Google Search Hygiene ---',
  ];

  if (langCfg.acceptLanguages && !s.spoofEnglish) {
    lines.push(`user_pref("intl.accept_languages", ${JSON.stringify(langCfg.acceptLanguages)});`);
  }
  lines.push(
    `user_pref("privacy.spoof_english", ${s.spoofEnglish ? 2 : 0});`,
    `user_pref("sutemi.google.search.lang", ${JSON.stringify(langCfg.id)});`,
    `user_pref("sutemi.google.search.stripPartnerParams", ${formatPrefValue(Boolean(s.googleStripPartnerParams))});`,
    `user_pref("sutemi.google.search.upgradeTbmIschToUdm2", ${formatPrefValue(Boolean(s.googleUpgradeImagesUdm2))});`,
    `user_pref("sutemi.google.search.webcompatUa", ${formatPrefValue(Boolean(s.googleWebcompatUa))});`,
    `user_pref("sutemi.google.search.hideAiOverviews", ${formatPrefValue(Boolean(s.hideGoogleAiOverviews))});`,
    '',
    '// --- Privacy & Fingerprinting Protection ---',
    `user_pref("privacy.resistFingerprinting", ${formatPrefValue(rfpOn)});`,
    `user_pref("privacy.resistFingerprinting.pbmode", ${formatPrefValue(rfpOn)});`,
    `user_pref("privacy.fingerprintingProtection", ${formatPrefValue(!rfpOn)});`,
    `user_pref("privacy.fingerprintingProtection.pbmode", ${formatPrefValue(!rfpOn)});`,
    `user_pref("privacy.fingerprintingProtection.overrides", "+AllTargets,-CSSPrefersColorScheme,-FrameRate,-JSDateTimeUTC,-CanvasRandomization");`,
    `user_pref("privacy.globalprivacycontrol.enabled", ${formatPrefValue(Boolean(s.gpcEnabled))});`,
    `user_pref("privacy.query_stripping.enabled", ${formatPrefValue(Boolean(s.queryStripping))});`,
    `user_pref("privacy.query_stripping.enabled.pbmode", ${formatPrefValue(Boolean(s.queryStripping))});`,
    `user_pref("privacy.bounceTrackingProtection.mode", ${s.bounceTracking ? 1 : 0});`,
    `user_pref("network.http.referer.XOriginTrimmingPolicy", ${s.refererTrimming ? 2 : 0});`,
    `user_pref("dom.push.enabled", ${formatPrefValue(Boolean(s.pushEnabled))});`,
    `user_pref("privacy.userContext.enabled", ${formatPrefValue(Boolean(s.containersEnabled))});`,
    `user_pref("privacy.userContext.ui.enabled", ${formatPrefValue(Boolean(s.containersEnabled))});`,
    `user_pref("media.autoplay.default", ${s.blockAutoplay ? 5 : 0});`,
    `user_pref("permissions.default.geo", ${s.blockGeo ? 2 : 0});`,
    `user_pref("permissions.default.camera", ${s.blockCameraMic ? 2 : 0});`,
    `user_pref("permissions.default.microphone", ${s.blockCameraMic ? 2 : 0});`,
    `user_pref("dom.events.asyncClipboard.readText", ${formatPrefValue(!s.blockClipboard)});`,
    `user_pref("privacy.sanitize.sanitizeOnShutdown", ${formatPrefValue(Boolean(s.clearOnShutdown))});`,
    `user_pref("browser.safebrowsing.malware.enabled", ${formatPrefValue(Boolean(s.safeBrowsingEnabled))});`,
    `user_pref("browser.safebrowsing.phishing.enabled", ${formatPrefValue(Boolean(s.safeBrowsingEnabled))});`,
  );

  // WebRTC mode
  const webrtc = WEBRTC_MODES.find((m) => m.id === s.webrtcMode) ?? WEBRTC_MODES[1];
  for (const [key, val] of Object.entries(webrtc.prefs)) {
    lines.push(`user_pref("${key}", ${formatPrefValue(val)});`);
  }

  // Dedicated AI Mode (udm=50 isolated OR local Ollama/LM Studio)
  const localValidation = validateLocalAiEndpoint(s.aiCustomServerUrl || '', {
    allowRemoteHttps: Boolean(s.aiAllowRemoteHttps),
  });
  lines.push(
    '',
    '// --- SUTEMI AI Mode (ephemeral container / local Ollama) ---',
    `user_pref("sutemi.aiMode.source", ${JSON.stringify(String(s.aiModeSource || 'google-ai-mode'))});`,
    `user_pref("sutemi.aiMode.noHistory", ${formatPrefValue(Boolean(s.aiNoHistory))});`,
    `user_pref("sutemi.aiMode.isolateGoogleAccount", ${formatPrefValue(Boolean(s.aiIsolateGoogleAccount))});`,
    `user_pref("sutemi.aiMode.clearOnTabClose", ${formatPrefValue(Boolean(s.aiClearOnTabClose))});`,
    `user_pref("sutemi.aiMode.allowRemoteHttps", ${formatPrefValue(Boolean(s.aiAllowRemoteHttps))});`,
  );
  if (localValidation.ok && localValidation.url) {
    lines.push(`user_pref("sutemi.aiMode.localEndpoint", ${JSON.stringify(localValidation.url)});`);
  }

  // AI Controls (Firefox 162.0.2 — OFF by default, unlocked and toggleable)
  const master = Boolean(s.aiMasterEnabled);
  const feat = { ...DEFAULT_SETTINGS.aiFeatures, ...(s.aiFeatures || {}) };
  const ctrl = (enabled) => (master && enabled ? 'available' : 'blocked');
  const anyMl =
    master &&
    (feat.sidebarChatbot || feat.linkPreviewKeyPoints || feat.smartTabGroups || feat.pdfjsAltText || feat.smartWindow);

  lines.push(
    '',
    '// --- Firefox 162.0.2 AIControls (unlocked) ---',
    `user_pref("browser.ai.control.default", ${formatPrefValue(master ? 'available' : 'blocked')});`,
    `user_pref("browser.ai.control.sidebarChatbot", ${formatPrefValue(ctrl(feat.sidebarChatbot))});`,
    `user_pref("browser.ai.control.linkPreviewKeyPoints", ${formatPrefValue(ctrl(feat.linkPreviewKeyPoints))});`,
    `user_pref("browser.ai.control.smartTabGroups", ${formatPrefValue(ctrl(feat.smartTabGroups))});`,
    `user_pref("browser.ai.control.translations", ${formatPrefValue(ctrl(feat.translations))});`,
    `user_pref("browser.ai.control.pdfjsAltText", ${formatPrefValue(ctrl(feat.pdfjsAltText))});`,
    `user_pref("browser.ai.control.smartWindow", ${formatPrefValue(ctrl(feat.smartWindow))});`,
    `user_pref("browser.ai.control.generatedWidgets", ${formatPrefValue(ctrl(feat.customWidgets))});`,
    `user_pref("browser.ml.enable", ${formatPrefValue(anyMl)});`,
    `user_pref("extensions.ml.enabled", ${formatPrefValue(anyMl)});`,
    `user_pref("browser.ml.chat.enabled", ${formatPrefValue(master && Boolean(feat.sidebarChatbot))});`,
    `user_pref("browser.ml.chat.sidebar", ${formatPrefValue(master && Boolean(feat.sidebarChatbot))});`,
    `user_pref("browser.ml.linkPreview.enabled", ${formatPrefValue(master && Boolean(feat.linkPreviewKeyPoints))});`,
    `user_pref("browser.tabs.groups.smart.enabled", ${formatPrefValue(master && Boolean(feat.smartTabGroups))});`,
    `user_pref("browser.ml.pageAssist.enabled", ${formatPrefValue(master && Boolean(feat.smartWindow))});`,
    `user_pref("browser.ml.smartAssist.enabled", ${formatPrefValue(master && Boolean(feat.smartWindow))});`,
    `user_pref("pdfjs.enableAltText", ${formatPrefValue(master && Boolean(feat.pdfjsAltText))});`,
    `user_pref("browser.translations.enable", ${formatPrefValue(master && Boolean(feat.translations))});`,
  );

  if (master && feat.sidebarChatbot) {
    const provider = AI_CHATBOT_PROVIDERS.find((p) => p.id === s.aiChatbotProvider);
    const providerUrl =
      provider?.id === 'custom-local'
        ? (localValidation.ok ? localValidation.url : '')
        : provider?.url || '';
    if (providerUrl && /^https?:\/\//i.test(providerUrl)) {
      lines.push(`user_pref("browser.ml.chat.provider", ${JSON.stringify(providerUrl)});`);
    }
  }

  // History baseline
  const hist = HISTORY_LIMITS.find((h) => h.id === s.historyRetention) ?? HISTORY_LIMITS[1];
  lines.push(`user_pref("places.history.expiration.max_pages", ${hist.maxPages});`);

  // DoH
  const doh = DOH_PROVIDERS.find((d) => d.id === s.dohProvider) ?? DOH_PROVIDERS[0];
  lines.push(`user_pref("network.trr.mode", ${doh.mode});`);
  const dohUri = doh.id === 'custom' ? (s.dohCustomUri || '').trim() : doh.uri;
  if (doh.mode > 0 && dohUri.startsWith('https://')) {
    lines.push(`user_pref("network.trr.uri", ${JSON.stringify(dohUri)});`);
  }

  // Tabs & Verified Memory Profile
  lines.push(
    '',
    `// --- Memory Profile: ${profile.id} (Sleeping Tabs: ${idleMinutes} min) ---`,
    'user_pref("sidebar.revamp", true);',
    `user_pref("sidebar.verticalTabs", ${formatPrefValue(Boolean(s.verticalTabs))});`,
    `user_pref("sutemi.memory.profile", ${JSON.stringify(profile.id)});`,
    `user_pref("sutemi.sleepingTabs.idleMinutes", ${idleMinutes});`,
    `user_pref("sutemi.sleepingTabs.allowPinnedUnload", ${formatPrefValue(Boolean(s.allowPinnedUnload))});`,
    `user_pref("sutemi.sleepingTabs.whitelist", ${JSON.stringify(JSON.stringify(Array.isArray(s.sleepWhitelist) ? s.sleepWhitelist : DEFAULT_SETTINGS.sleepWhitelist))});`,
  );

  const memPrefs = { ...profile.prefs };
  if (idleMinutes > 0) {
    memPrefs['browser.tabs.min_inactive_duration_before_unload'] = idleMinutes * 60000;
  } else {
    memPrefs['browser.tabs.unloadOnLowMemory'] = false;
  }
  if (Number.isFinite(Number(state?.bfcacheViewers))) {
    memPrefs['browser.sessionhistory.max_total_viewers'] = Math.max(0, Math.min(8, Math.round(Number(state.bfcacheViewers))));
  }
  if (typeof state?.disablePrefetch === 'boolean') {
    const off = state.disablePrefetch;
    memPrefs['network.dns.disablePrefetch'] = off;
    memPrefs['network.dns.disablePrefetchFromHTTPS'] = off;
    memPrefs['network.prefetch-next'] = !off;
    memPrefs['network.predictor.enabled'] = !off;
    memPrefs['network.predictor.enable-prefetch'] = !off;
    memPrefs['network.http.speculative-parallel-limit'] = off ? 0 : 6;
  }
  if (typeof state?.hwVideoDecode === 'boolean') {
    memPrefs['media.hardware-video-decoding.enabled'] = state.hwVideoDecode;
  }

  for (const [key, val] of Object.entries(memPrefs)) {
    lines.push(`user_pref("${key}", ${formatPrefValue(val)});`);
  }

  lines.push(`user_pref("layers.acceleration.disabled", ${formatPrefValue(!s.hwAccelEnabled)});`);
  if (s.disableAccessibility) {
    lines.push('user_pref("accessibility.force_disabled", 1);');
  }
  lines.push(`// Note: Windows 11 Recall mode ("${s.recallMode}") requires patch 0007-win11-recall-block.`);

  return lines.join('\n') + '\n';
}
