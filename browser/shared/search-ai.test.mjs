import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MEMORY_PROFILES,
  buildSearchUrl,
  getAiPrivacyContract,
  getMemoryProfile,
  isGoogleAiModeUrl,
  isGoogleSearchUrl,
  resolveContentColorSchemeOverride,
  stripGoogleTrackingParams,
  validateLocalAiEndpoint,
} from './search-ai.mjs';

test('stripGoogleTrackingParams removes Firefox partner & tracking params while preserving functional params', () => {
  const dirty = 'https://www.google.com/search?client=firefox-b-d&channel=entpr&q=%D0%BC%D0%B5%D0%BC%D1%8B&tbm=isch&ei=abc123&ved=xyz&sxsrf=tok&gs_lp=foo&oq=bar&uact=5&aqs=chrome&sourceid=chrome&sca_esv=99&start=20&safe=active&lr=lang_ru&tbs=qdr:w';

  const mild = stripGoogleTrackingParams(dirty, { aggressive: false, upgradeTbmIsch: true, enforceLang: 'ru' });
  assert.equal(mild.changed, true);
  assert.equal(mild.upgradedImages, true);
  assert.ok(!mild.url.includes('client=firefox-b-d'));
  assert.ok(!mild.url.includes('channel=entpr'));
  assert.ok(!mild.url.includes('tbm=isch'));
  assert.ok(mild.url.includes('udm=2'));
  assert.ok(mild.url.includes('hl=ru'));
  assert.ok(mild.url.includes('ei=abc123'));

  const strict = stripGoogleTrackingParams(dirty, { aggressive: true, upgradeTbmIsch: true, enforceLang: 'ru' });
  assert.ok(!strict.url.includes('client='));
  assert.ok(!strict.url.includes('channel='));
  assert.ok(!strict.url.includes('ei='));
  assert.ok(!strict.url.includes('ved='));
  assert.ok(!strict.url.includes('sxsrf='));
  assert.ok(!strict.url.includes('gs_lp='));
  assert.ok(!strict.url.includes('oq='));
  assert.ok(!strict.url.includes('uact='));
  assert.ok(!strict.url.includes('aqs='));
  assert.ok(!strict.url.includes('sourceid='));
  assert.ok(strict.url.includes('q='));
  assert.ok(strict.url.includes('udm=2'));
  assert.ok(strict.url.includes('hl=ru'));
  assert.ok(strict.url.includes('sca_esv=99'));
  assert.ok(strict.url.includes('start=20'));
  assert.ok(strict.url.includes('safe=active'));
  assert.ok(strict.url.includes('lr=lang_ru'));
  assert.ok(strict.url.includes('tbs=qdr%3Aw'));
});

test('stripGoogleTrackingParams leaves non-Google URLs untouched', () => {
  const other = 'https://example.com/search?client=foo&tbm=isch&q=hello';
  const res = stripGoogleTrackingParams(other, { aggressive: true, upgradeTbmIsch: true, enforceLang: 'ru' });
  assert.equal(res.changed, false);
  assert.equal(res.url, other);
});

test('buildSearchUrl produces clean URLs for all/images/videos/ai modes across engines', () => {
  const gAll = buildSearchUrl({ query: 'привет', engineId: 'google', mode: 'all', lang: 'ru' });
  assert.equal(gAll, 'https://www.google.com/search?q=%D0%BF%D1%80%D0%B8%D0%B2%D0%B5%D1%82&hl=ru');
  assert.ok(!gAll.includes('client='));
  assert.ok(!gAll.includes('channel='));

  const gImg = buildSearchUrl({ query: 'мемы', engineId: 'google', mode: 'images', lang: 'ru' });
  assert.equal(gImg, 'https://www.google.com/search?q=%D0%BC%D0%B5%D0%BC%D1%8B&udm=2&hl=ru');
  assert.ok(!gImg.includes('tbm=isch'));

  const gVid = buildSearchUrl({ query: 'rust', engineId: 'google', mode: 'videos', lang: 'en' });
  assert.equal(gVid, 'https://www.google.com/search?q=rust&udm=7&hl=en');

  const gAi = buildSearchUrl({ query: 'объясни gecko', engineId: 'duckduckgo', mode: 'ai', lang: 'ru' });
  assert.equal(gAi, 'https://www.google.com/search?q=%D0%BE%D0%B1%D1%8A%D1%8F%D1%81%D0%BD%D0%B8%20gecko&udm=50&hl=ru');
  assert.equal(isGoogleAiModeUrl(gAi), true);
  assert.equal(isGoogleSearchUrl(gImg), true);
  assert.equal(isGoogleAiModeUrl(gImg), false);

  const ddg = buildSearchUrl({ query: 'test', engineId: 'duckduckgo', mode: 'all', lang: 'ru' });
  assert.equal(ddg, 'https://duckduckgo.com/?q=test&kl=ru-ru');

  const custom = buildSearchUrl({
    query: 'firefox',
    engineId: 'custom',
    mode: 'all',
    customTemplate: 'https://search.example.org/?q={searchTerms}',
  });
  assert.equal(custom, 'https://search.example.org/?q=firefox');
});

test('validateLocalAiEndpoint enforces loopback by default and HTTPS when remote opted in', () => {
  assert.equal(validateLocalAiEndpoint('http://127.0.0.1:11434').ok, true);
  assert.equal(validateLocalAiEndpoint('http://localhost:1234/v1').ok, true);
  assert.equal(validateLocalAiEndpoint('http://[::1]:11434').ok, true);

  assert.equal(validateLocalAiEndpoint('http://evil.example.com:11434').ok, false);
  assert.equal(validateLocalAiEndpoint('https://api.example.com/v1').ok, false);
  assert.equal(validateLocalAiEndpoint('https://api.example.com/v1', { allowRemoteHttps: true }).ok, true);
  assert.equal(validateLocalAiEndpoint('http://api.example.com/v1', { allowRemoteHttps: true }).ok, false);
  assert.equal(validateLocalAiEndpoint('javascript:alert(1)').ok, false);
  assert.equal(validateLocalAiEndpoint('file:///etc/passwd').ok, false);
});

test('resolveContentColorSchemeOverride and AI privacy contract are accurate and honest', () => {
  assert.equal(resolveContentColorSchemeOverride('sync', 'dark'), 0);
  assert.equal(resolveContentColorSchemeOverride('sync', 'midnight-lavender'), 0);
  assert.equal(resolveContentColorSchemeOverride('sync', 'anime-night'), 0);
  assert.equal(resolveContentColorSchemeOverride('sync', 'monochrome'), 0);
  assert.equal(resolveContentColorSchemeOverride('sync', 'light'), 1);
  assert.equal(resolveContentColorSchemeOverride('always-dark', 'light'), 0);
  assert.equal(resolveContentColorSchemeOverride('always-light', 'dark'), 1);
  assert.equal(resolveContentColorSchemeOverride('system', 'dark'), 2);

  const cloud = getAiPrivacyContract('google-ai-mode');
  assert.equal(cloud.serverSeesQuery, true);
  assert.ok(cloud.summary.includes('серверы Google'));

  const local = getAiPrivacyContract('local-ollama');
  assert.equal(local.serverSeesQuery, false);
  assert.ok(local.summary.includes('127.0.0.1'));
});

test('MEMORY_PROFILES contain 4 distinct tiers with verified Firefox 162.0.2 prefs and no removed prefs', () => {
  assert.equal(MEMORY_PROFILES.length, 4);
  const bal = getMemoryProfile('balanced');
  const saver = getMemoryProfile('memory-saver');
  const ultra = getMemoryProfile('ultra-light');
  const hardened = getMemoryProfile('hardened');

  assert.equal(bal.prefs['dom.ipc.processPrelaunch.enabled'], false);
  assert.equal(saver.prefs['dom.ipc.processPrelaunch.enabled'], false);
  assert.equal(ultra.prefs['dom.ipc.processPrelaunch.enabled'], false);
  assert.equal(hardened.prefs['dom.ipc.processPrelaunch.enabled'], false);
  assert.equal(hardened.prefs['fission.autostart'], true);
  assert.equal(hardened.prefs['dom.ipc.processCount.webIsolated'], 4);
  assert.equal(hardened.prefs['browser.cache.disk.enable'], false);

  assert.equal(bal.prefs['browser.low_commit_space_threshold_mb'], 1536);
  assert.equal(saver.prefs['browser.low_commit_space_threshold_mb'], 3072);
  assert.equal(ultra.prefs['browser.low_commit_space_threshold_mb'], 4096);
  assert.ok(bal.prefs['browser.low_commit_space_threshold_mb'] < saver.prefs['browser.low_commit_space_threshold_mb']);
  assert.ok(saver.prefs['browser.low_commit_space_threshold_mb'] < ultra.prefs['browser.low_commit_space_threshold_mb']);

  assert.ok(bal.prefs['browser.cache.memory.capacity'] > saver.prefs['browser.cache.memory.capacity']);
  assert.ok(saver.prefs['browser.cache.memory.capacity'] > ultra.prefs['browser.cache.memory.capacity']);
  assert.equal(saver.prefs['browser.sessionhistory.max_total_viewers'], 0);
  assert.equal(ultra.prefs['browser.sessionhistory.max_total_viewers'], 0);

  for (const profile of MEMORY_PROFILES) {
    assert.equal('browser.tabs.remote.warmup.enabled' in profile.prefs, false);
    assert.equal('privacy.donottrackheader.enabled' in profile.prefs, false);
    assert.equal('javascript.options.mem.high_water_mark' in profile.prefs, false);
  }
});
