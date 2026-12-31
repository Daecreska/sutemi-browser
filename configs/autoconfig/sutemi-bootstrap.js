/**
 * SUTEMI — Hardened AutoConfig reference & internal bootstrap descriptor (Firefox 162.0.2).
 *
 * SECURITY HARDENING (P0):
 * - `general.config.sandbox_enabled` MUST stay `true` in production (`autoconfig.js`).
 *   Leaving an unsandboxed privileged JS file in writable `%LOCALAPPDATA%\Programs\Sutemi`
 *   allows local code-persistence / tampering.
 * - `sutemi.cfg` therefore contains ONLY `//` on line 1 and `defaultPref(...)` lines.
 * - Privileged modules (`sutemi-features/*` + `browser/shared/{ephemeral,sutemi-pack,web-panels}.mjs`)
 *   are staged into `browser/modules/sutemi/` via `moz.build` (packed into `browser/omni.ja`)
 *   and initialized from `browser/components/BrowserGlue.sys.mjs` `_onFirstWindowLoaded`.
 *   No dangling `sutemi-ui\chrome.manifest` or disabled AutoConfig sandbox is used.
 *
 * This module provides a pure descriptor + fallback helper for tests and staging verification.
 */

export const SUTEMI_BOOTSTRAP_ENTRY = 'resource:///modules/sutemi/features/SutemiBootstrap.sys.mjs';

export const SUTEMI_FEATURE_MODULES = [
  'SutemiSearchAi.sys.mjs',
  'SutemiEphemeral.sys.mjs',
  'SutemiSleepingTabs.sys.mjs',
  'SutemiWebPanels.sys.mjs',
  'SutemiPackManager.sys.mjs',
];

export function openPrivateBrowsingFallback(win, payload) {
  const raw = typeof payload === 'string' ? payload : (payload?.url || payload?.query || '');
  const targetUrl = /^https?:\/\//i.test(raw)
    ? raw
    : `https://www.google.com/search?q=${encodeURIComponent(String(raw).trim())}&udm=50&hl=ru`;
  if (win && typeof win.openTrustedLinkIn === 'function') {
    win.openTrustedLinkIn(targetUrl, 'window', { private: true });
    return { ok: true, mode: 'private_window_fallback' };
  }
  if (win && typeof win.OpenBrowserWindow === 'function') {
    win.OpenBrowserWindow({ private: true });
    return { ok: true, mode: 'private_window_fallback' };
  }
  return { ok: false, mode: 'unavailable' };
}
