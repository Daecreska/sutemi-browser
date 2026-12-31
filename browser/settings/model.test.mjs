import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SETTINGS,
  MEMORY_MODES,
  addDomainToList,
  buildUserJsOverrides,
  filterContentPresets,
  removeDomainFromList,
  sanitizeDomain,
} from './model.mjs';
import {
  buildArtPreviewStyles,
  computeTargetDimensions,
  rotateSlot90,
  sanitizeArtConfig,
} from './art-editor.mjs';

test('sanitizeDomain and domain list CRUD validate properly', () => {
  assert.equal(sanitizeDomain('https://www.Example.COM/page?x=1'), 'example.com');
  assert.equal(sanitizeDomain('not a domain'), null);
  assert.equal(sanitizeDomain('javascript:alert(1)'), null);

  const added = addDomainToList(['discord.com'], 'https://youtube.com/watch?v=1');
  assert.equal(added.ok, true);
  assert.deepEqual(added.list, ['discord.com', 'youtube.com']);

  const dup = addDomainToList(added.list, 'youtube.com');
  assert.equal(dup.ok, false);

  const removed = removeDomainFromList(added.list, 'discord.com');
  assert.deepEqual(removed, ['youtube.com']);
});

test('filterContentPresets matches title, description, or category', () => {
  const sample = [
    { id: '1', category: 'YouTube', title: 'Shorts blocker', description: 'Hide shorts shelf' },
    { id: '2', category: 'ИИ', title: 'Anti-AI', description: 'Hide AI prompts' },
  ];
  assert.equal(filterContentPresets(sample, 'shorts').length, 1);
  assert.equal(filterContentPresets(sample, 'ии').length, 1);
  assert.equal(filterContentPresets(sample, '').length, 2);
});

test('buildUserJsOverrides defaults to memory-saver, dark theme, Russian Google, safe FPP, and zero dead prefs', () => {
  assert.equal(DEFAULT_SETTINGS.memoryMode, 'memory-saver');
  assert.equal(DEFAULT_SETTINGS.rfpEnabled, false);
  assert.deepEqual(MEMORY_MODES.map((m) => m.id), ['balanced', 'memory-saver', 'ultra-light', 'hardened']);

  const out = buildUserJsOverrides({
    ...DEFAULT_SETTINGS,
    dohProvider: 'mullvad',
    verticalTabs: true,
    memoryMode: 'ultra-light',
    sleepIdleMinutes: 2,
  }, 'dark');

  // Theme & Google hygiene
  assert.ok(out.includes('user_pref("ui.systemUsesDarkTheme", 1);'));
  assert.ok(out.includes('user_pref("layout.css.prefers-color-scheme.content-override", 0);'));
  assert.ok(out.includes('user_pref("browser.display.background_color.dark", "#0b0d11");'));
  assert.ok(out.includes('user_pref("intl.accept_languages", "ru-RU,ru,en-US,en");'));
  assert.ok(out.includes('user_pref("privacy.resistFingerprinting", false);'));
  assert.ok(out.includes('user_pref("privacy.fingerprintingProtection", true);'));
  assert.ok(out.includes('-CSSPrefersColorScheme'));
  assert.ok(out.includes('user_pref("sutemi.google.search.stripPartnerParams", true);'));
  assert.ok(out.includes('user_pref("sutemi.google.search.upgradeTbmIschToUdm2", true);'));
  assert.ok(out.includes('user_pref("sutemi.google.search.webcompatUa", false);'));

  // Zero dead/removed prefs
  assert.ok(!out.includes('privacy.donottrackheader.enabled'));
  assert.ok(!out.includes('user_pref("browser.tabs.remote.warmup.enabled"'));
  assert.ok(!out.includes('user_pref("javascript.options.mem.high_water_mark"'));

  // Memory profile & sleeping tabs
  assert.ok(out.includes('user_pref("dom.ipc.processPrelaunch.enabled", false);'));
  assert.ok(out.includes('user_pref("dom.ipc.processCount", 1);'));
  assert.ok(out.includes('user_pref("browser.tabs.unloadOnLowMemory", true);'));
  assert.ok(out.includes('user_pref("browser.tabs.min_inactive_duration_before_unload", 120000);'));
  assert.ok(out.includes('user_pref("sutemi.memory.profile", "ultra-light");'));
  assert.ok(out.includes('user_pref("sidebar.verticalTabs", true);'));
  assert.ok(out.includes('user_pref("network.trr.uri", "https://dns.mullvad.net/dns-query");'));

  // AI Mode & unlocked AIControls
  assert.ok(out.includes('user_pref("sutemi.aiMode.source", "google-ai-mode");'));
  assert.ok(out.includes('user_pref("sutemi.aiMode.noHistory", true);'));
  assert.ok(out.includes('user_pref("sutemi.aiMode.isolateGoogleAccount", true);'));
  assert.ok(out.includes('user_pref("sutemi.aiMode.clearOnTabClose", true);'));
  assert.ok(out.includes('user_pref("sutemi.aiMode.localEndpoint", "http://127.0.0.1:11434");'));
  assert.ok(out.includes('user_pref("browser.ai.control.default", "blocked");'));
  assert.ok(out.includes('user_pref("browser.ml.enable", false);'));

  // Reject unapproved remote HTTP AI endpoint
  const badRemote = buildUserJsOverrides({
    ...DEFAULT_SETTINGS,
    aiCustomServerUrl: 'http://evil.example.com:8080',
    aiAllowRemoteHttps: false,
  });
  assert.ok(!badRemote.includes('evil.example.com'));

  // Light theme sync
  const lightSync = buildUserJsOverrides({ ...DEFAULT_SETTINGS, siteThemeMode: 'sync' }, 'light');
  assert.ok(lightSync.includes('user_pref("layout.css.prefers-color-scheme.content-override", 1);'));

  // Opt-in AI controls & RFP
  const aiOn = buildUserJsOverrides({
    ...DEFAULT_SETTINGS,
    rfpEnabled: true,
    disableAccessibility: true,
    aiMasterEnabled: true,
    aiFeatures: {
      ...DEFAULT_SETTINGS.aiFeatures,
      translations: true,
      sidebarChatbot: true,
      customWidgets: true,
    },
    aiChatbotProvider: 'custom-local',
    aiCustomServerUrl: 'http://127.0.0.1:11434',
  });
  assert.ok(aiOn.includes('user_pref("privacy.resistFingerprinting", true);'));
  assert.ok(aiOn.includes('user_pref("accessibility.force_disabled", 1);'));
  assert.ok(aiOn.includes('user_pref("browser.ai.control.default", "available");'));
  assert.ok(aiOn.includes('user_pref("browser.ai.control.translations", "available");'));
  assert.ok(aiOn.includes('user_pref("browser.ai.control.sidebarChatbot", "available");'));
  assert.ok(aiOn.includes('user_pref("browser.ai.control.generatedWidgets", "available");'));
  assert.ok(aiOn.includes('user_pref("browser.ai.control.smartWindow", "blocked");'));
  assert.ok(aiOn.includes('user_pref("browser.ml.chat.provider", "http://127.0.0.1:11434");'));
});

test('art editor rotation, WebP target math, and CSS preview stay safe and bounded', () => {
  const dims = computeTargetDimensions(2400, 1200, 1200, 320);
  assert.equal(dims.width, 640);
  assert.equal(dims.height, 320);

  const rotated = rotateSlot90({ rotation: 270, zoom: 1.5, focusX: 120, focusY: -10 });
  assert.equal(rotated.rotation, 0);
  assert.equal(rotated.focusX, 100);
  assert.equal(rotated.focusY, 0);

  const safe = sanitizeArtConfig({ dataUrl: 'javascript:alert(1)', blur: 99, monochrome: true });
  assert.equal(safe.dataUrl, null);
  assert.equal(safe.blur, 16);

  const styles = buildArtPreviewStyles({ monochrome: true, blur: 4, dim: 30, zoom: 1.2, rotation: 90, vignette: 80 });
  assert.equal(styles.transform, 'rotate(90deg) scale(1.20)');
  assert.ok(styles.filter.includes('grayscale(1)'));
  assert.ok(styles.filter.includes('blur(4px)'));
  assert.equal(styles.vignetteOpacity, '0.80');
});
