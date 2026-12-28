import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SETTINGS,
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

test('buildUserJsOverrides emits GPC, unlocked AI Controls, WebRTC, DoH, and omits dead DNT', () => {
  const out = buildUserJsOverrides({
    ...DEFAULT_SETTINGS,
    dohProvider: 'mullvad',
    verticalTabs: true,
    memoryMode: 'aggressive',
  });
  assert.ok(out.includes('user_pref("privacy.globalprivacycontrol.enabled", true);'));
  assert.ok(!out.includes('privacy.donottrackheader.enabled'));
  assert.ok(out.includes('user_pref("browser.ai.control.default", "blocked");'));
  assert.ok(out.includes('user_pref("browser.ai.control.sidebarChatbot", "blocked");'));
  assert.ok(out.includes('user_pref("browser.ai.control.smartWindow", "blocked");'));
  assert.ok(out.includes('user_pref("browser.ai.control.generatedWidgets", "blocked");'));
  assert.ok(out.includes('user_pref("browser.ml.enable", false);'));
  assert.ok(out.includes('user_pref("privacy.bounceTrackingProtection.mode", 1);'));
  assert.ok(out.includes('user_pref("network.trr.uri", "https://dns.mullvad.net/dns-query");'));
  assert.ok(out.includes('user_pref("sidebar.verticalTabs", true);'));
  assert.ok(out.includes('user_pref("browser.tabs.min_inactive_duration_before_unload", 120000);'));

  const aiOn = buildUserJsOverrides({
    ...DEFAULT_SETTINGS,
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
