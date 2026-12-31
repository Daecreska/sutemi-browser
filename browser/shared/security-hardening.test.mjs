import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MEMORY_PROFILES,
  SHIELD_MODE_PREFS,
  TRACELESS_MODE_PREFS,
  getMemoryProfile,
  safeLocalAiFetchOptions,
  validateLocalAiEndpoint,
} from './search-ai.mjs';
import {
  hasValidRasterMagicBytes,
  validatePackEntryPath,
  validateSutemiPackManifest,
} from './sutemi-pack.mjs';
import {
  checkHtmlCspSecurity,
  checkMozconfigSecurity,
  checkPrefsSecurity,
  checkRustSecurity,
  checkScriptSinksSecurity,
  checkTauriCspSecurity,
  checkWorkflowSecurity,
  runSecurityAudit,
} from '../../scripts/security-check.mjs';

test('validateLocalAiEndpoint blocks credentialed, spoofed loopback, and unsafe schemes', () => {
  assert.equal(validateLocalAiEndpoint('http://127.0.0.1:11434').ok, true);
  assert.equal(validateLocalAiEndpoint('http://[::1]:11434/api/generate').ok, true);
  assert.equal(validateLocalAiEndpoint('http://localhost:1234/v1').ok, true);

  assert.equal(validateLocalAiEndpoint('http://127.0.0.1.evil.com:11434').ok, false);
  assert.equal(validateLocalAiEndpoint('http://user:pass@127.0.0.1@evil.com/v1').ok, false);
  assert.equal(validateLocalAiEndpoint('http://admin:secret@127.0.0.1:11434').ok, false);
  assert.equal(validateLocalAiEndpoint('http://remote.example:11434').ok, false);
  assert.equal(validateLocalAiEndpoint('javascript:alert(1)').ok, false);
  assert.equal(validateLocalAiEndpoint('data:text/html,<script>alert(1)</script>').ok, false);

  const opts = safeLocalAiFetchOptions({ method: 'POST' });
  assert.equal(opts.redirect, 'error');
  assert.equal(opts.credentials, 'omit');
  assert.equal(opts.referrerPolicy, 'no-referrer');
  assert.equal(opts.method, 'POST');
});

test('sutemi-pack rejects Windows reserved names, symlinks, XSS manifests, and fake image magic bytes', () => {
  assert.equal(validatePackEntryPath('CON.webp', 100).ok, false);
  assert.equal(validatePackEntryPath('NUL.png', 100).ok, false);
  assert.equal(validatePackEntryPath('COM1.avif', 100).ok, false);
  assert.equal(validatePackEntryPath('open.webp.', 100).ok, false);
  assert.equal(validatePackEntryPath('open.webp', 100, { isSymlink: true }).ok, false);
  assert.equal(validatePackEntryPath('open.webp', 100, { isSymlink: false }).ok, true);

  const xssManifest = {
    format: 'sutemi-pack',
    schemaVersion: 1,
    id: 'test-pack',
    name: '<script>alert(1)</script>',
    files: { open: 'open.webp' },
  };
  assert.equal(validateSutemiPackManifest(xssManifest).ok, false);

  const jsAuthorManifest = {
    format: 'sutemi-pack',
    schemaVersion: 1,
    id: 'test-pack',
    name: 'Valid Name',
    author: 'javascript:alert(1)',
    files: { open: 'open.webp' },
  };
  assert.equal(validateSutemiPackManifest(jsAuthorManifest).ok, false);

  // Valid raster magic bytes
  assert.deepEqual(
    hasValidRasterMagicBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])),
    { ok: true, format: 'png' },
  );
  assert.deepEqual(
    hasValidRasterMagicBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])),
    { ok: true, format: 'jpeg' },
  );
  assert.deepEqual(
    hasValidRasterMagicBytes(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50])),
    { ok: true, format: 'webp' },
  );
  assert.deepEqual(
    hasValidRasterMagicBytes(new Uint8Array([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66])),
    { ok: true, format: 'avif' },
  );

  // Fake SVG / HTML bytes disguised as PNG/WebP
  const svgBytes = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
  const htmlBytes = new TextEncoder().encode('<!DOCTYPE html><script>x</script>');
  assert.equal(hasValidRasterMagicBytes(svgBytes).ok, false);
  assert.equal(hasValidRasterMagicBytes(htmlBytes).ok, false);
});

test('SHIELD_MODE_PREFS, TRACELESS_MODE_PREFS, hardened profile, and ultra-light isolation warning', () => {
  assert.equal(SHIELD_MODE_PREFS['javascript.options.ion'], false);
  assert.equal(SHIELD_MODE_PREFS['javascript.options.baselinejit'], false);
  assert.equal(SHIELD_MODE_PREFS['javascript.options.wasm'], false);
  assert.equal(SHIELD_MODE_PREFS['webgl.disabled'], true);
  assert.equal(SHIELD_MODE_PREFS['mathml.disabled'], true);

  assert.equal(TRACELESS_MODE_PREFS['browser.cache.disk.enable'], false);
  assert.equal(TRACELESS_MODE_PREFS['browser.sessionstore.privacy_level'], 2);
  assert.equal(TRACELESS_MODE_PREFS['browser.taskbar.lists.enabled'], false);

  assert.equal(MEMORY_PROFILES.length, 4);
  const hardened = getMemoryProfile('hardened');
  assert.equal(hardened.id, 'hardened');
  assert.equal(hardened.prefs['fission.autostart'], true);
  assert.equal(hardened.prefs['dom.ipc.processCount.webIsolated'], 4);
  assert.equal(hardened.prefs['browser.cache.disk.enable'], false);

  const ultra = getMemoryProfile('ultra-light');
  assert.equal(ultra.prefs['dom.ipc.processCount.webIsolated'], 1);
  assert.match(ultra.warning || '', /изоляц|webIsolated/i);
});

test('security-check rule helpers catch known insecure regressions and pass live repo', () => {
  assert.ok(checkMozconfigSecurity('ac_add_options --without-wasm-sandboxed-libraries').length > 0);
  assert.equal(checkMozconfigSecurity('# --without-wasm-sandboxed-libraries').length, 0);

  assert.ok(checkPrefsSecurity('pref("general.config.sandbox_enabled", false);').length > 0);
  assert.ok(checkPrefsSecurity('pref("xpinstall.signatures.required", false);').length > 0);
  assert.ok(checkPrefsSecurity('pref("security.tls.version.min", 2);').length > 0);
  assert.ok(checkPrefsSecurity('pref("security.pki.crlite_mode", 0);').length > 0);

  assert.ok(checkHtmlCspSecurity('<html><head></head></html>').length > 0);
  assert.ok(
    checkHtmlCspSecurity('<meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\' \'unsafe-inline\'; object-src \'none\'">').length > 0,
  );
  assert.ok(
    checkHtmlCspSecurity('<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'self\'; connect-src https:; object-src \'none\'">').length > 0,
  );
  assert.ok(
    checkHtmlCspSecurity('<meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\'; object-src \'none\'"><input type="file" accept="image/png,image/svg+xml">').length > 0,
  );

  assert.ok(checkTauriCspSecurity({ app: { security: { csp: "default-src 'self'; style-src 'self' 'unsafe-inline'" } } }).length > 0);
  assert.equal(checkTauriCspSecurity({ app: { security: { csp: "default-src 'none'; script-src 'self'; style-src 'self'; object-src 'none'" } } }).length, 0);

  assert.ok(checkScriptSinksSecurity('el.innerHTML = userInput;').length > 0);
  assert.ok(checkScriptSinksSecurity('input.accept = "image/png,image/svg+xml";').length > 0);
  assert.equal(checkScriptSinksSecurity('el.textContent = userInput;').length, 0);

  assert.ok(checkWorkflowSecurity('      - uses: actions/checkout@v4\n').length > 0);
  assert.equal(
    checkWorkflowSecurity('      - uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683 # v4.2.2\n').length,
    0,
  );

  assert.ok(checkRustSecurity('fn f() { let _ = x.unwrap(); }').length > 0);
  assert.equal(checkRustSecurity('fn f() {}\n#[cfg(test)]\nmod t { fn a() { x.unwrap(); } }').length, 0);

  assert.deepEqual(runSecurityAudit(process.cwd()), []);
});
