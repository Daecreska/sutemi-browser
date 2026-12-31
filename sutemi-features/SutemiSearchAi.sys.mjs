/**
 * SUTEMI — Canonical privileged module: Clean Google Search, AI Mode & Clean Clipboard.
 * Layer 1 (`sutemi-features/` — zero upstream Gecko edits).
 * Loaded via `sutemi-features/SutemiBootstrap.sys.mjs`.
 */

import {
  cleanClipboardText,
  cleanTrackingUrl,
} from '../shared/ephemeral.mjs';

const GOOGLE_HOST_RE = /(^|\.)google\.(com|ru|de|co\.uk|fr|es|it|nl|pl|com\.ua|kz|by)$/i;
const CHROME_COMPAT_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36';

function isGoogleSearchURI(uri) {
  if (!uri || (uri.scheme !== 'https' && uri.scheme !== 'http')) return false;
  if (!GOOGLE_HOST_RE.test(uri.host)) return false;
  return uri.filePath === '/search' || uri.filePath === '/search/';
}

export class SutemiSearchAiManager {
  constructor() {
    this._initialized = false;
    this._httpObserver = null;
    this._ephemeral = null;
  }

  init({ ephemeralManager = null } = {}) {
    if (ephemeralManager) this._ephemeral = ephemeralManager;
    if (this._initialized) return;
    this._initialized = true;
    this._installHttpObserver();
  }

  _getBoolPref(name, fallback) {
    try {
      return Services.prefs.getBoolPref(name, fallback);
    } catch {
      return fallback;
    }
  }

  _getCharPref(name, fallback) {
    try {
      return Services.prefs.getStringPref(name, fallback);
    } catch {
      return fallback;
    }
  }

  _installHttpObserver() {
    if (this._httpObserver || typeof Services === 'undefined') return;
    this._httpObserver = {
      observe: (subject, topic) => {
        if (topic !== 'http-on-modify-request') return;
        const channel = subject.QueryInterface(Ci.nsIHttpChannel);
        if (!isGoogleSearchURI(channel.URI)) return;

        // Opt-in ONLY isolated User-Agent WebCompat for *.google.*/search*
        if (this._getBoolPref('sutemi.google.search.webcompatUa', false)) {
          channel.setRequestHeader('User-Agent', CHROME_COMPAT_UA, false);
        }

        const isAi = /(?:^|[?&])udm=50(?:&|$)/.test(channel.URI.query || '');
        if (isAi && this._ephemeral && this._getBoolPref('sutemi.aiMode.noHistory', true)) {
          this._ephemeral.trackUrl(channel.URI.spec);
        }
      },
    };
    Services.obs.addObserver(this._httpObserver, 'http-on-modify-request');
  }

  sanitizeNavigationUrl(rawHref) {
    const stripPartners = this._getBoolPref('sutemi.google.search.stripPartnerParams', true);
    const upgradeImages = this._getBoolPref('sutemi.google.search.upgradeTbmIschToUdm2', true);
    if (!stripPartners && !upgradeImages) return rawHref;

    const cleaned = cleanTrackingUrl(rawHref, { upgradeGoogleImages: upgradeImages }).url;
    const lang = this._getCharPref('sutemi.google.search.lang', 'ru');
    try {
      const parsed = new URL(cleaned);
      if (
        lang &&
        lang !== 'system' &&
        GOOGLE_HOST_RE.test(parsed.hostname) &&
        (parsed.pathname === '/search' || parsed.pathname === '/search/') &&
        !parsed.searchParams.has('hl')
      ) {
        parsed.searchParams.set('hl', lang);
        return parsed.toString();
      }
    } catch {}
    return cleaned;
  }

  /**
   * Cleans tracking query params from a copied URL when Clean Clipboard is enabled.
   */
  sanitizeClipboardText(text) {
    if (!this._getBoolPref('sutemi.privacy.cleanClipboard', true)) {
      return { text, changed: false, removed: [] };
    }
    return cleanClipboardText(text);
  }

  openAiMode(win, queryOrUrl) {
    this.init();
    const lang = this._getCharPref('sutemi.google.search.lang', 'ru');
    const hlSuffix = lang && lang !== 'system' ? `&hl=${encodeURIComponent(lang)}` : '';
    const targetUrl = /^https?:\/\//i.test(queryOrUrl)
      ? this.sanitizeNavigationUrl(queryOrUrl)
      : `https://www.google.com/search?q=${encodeURIComponent(String(queryOrUrl || '').trim())}&udm=50${hlSuffix}`;

    if (this._ephemeral && typeof this._ephemeral.open === 'function') {
      return this._ephemeral.open(win, targetUrl, { isAiMode: true });
    }

    // Reliable fallback: native Private Browsing window
    if (win && typeof win.openTrustedLinkIn === 'function') {
      win.openTrustedLinkIn(targetUrl, 'window', { private: true });
      return { ok: true, mode: 'private_window' };
    }
    return { ok: false, mode: 'unavailable' };
  }

  wipeAiSession() {
    if (this._ephemeral && typeof this._ephemeral.wipeNow === 'function') {
      return this._ephemeral.wipeNow();
    }
    return Promise.resolve({ ok: false, reason: 'SutemiEphemeral not loaded' });
  }

  destroy() {
    if (this._httpObserver && typeof Services !== 'undefined') {
      try {
        Services.obs.removeObserver(this._httpObserver, 'http-on-modify-request');
      } catch {}
      this._httpObserver = null;
    }
    this._initialized = false;
  }
}

export const SutemiSearchAi = new SutemiSearchAiManager();
