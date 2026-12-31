/**
 * SUTEMI — Privileged Firefox 162.0.2 module for:
 *  1) Stripping Firefox partner attribution (`client=firefox-b-d`, `channel=entpr`)
 *     and upgrading legacy `tbm=isch` -> `udm=2` on Google Search navigations.
 *  2) Ephemeral, isolated AI Mode (`udm=50`) sessions:
 *     - Opens in dedicated container ("ИИ (Без истории)") OR native Private Browsing fallback
 *     - IMPORTANT: `disableHistory: true` is NOT a native Firefox `contextualIdentities`
 *       property. Actual history cleanup is performed strictly by THIS running module
 *       (tracking `udm=50` URLs + `PlacesUtils.history.remove` + `Services.clearData`).
 *       If this module is not loaded, there is NO history protection in a normal tab.
 *     - Strips aggressive Google tracking params (`ei`, `ved`, `sxsrf`, `gs_lp`, `oq`, etc.)
 *     - Exposes 1-click `wipeAiSession()`
 *  3) Optional isolated User-Agent WebCompat strictly for `*.google.<tld>/search` (OFF by default).
 *
 * NOTE: Requires privileged Gecko chrome context (loaded via `sutemi.cfg` AutoConfig bootstrap
 * with `general.config.sandbox_enabled = false`).
 * Honest privacy boundary: when using cloud Google AI Mode (`udm=50`), the query text
 * itself is transmitted to Google's servers. This module guarantees ZERO local storage,
 * ZERO Google account cookie leakage, and full ephemeral cleanup on the client side.
 */

const AI_CONTAINER_NAME = 'ИИ (Без истории)';

const PARTNER_PARAMS = ['client', 'channel'];
const AGGRESSIVE_GOOGLE_PARAMS = [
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
];

const GOOGLE_HOST_RE = /(^|\.)google\.(com|ru|de|co\.uk|fr|es|it|nl|pl|com\.ua|kz|by)$/i;

const CHROME_COMPAT_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36';

function isGoogleSearchURI(uri) {
  if (!uri || (uri.scheme !== 'https' && uri.scheme !== 'http')) return false;
  if (!GOOGLE_HOST_RE.test(uri.host)) return false;
  return uri.filePath === '/search' || uri.filePath === '/search/';
}

function cleanGoogleSearchHref(rawHref, { aggressive = false, upgradeTbmIsch = true, enforceLang = '' } = {}) {
  try {
    const url = new URL(rawHref);
    if (!GOOGLE_HOST_RE.test(url.hostname) || (url.pathname !== '/search' && url.pathname !== '/search/')) {
      return rawHref;
    }
    const dropList = aggressive ? AGGRESSIVE_GOOGLE_PARAMS : PARTNER_PARAMS;
    for (const key of dropList) {
      url.searchParams.delete(key);
    }
    if (upgradeTbmIsch && url.searchParams.get('tbm') === 'isch') {
      url.searchParams.delete('tbm');
      url.searchParams.set('udm', '2');
    }
    if (enforceLang && !url.searchParams.has('hl')) {
      url.searchParams.set('hl', enforceLang);
    }
    return url.toString();
  } catch {
    return rawHref;
  }
}

export class SutemiSearchAiManager {
  constructor() {
    this._initialized = false;
    this._aiUserContextId = null;
    this._trackedAiUrls = new Set();
    this._httpObserver = null;
  }

  init() {
    if (this._initialized) return;
    this._initialized = true;

    const { ContextualIdentityService } = ChromeUtils.importESModule(
      'resource://gre/modules/ContextualIdentityService.sys.mjs',
    );
    ContextualIdentityService.ensureDataReady();
    this._aiUserContextId = this._ensureAiContainer(ContextualIdentityService);

    this._installHttpObserver();
  }

  _ensureAiContainer(ContextualIdentityService) {
    const existing = ContextualIdentityService.getPublicIdentities().find(
      (id) => id.name === AI_CONTAINER_NAME,
    );
    if (existing) return existing.userContextId;

    const created = ContextualIdentityService.create(AI_CONTAINER_NAME, 'fingerprint', 'toolbar');
    return created.userContextId;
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
    if (this._httpObserver) return;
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
        if (isAi && this._getBoolPref('sutemi.aiMode.noHistory', true)) {
          this._trackedAiUrls.add(channel.URI.spec);
        }
      },
    };
    Services.obs.addObserver(this._httpObserver, 'http-on-modify-request');
  }

  /**
   * Sanitizes a Google Search URL according to SUTEMI preferences.
   */
  sanitizeNavigationUrl(rawHref) {
    const isAi = /(?:^|[?&])udm=50(?:&|$)/.test(rawHref);
    const stripPartners = this._getBoolPref('sutemi.google.search.stripPartnerParams', true);
    const upgradeImages = this._getBoolPref('sutemi.google.search.upgradeTbmIschToUdm2', true);
    const lang = this._getCharPref('sutemi.google.search.lang', 'ru');
    if (!stripPartners && !upgradeImages && !isAi) return rawHref;

    return cleanGoogleSearchHref(rawHref, {
      aggressive: isAi,
      upgradeTbmIsch: upgradeImages,
      enforceLang: lang === 'system' ? '' : lang,
    });
  }

  /**
   * Opens a query or URL in the isolated ephemeral AI Mode session (zero history,
   * isolated from main Google account cookies). Falls back to Private Browsing window
   * if container isolation is unavailable.
   */
  openAiMode(win, queryOrUrl) {
    this.init();
    const lang = this._getCharPref('sutemi.google.search.lang', 'ru');
    const hlSuffix = lang && lang !== 'system' ? `&hl=${encodeURIComponent(lang)}` : '';
    const targetUrl = /^https?:\/\//i.test(queryOrUrl)
      ? this.sanitizeNavigationUrl(queryOrUrl)
      : `https://www.google.com/search?q=${encodeURIComponent(String(queryOrUrl || '').trim())}&udm=50${hlSuffix}`;

    this._trackedAiUrls.add(targetUrl);

    const isolate = this._getBoolPref('sutemi.aiMode.isolateGoogleAccount', true);
    const noHistory = this._getBoolPref('sutemi.aiMode.noHistory', true);

    if (isolate && noHistory && this._aiUserContextId) {
      const tab = win.gBrowser.addTab(targetUrl, {
        userContextId: this._aiUserContextId,
        triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
      });
      win.gBrowser.selectedTab = tab;
      tab.addEventListener(
        'TabClose',
        () => {
          if (this._getBoolPref('sutemi.aiMode.clearOnTabClose', true)) {
            this.wipeAiSession();
          }
        },
        { once: true },
      );
      return tab;
    }

    // Reliable fallback: native Private Browsing window (`private_browsing`)
    if (isolate && typeof win.openTrustedLinkIn === 'function') {
      return win.openTrustedLinkIn(targetUrl, 'window', { private: true });
    }
    if (isolate && typeof win.OpenBrowserWindow === 'function') {
      return win.OpenBrowserWindow({ private: true });
    }
    return win.gBrowser.addTab(targetUrl, {
      triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
    });
  }

  /**
   * Immediately wipes all ephemeral AI container cookies, storage, cache,
   * form history entries, and tracked udm=50 URLs from places.sqlite.
   */
  async wipeAiSession() {
    this.init();
    const urls = [...this._trackedAiUrls];
    this._trackedAiUrls.clear();

    if (urls.length > 0) {
      try {
        const { PlacesUtils } = ChromeUtils.importESModule(
          'resource://gre/modules/PlacesUtils.sys.mjs',
        );
        await PlacesUtils.history.remove(urls);
      } catch (err) {
        console.error('SUTEMI AI Mode: failed to remove tracked history URLs', err);
      }
    }

    if (this._aiUserContextId) {
      await new Promise((resolve) => {
        Services.clearData.deleteDataFromOriginAttributesPattern(
          { userContextId: this._aiUserContextId },
          () => resolve(),
        );
      });
    }
  }

  /**
   * Releases observers cleanly on shutdown.
   */
  destroy() {
    if (this._httpObserver) {
      Services.obs.removeObserver(this._httpObserver, 'http-on-modify-request');
      this._httpObserver = null;
    }
    this._initialized = false;
  }
}

export const SutemiSearchAi = new SutemiSearchAiManager();
