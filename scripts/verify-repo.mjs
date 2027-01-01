/**
 * SUTEMI repository verification script (Stage 1 + Stage 2).
 * Checks JSON schemas, Firefox 162.0.2 privacy prefs (GPC, NO dead DNT,
 * AI Kill Switch, query_stripping, WebRTC, Push, AMD iGPU tuning),
 * uBlock Origin presets, zero external CDNs, and zero watermarked/copied assets.
 * Run: `node scripts/verify-repo.mjs`
 */
import fs from 'node:fs';
import path from 'node:path';

const errors = [];

function readJson(relPath) {
  const full = path.resolve(relPath);
  if (!fs.existsSync(full)) {
    errors.push(`Missing required file: ${relPath}`);
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(full, 'utf8'));
  } catch (err) {
    errors.push(`Invalid JSON in ${relPath}: ${err.message}`);
    return null;
  }
}

// 1. Validate surfer.json
const surfer = readJson('surfer.json');
if (surfer) {
  if (surfer.name !== 'SUTEMI') errors.push('surfer.json: expected name "SUTEMI"');
  if (surfer.binaryName !== 'sutemi') errors.push('surfer.json: expected binaryName "sutemi"');
  if (surfer.version?.product !== 'firefox') errors.push('surfer.json: expected product "firefox"');
  if (!surfer.version?.version) errors.push('surfer.json: missing version.version');
  if (surfer.version?.candidate !== surfer.version?.version) {
    errors.push(`surfer.json: version.candidate ("${surfer.version?.candidate}") must match version.version ("${surfer.version?.version}")`);
  }
  if (surfer.license?.licenseType !== 'MPL-2.0') {
    errors.push('surfer.json: expected licenseType "MPL-2.0"');
  }
}

// 2. Validate policies.json
const policyDoc = readJson('configs/policies/policies.json');
if (policyDoc) {
  const p = policyDoc.policies;
  if (!p) {
    errors.push('policies.json: missing top-level "policies" object');
  } else {
    if (p.DisableTelemetry !== true) errors.push('policies.json: DisableTelemetry must be true');
    if (p.DisableFirefoxStudies !== true) errors.push('policies.json: DisableFirefoxStudies must be true');
    if (p.DisablePocket !== true) errors.push('policies.json: DisablePocket must be true');
    const ubo = p.ExtensionSettings?.['uBlock0@raymondhill.net'];
    if (!ubo) {
      errors.push('policies.json: missing uBlock0@raymondhill.net entry');
    } else {
      if (ubo.installation_mode !== 'normal_installed') {
        errors.push(`policies.json: expected uBlock installation_mode "normal_installed", got "${ubo.installation_mode}"`);
      }
      if (ubo.default_area !== 'navbar') {
        errors.push(`policies.json: expected uBlock default_area "navbar", got "${ubo.default_area}"`);
      }
      if (ubo.private_browsing !== true) {
        errors.push('policies.json: expected uBlock private_browsing to be true');
      }
      if (!ubo.install_url?.startsWith('https://addons.mozilla.org/')) {
        errors.push('policies.json: uBlock install_url must point to https://addons.mozilla.org/');
      }
    }

    const aiControls = p.AIControls;
    const requiredAiPolicyKeys = [
      'Default',
      'SidebarChatbot',
      'LinkPreviewKeyPoints',
      'SmartTabGroups',
      'Translations',
      'PDFAltText',
      'SmartWindow',
      'SpeechRecognition',
      'CustomWidgets',
    ];
    if (!aiControls || typeof aiControls !== 'object') {
      errors.push('policies.json: missing AIControls policy block');
    } else {
      for (const key of requiredAiPolicyKeys) {
        const entry = aiControls[key];
        if (!entry) {
          errors.push(`policies.json: AIControls missing key "${key}"`);
        } else {
          if (entry.Value !== 'available') {
            errors.push(`policies.json: AIControls.${key}.Value must be "available" (default "blocked" lives in sutemi-defaults.js so restart never overwrites user choice), got "${entry.Value}"`);
          }
          if (entry.Locked !== false) {
            errors.push(`policies.json: AIControls.${key}.Locked must be false (user-toggleable)`);
          }
        }
      }
    }

    const searchEngines = p.SearchEngines;
    if (!searchEngines || typeof searchEngines !== 'object') {
      errors.push('policies.json: missing SearchEngines policy block');
    } else {
      const enginesText = JSON.stringify(searchEngines);
      if (enginesText.includes('client=firefox-b-d') || enginesText.includes('channel=entpr')) {
        errors.push('policies.json: SearchEngines must NOT contain partner params client=firefox-b-d or channel=entpr');
      }
      if (!enginesText.includes('udm=2')) {
        errors.push('policies.json: SearchEngines must include Google Images using modern udm=2');
      }
      if (!enginesText.includes('udm=50')) {
        errors.push('policies.json: SearchEngines must include Google AI Mode using udm=50');
      }
      if (searchEngines.Default !== 'Google SUTEMI') {
        errors.push(`policies.json: expected SearchEngines.Default to be "Google SUTEMI", got "${searchEngines.Default}"`);
      }
    }
  }
}

// 3. Validate patches/series.json, uBlock presets & Container presets
const series = readJson('patches/series.json');
if (series && (!Array.isArray(series.patches) || series.patches.length === 0)) {
  errors.push('patches/series.json: patches array must be non-empty');
}

const uboPresets = readJson('configs/ublock/sutemi-presets.json');
if (uboPresets) {
  const ids = new Set((uboPresets.presets ?? []).map((p) => p.id));
  for (const requiredId of ['cookie-banners', 'fanboy-annoyances', 'anti-ai-suggestions', 'yt-shorts', 'yt-autodub', 'yt-end-elements', 'yt-members-only', 'yt-playables', 'yt-ambient-mode']) {
    if (!ids.has(requiredId)) errors.push(`sutemi-presets.json: missing filter preset "${requiredId}"`);
  }
}

const containers = readJson('configs/containers/presets.json');
if (containers && (!Array.isArray(containers.containers) || containers.containers.length < 5)) {
  errors.push('configs/containers/presets.json: expected at least 5 container presets');
} else if (containers && JSON.stringify(containers).includes('"disableHistory"')) {
  errors.push('configs/containers/presets.json: fake native property "disableHistory" is forbidden (handled by SutemiEphemeral.sys.mjs)');
}

// 4. Verify Firefox 162.0.2 prefs in both sutemi-defaults.js and user.js
const prefFiles = [
  { path: 'configs/prefs/sutemi-defaults.js', fn: 'pref' },
  { path: 'configs/prefs/user.js', fn: 'user_pref' },
];
const requiredPrefs = [
  ['toolkit.legacyUserProfileCustomizations.stylesheets', 'true'],
  ['ui.systemUsesDarkTheme', '1'],
  ['layout.css.prefers-color-scheme.content-override', '0'],
  ['browser.display.background_color.dark', '"#0b0d11"'],
  ['intl.accept_languages', '"ru-RU,ru,en-US,en"'],
  ['privacy.spoof_english', '0'],
  ['privacy.resistFingerprinting', 'false'],
  ['privacy.resistFingerprinting.pbmode', 'false'],
  ['privacy.fingerprintingProtection', 'true'],
  ['privacy.fingerprintingProtection.pbmode', 'true'],
  ['privacy.globalprivacycontrol.enabled', 'true'],
  ['privacy.query_stripping.enabled', 'true'],
  ['privacy.bounceTrackingProtection.mode', '1'],
  ['browser.ai.control.default', '"blocked"'],
  ['browser.ai.control.sidebarChatbot', '"blocked"'],
  ['browser.ai.control.linkPreviewKeyPoints', '"blocked"'],
  ['browser.ai.control.smartTabGroups', '"blocked"'],
  ['browser.ai.control.translations', '"blocked"'],
  ['browser.ai.control.pdfjsAltText', '"blocked"'],
  ['browser.ai.control.smartWindow', '"blocked"'],
  ['browser.ai.control.generatedWidgets', '"blocked"'],
  ['browser.ml.enable', 'false'],
  ['extensions.ml.enabled', 'false'],
  ['browser.ml.chat.enabled', 'false'],
  ['media.peerconnection.ice.default_address_only', 'true'],
  ['dom.push.enabled', 'false'],
  ['privacy.userContext.enabled', 'true'],
  ['media.hardware-video-decoding.enabled', 'true'],
  ['widget.windows.window_occlusion_tracking.enabled', 'true'],
  ['dom.ipc.processPrelaunch.enabled', 'false'],
  ['browser.tabs.unloadOnLowMemory', 'true'],
  ['browser.tabs.min_inactive_duration_before_unload', '300000'],
  ['browser.low_commit_space_threshold_mb', '3072'],
  ['sutemi.google.search.webcompatUa', 'false'],
  ['sutemi.aiMode.noHistory', 'true'],
  ['sutemi.aiMode.isolateGoogleAccount', 'true'],
  ['sutemi.privacy.cleanClipboard', 'true'],
  ['sutemi.ephemeral.mode', '"container"'],
  ['sutemi.ephemeral.noHistory', 'true'],
  ['sutemi.ephemeral.clearOnTabClose', 'true'],
  ['sutemi.gameMode.enabled', 'false'],
  ['sutemi.webPanels.suspendMinutes', '3'],
  ['dom.security.https_only_mode_pbm', 'true'],
  ['security.tls.version.min', '3'],
  ['security.ssl.require_safe_negotiation', 'true'],
  ['security.ssl.treat_unsafe_negotiation_as_broken', 'true'],
  ['security.pki.crlite_mode', '2'],
  ['security.remote_settings.crlite_filters.enabled', 'true'],
  ['security.pki.certificate_transparency.mode', '2'],
  ['security.pki.mitm_canary_issuer.enabled', 'true'],
  ['security.cert_pinning.enforcement_level', '2'],
  ['security.mixed_content.block_active_content', 'true'],
  ['security.mixed_content.block_display_content', 'true'],
  ['network.IDN_show_punycode', 'true'],
  ['fission.autostart', 'true'],
  ['pdfjs.enableScripting', 'false'],
  ['xpinstall.signatures.required', 'true'],
  ['network.protocol-handler.warn-external-default', 'true'],
  ['network.connectivity-service.enabled', 'false'],
  ['media.peerconnection.ice.no_host', 'true'],
  ['browser.taskbar.lists.enabled', 'false'],
  ['browser.taskbar.lists.frequent.enabled', 'false'],
  ['browser.crashReports.unsubmittedCheck.enabled', 'false'],
  ['signon.management.page.os-auth.enabled', 'true'],
  ['sutemi.security.shieldMode', 'false'],
  ['sutemi.privacy.tracelessMode', 'false'],
];

for (const { path: relPath, fn } of prefFiles) {
  const content = fs.readFileSync(path.resolve(relPath), 'utf8');
  // Strip comments before checking for banned dead prefs
  const activeLines = content
    .split('\n')
    .filter((line) => !line.trim().startsWith('//') && !line.trim().startsWith('/*') && !line.trim().startsWith('*'))
    .join('\n');

  if (activeLines.includes('privacy.donottrackheader.enabled')) {
    errors.push(`${relPath}: dead Do Not Track pref (removed in Firefox 135) must not be set`);
  }
  if (activeLines.includes('browser.tabs.remote.warmup.enabled')) {
    errors.push(`${relPath}: removed/non-existent pref browser.tabs.remote.warmup.enabled must not be set`);
  }
  if (activeLines.includes('javascript.options.mem.high_water_mark')) {
    errors.push(`${relPath}: legacy javascript.options.mem.high_water_mark must not be set (causes GC jank)`);
  }
  const removedIn162 = [
    'browser.ml.smartAssist.enabled',
    'browser.newtabpage.activity-stream.discoverystream.enabled',
    'browser.newtabpage.activity-stream.feeds.snippets',
    'browser.newtabpage.activity-stream.feeds.telemetry',
    'browser.newtabpage.activity-stream.section.highlights.includePocket',
    'browser.ping-centre.telemetry',
    'browser.privatebrowsing.vpnpromourl',
    'browser.urlbar.pocket.featureGate',
    'content.notify.interval',
    'dom.events.asyncClipboard.readText',
    'extensions.pocket.enabled',
    'layout.css.color-mix.enabled',
    'network.connectivity-check.enabled',
    'network.predictor.enable-prefetch',
    'network.predictor.enabled',
    'privacy.partition.network_state.ocsp_cache',
    'toolkit.coverage.endpoint.base',
    'toolkit.coverage.opt-out',
    'toolkit.telemetry.coverage.opt-out',
  ];
  for (const deadPref of removedIn162) {
    if (activeLines.includes(deadPref)) {
      errors.push(`${relPath}: removed/non-existent Firefox 162.0.2 pref "${deadPref}" must not be set`);
    }
  }
  if (activeLines.includes('privacy.resistFingerprinting.pbMode') || activeLines.includes('privacy.fingerprintingProtection.pbMode')) {
    errors.push(`${relPath}: wrong pref casing "pbMode" — Firefox requires lowercase "pbmode"`);
  }
  if (/lockPref\("browser\.ai\.control\./.test(activeLines)) {
    errors.push(`${relPath}: browser.ai.control.* must NOT use lockPref (must stay user-toggleable)`);
  }
  if (!new RegExp(`${fn}\\("browser\\.cache\\.memory\\.capacity",\\s*[1-9][0-9]*\\);`).test(activeLines)) {
    errors.push(`${relPath}: browser.cache.memory.capacity must be an explicit positive integer`);
  }
  if (!new RegExp(`${fn}\\("browser\\.sessionhistory\\.max_total_viewers",\\s*[01]\\);`).test(activeLines)) {
    errors.push(`${relPath}: browser.sessionhistory.max_total_viewers must be explicitly 0 or 1`);
  }

  for (const [key, val] of requiredPrefs) {
    const escapedKey = key.replace(/\./g, '\\.');
    const rx = new RegExp(`${fn}\\("${escapedKey}",\\s*${val}\\);`);
    if (!rx.test(activeLines)) {
      errors.push(`${relPath}: expected ${fn}("${key}", ${val});`);
    }
  }
}

// Also enforce lowercase pbmode in browser/settings/model.mjs
const settingsModelPath = path.resolve('browser/settings/model.mjs');
if (fs.existsSync(settingsModelPath)) {
  const settingsModelText = fs.readFileSync(settingsModelPath, 'utf8');
  if (settingsModelText.includes('privacy.resistFingerprinting.pbMode') || settingsModelText.includes('privacy.fingerprintingProtection.pbMode')) {
    errors.push('browser/settings/model.mjs: wrong pref casing "pbMode" — Firefox requires lowercase "pbmode"');
  }
}

// 5. Scan browser/, branding/, configs/ for forbidden brand leaks, watermarks, or external CDNs
const forbiddenPatterns = [
  { regex: /\barkion\b/i, reason: 'copied reference brand name detected' },
  { regex: /deadswqx/i, reason: 'watermarked reference handle detected' },
  { regex: /fonts\.googleapis\.com|fonts\.gstatic\.com/i, reason: 'external Google Fonts CDN forbidden' },
  { regex: /cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com/i, reason: 'external runtime CDN forbidden' },
];

function walkFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (/\.(css|html|mjs|js|svg|ftl|json|sh|ps1|txt)$/i.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

for (const folder of ['browser', 'branding', 'configs', 'installer', 'sutemi-features']) {
  for (const file of walkFiles(folder)) {
    const content = fs.readFileSync(file, 'utf8');
    for (const rule of forbiddenPatterns) {
      if (rule.regex.test(content)) {
        errors.push(`${path.relative(process.cwd(), file)}: ${rule.reason}`);
      }
    }
  }
}

// Validate updates config & honest update status
const updateConfig = readJson('configs/updates/update-config.json');
if (updateConfig) {
  if (updateConfig.signatureRequired !== true) {
    errors.push('configs/updates/update-config.json: signatureRequired must be true');
  }
  if (updateConfig.allowUnsignedInstall !== false) {
    errors.push('configs/updates/update-config.json: allowUnsignedInstall must be false');
  }
}
for (const file of ['browser/updates/index.html', 'browser/updates/app.mjs', 'browser/updates/model.mjs']) {
  const full = path.resolve(file);
  if (fs.existsSync(full)) {
    const text = fs.readFileSync(full, 'utf8');
    if (/у вас последняя версия/i.test(text)) {
      errors.push(`${file}: hardcoded fake "У вас последняя версия" message is forbidden`);
    }
  }
}

// Validate Tauri 2 installer global IPC & capabilities (prevents preview-mode fallback in sutemi-setup.exe)
const tauriConf = readJson('installer/src-tauri/tauri.conf.json');
if (tauriConf && tauriConf.app?.withGlobalTauri !== true) {
  errors.push('installer/src-tauri/tauri.conf.json: app.withGlobalTauri must be true so window.__TAURI__ is available');
}
const buildWinPath = path.resolve('.github/workflows/build-windows.yml');
if (fs.existsSync(buildWinPath)) {
  const wf = fs.readFileSync(buildWinPath, 'utf8');
  if (/npm install.*@zen-browser\/surfer/.test(wf)) {
    errors.push('.github/workflows/build-windows.yml: must not depend on broken @zen-browser/surfer npm CLI');
  }
  if (!wf.includes('SHA256SUMS')) {
    errors.push('.github/workflows/build-windows.yml: must verify Firefox source tarball against Mozilla SHA256SUMS');
  }
  if (!wf.includes('browser\\branding\\unofficial')) {
    errors.push('.github/workflows/build-windows.yml: must copy unofficial branding skeleton before overlaying sutemi branding');
  }
  if (!wf.includes('defaultPref(') || !wf.includes('autoconfig.js')) {
    errors.push('.github/workflows/build-windows.yml: must package sutemi-defaults.js via AutoConfig defaultPref()');
  }
  if (wf.includes('general.config.sandbox_enabled", false')) {
    errors.push('.github/workflows/build-windows.yml: general.config.sandbox_enabled must NOT be false (P0 hardening)');
  }
  if (!wf.includes('general.config.sandbox_enabled", true')) {
    errors.push('.github/workflows/build-windows.yml: must explicitly keep general.config.sandbox_enabled = true');
  }
  if (!wf.includes('BrowserGlue.sys.mjs') || !wf.includes('EXTRA_JS_MODULES.sutemi.features')) {
    errors.push('.github/workflows/build-windows.yml: must register sutemi modules in browser/modules/sutemi moz.build and hook BrowserGlue.sys.mjs');
  }
  if (!wf.includes('audit-prefs.py') || !wf.includes('GITHUB_STEP_SUMMARY')) {
    errors.push('.github/workflows/build-windows.yml: must audit all prefs against extracted Firefox source tree and report to GITHUB_STEP_SUMMARY');
  }
  if (!wf.includes('omni.ja')) {
    errors.push('.github/workflows/build-windows.yml: must verify SutemiBootstrap.sys.mjs in dist\\bin or omni.ja');
  }
  if (!wf.includes('browser\\gallery\\*')) {
    errors.push('.github/workflows/build-windows.yml: must stage browser\\gallery\\* into sutemi-ui\\gallery');
  }
  if (!wf.includes('"// SUTEMI AutoConfig')) {
    errors.push('.github/workflows/build-windows.yml: sutemi.cfg line 1 must start with a // comment');
  }
  if (!wf.includes('sutemi-features\\*')) {
    errors.push('.github/workflows/build-windows.yml: must stage sutemi-features\\* into sutemi-ui\\features');
  }
  if (!wf.includes('imply_option') || !wf.includes('MOZ_APP_VENDOR')) {
    errors.push('.github/workflows/build-windows.yml: must apply MOZ_APP_VENDOR via imply_option() in browser/moz.configure');
  }
}

const buildInstPath = path.resolve('.github/workflows/build-installer.yml');
if (fs.existsSync(buildInstPath)) {
  const iwf = fs.readFileSync(buildInstPath, 'utf8');
  if (!iwf.includes('dumpbin') || !iwf.includes('WebView2Loader')) {
    errors.push('.github/workflows/build-installer.yml: must verify sutemi-setup.exe DLL imports via dumpbin /dependents for WebView2Loader.dll');
  }
  if (!iwf.includes('Cargo.lock')) {
    errors.push('.github/workflows/build-installer.yml: must export Cargo.lock in installer artifact for reproducible cargo-audit');
  }
}

// Validate Architecture V2 unified bootstrap wiring
const autoBootstrapPath = path.resolve('configs/autoconfig/sutemi-bootstrap.js');
if (fs.existsSync(autoBootstrapPath)) {
  const txt = fs.readFileSync(autoBootstrapPath, 'utf8');
  if (!txt.includes('resource:///modules/sutemi/features/SutemiBootstrap.sys.mjs')) {
    errors.push('configs/autoconfig/sutemi-bootstrap.js: must reference resource:///modules/sutemi/features/SutemiBootstrap.sys.mjs');
  }
}
const unifiedBootstrapPath = path.resolve('sutemi-features/SutemiBootstrap.sys.mjs');
if (fs.existsSync(unifiedBootstrapPath)) {
  const txt = fs.readFileSync(unifiedBootstrapPath, 'utf8');
  for (const modName of ['SutemiSearchAi.sys.mjs', 'SutemiEphemeral.sys.mjs', 'SutemiSleepingTabs.sys.mjs', 'SutemiWebPanels.sys.mjs', 'SutemiPackManager.sys.mjs']) {
    if (!txt.includes(modName)) {
      errors.push(`sutemi-features/SutemiBootstrap.sys.mjs: must wire ${modName}`);
    }
  }
}

const brandCfgPath = path.resolve('branding/sutemi/configure.sh');
if (fs.existsSync(brandCfgPath)) {
  const brandCfg = fs.readFileSync(brandCfgPath, 'utf8');
  for (const banned of ['MOZ_APP_VENDOR', 'MOZ_APP_PROFILE', 'MOZ_DISTRIBUTION_ID']) {
    if (new RegExp(`^\\s*${banned}=`, 'm').test(brandCfg)) {
      errors.push(`branding/sutemi/configure.sh: ${banned} must not be set in confvars/configure.sh (causes InvalidOptionError on Firefox 140+/162.0.2)`);
    }
  }
}

const commonMozconfigPath = path.resolve('configs/common/mozconfig');
if (fs.existsSync(commonMozconfigPath)) {
  const mozcfg = fs.readFileSync(commonMozconfigPath, 'utf8');
  for (const banned of ['MOZ_SERVICES_HEALTHREPORT', 'MOZ_DATA_REPORTING', 'MOZ_TELEMETRY_REPORTING', 'MOZ_CRASHREPORTER']) {
    if (new RegExp(`^\\s*(?:export\\s+|mk_add_options\\s+)${banned}=`, 'm').test(mozcfg)) {
      errors.push(`configs/common/mozconfig: ${banned} must not be exported/set in mozconfig (causes InvalidOptionError on Firefox 140+/162.0.2)`);
    }
  }
}

// Ensure installer Rust runtime avoids nested _backup anti-pattern and runtime unwrap/expect
for (const rsFile of ['installer/src-tauri/src/install_ops.rs', 'installer/src-tauri/src/main.rs']) {
  const full = path.resolve(rsFile);
  if (!fs.existsSync(full)) {
    errors.push(`Missing installer Rust source: ${rsFile}`);
    continue;
  }
  const rsContent = fs.readFileSync(full, 'utf8');
  if (/_backup/i.test(rsContent)) {
    errors.push(`${rsFile}: nested _backup folder anti-pattern is forbidden (use atomic .staging swap)`);
  }
  const runtimePart = rsContent
    .split('#[cfg(test)]')[0]
    .split('\n')
    .filter((line) => !line.trim().startsWith('//'))
    .join('\n');
  if (/\.(unwrap|expect)\(/.test(runtimePart)) {
    errors.push(`${rsFile}: avoid .unwrap()/.expect() on critical installer runtime paths`);
  }
}

// Ensure no watermarked jpg/png reference files were copied into browser/ or branding/
for (const folder of ['browser', 'branding']) {
  if (!fs.existsSync(folder)) continue;
  const checkImages = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) checkImages(full);
      else if (/\.(jpe?g|png|webp)$/i.test(entry.name)) {
        errors.push(`${path.relative(process.cwd(), full)}: unexpected raster image committed (use original SVG placeholders + local user upload)`);
      }
    }
  };
  checkImages(folder);
}

// 6. Required Stage 1 + Stage 2 files exist
const requiredFiles = [
  'configs/common/mozconfig',
  'configs/windows/mozconfig',
  'configs/autoconfig/sutemi-bootstrap.js',
  'configs/ublock/sutemi-custom-filters.txt',
  'configs/containers/presets.json',
  'branding/sutemi/configure.sh',
  'branding/sutemi/brand.ftl',
  'branding/sutemi/sutemi-mark.svg',
  'branding/sutemi/NOTICE.md',
  'browser/chrome/tokens.css',
  'browser/chrome/userChrome.css',
  'browser/chrome/userContent.css',
  'browser/shared/state.mjs',
  'browser/shared/state.test.mjs',
  'browser/shared/character-packs.mjs',
  'browser/shared/character-packs.test.mjs',
  'browser/shared/ephemeral.mjs',
  'browser/shared/ephemeral.test.mjs',
  'browser/shared/web-panels.mjs',
  'browser/shared/web-panels.test.mjs',
  'browser/shared/sutemi-pack.mjs',
  'browser/shared/sutemi-pack.test.mjs',
  'browser/shared/search-ai.mjs',
  'browser/shared/search-ai.test.mjs',
  'sutemi-features/SutemiBootstrap.sys.mjs',
  'sutemi-features/SutemiSearchAi.sys.mjs',
  'sutemi-features/SutemiEphemeral.sys.mjs',
  'sutemi-features/SutemiSleepingTabs.sys.mjs',
  'sutemi-features/SutemiWebPanels.sys.mjs',
  'sutemi-features/SutemiPackManager.sys.mjs',
  'browser/modules/SutemiSearchAi.sys.mjs',
  'browser/modules/SutemiSleepingTabs.sys.mjs',
  'browser/newtab/index.html',
  'browser/newtab/core.mjs',
  'browser/newtab/app.mjs',
  'browser/settings/index.html',
  'browser/settings/styles.css',
  'browser/settings/model.mjs',
  'browser/settings/art-editor.mjs',
  'browser/settings/app.mjs',
  'browser/settings/assets/banner-eye-slice-placeholder.svg',
  'browser/updates/index.html',
  'browser/updates/styles.css',
  'browser/updates/model.mjs',
  'browser/updates/model.test.mjs',
  'browser/updates/app.mjs',
  'configs/updates/update-config.json',
  'configs/updates/update.xml.template',
  'installer/src-tauri/Cargo.toml',
  'installer/src-tauri/tauri.conf.json',
  'installer/src-tauri/capabilities/default.json',
  'installer/src-tauri/build.rs',
  'installer/src-tauri/src/install_ops.rs',
  'installer/src-tauri/src/main.rs',
  'installer/ui/index.html',
  'installer/ui/styles.css',
  'installer/ui/app.mjs',
  'installer/ui/assets/mascot-placeholder.svg',
  'patches/specs/win11-recall-block.md',
  'patches/specs/google-clean-search-and-ai-mode.md',
  'patches/specs/sleeping-tabs-timer.md',
  'scripts/measure-ram.ps1',
  'browser/gallery/index.html',
  'browser/shared/security-hardening.test.mjs',
  'scripts/security-check.mjs',
  'SECURITY.md',
  'docs/SECURITY.md',
  'docs/ARCHITECTURE_V2.md',
  'docs/SIGNING_AND_RELEASES.md',
  'docs/SUTEMI_PACK_SPEC.md',
  'docs/STAGE2_SPEC.md',
  'docs/STAGE3_SPEC.md',
  'docs/UPDATES_AND_SIGNING.md',
  'docs/MEMORY_AND_GOOGLE_AUDIT.md',
  'docs/HANDOFF.md',
  '.github/workflows/ci-verify.yml',
  '.github/workflows/ci-privacy-audit.yml',
  '.github/workflows/build-windows.yml',
  '.github/workflows/build-installer.yml',
];
for (const f of requiredFiles) {
  if (!fs.existsSync(path.resolve(f))) {
    errors.push(`Missing required file: ${f}`);
  }
}

if (errors.length > 0) {
  console.error('SUTEMI verification FAILED:');
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log('SUTEMI Stage 5 repository verification passed (0 errors).');
