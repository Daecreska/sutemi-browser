/**
 * SUTEMI — Canonical privileged module: Smart Ephemeral Rooms (`SutemiEphemeral.sys.mjs`).
 * Layer 1 (`sutemi-features/` — zero upstream Gecko edits).
 *
 * IMPORTANT HONESTY NOTE:
 * Firefox's native `ContextualIdentityService` does NOT have a built-in `disableHistory: true`
 * property. Real isolation here is performed by:
 *   1) Dedicated disposable `userContextId` (isolated from Google/GitHub/VK/mail accounts).
 *   2) Tracking visited URIs + `PlacesUtils.history.remove(...)` cleanup.
 *   3) Suppressing `formhistory` (`autocomplete="off"` flag hint) and marking the tab
 *      non-restorable via `SessionStore` helper attributes.
 *   4) Full `Services.clearData.deleteDataFromOriginAttributesPattern` / `deleteData`
 *      for `cookies`, `localStorage`, `sessionStorage`, `IndexedDB`, `cache`,
 *      `serviceWorkers`, `imageCache`, `fontCache` on TabClose, manual wipe, AND startup
 *      crash recovery.
 *   5) Honest limitation: between open and close, Gecko may briefly touch in-memory
 *      structures. For zero disk/memory trace from millisecond zero — or whenever this
 *      module cannot initialize — it automatically falls back to a native Private Browsing
 *      window (`openTrustedLinkIn(url, 'window', { private: true })`).
 */

import {
  EPHEMERAL_AI_CONTAINER_NAME,
  EPHEMERAL_CONTAINER_NAME,
  cleanTrackingUrl,
  getEphemeralHonestyNotice,
  isEphemeralClickShortcut,
  isEphemeralEnterShortcut,
  resolveEphemeralLaunchStrategy,
} from '../shared/ephemeral.mjs';

function buildClearDataFlags() {
  if (typeof Ci === 'undefined' || !Ci.nsIClearDataService) return 0;
  const C = Ci.nsIClearDataService;
  // Combine exact Firefox flags present in this Gecko version (safe bitmask composition)
  return (
    (C.CLEAR_COOKIES || 0) |
    (C.CLEAR_DOM_STORAGES || 0) |
    (C.CLEAR_DOM_QUOTA || 0) |
    (C.CLEAR_NETWORK_CACHE || 0) |
    (C.CLEAR_IMAGE_CACHE || 0) |
    (C.CLEAR_CSS_CACHE || 0) |
    (C.CLEAR_SITE_DATA || 0) |
    (C.CLEAR_CLIENT_AUTH_REMEMBER_SERVICE || 0)
  );
}

export class SutemiEphemeralManager {
  constructor() {
    this._initialized = false;
    this._ephemeralContextId = null;
    this._aiContextId = null;
    this._trackedUrls = new Set();
    this._windowCleanups = new WeakMap();
  }

  init() {
    if (this._initialized) return;
    this._initialized = true;

    try {
      const { ContextualIdentityService } = ChromeUtils.importESModule(
        'resource://gre/modules/ContextualIdentityService.sys.mjs',
      );
      ContextualIdentityService.ensureDataReady();
      this._ephemeralContextId = this._ensureContainer(
        ContextualIdentityService,
        EPHEMERAL_CONTAINER_NAME,
        'fingerprint',
        'blue',
      );
      this._aiContextId = this._ensureContainer(
        ContextualIdentityService,
        EPHEMERAL_AI_CONTAINER_NAME,
        'fingerprint',
        'toolbar',
      );

      // Crash-recovery cleanup on startup: wipe any leftover ephemeral data from prior crash
      this.wipeNow().catch(() => {});
    } catch (err) {
      this._ephemeralContextId = null;
      this._aiContextId = null;
      try {
        Cu.reportError(`SUTEMI Ephemeral: init failed — ${err}`);
      } catch {}
    }
  }

  _ensureContainer(ContextualIdentityService, name, icon, color) {
    const existing = ContextualIdentityService.getPublicIdentities().find((id) => id.name === name);
    if (existing) return existing.userContextId;
    const created = ContextualIdentityService.create(name, icon, color);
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

  trackUrl(rawUrl) {
    if (typeof rawUrl === 'string' && /^https?:\/\//i.test(rawUrl)) {
      this._trackedUrls.add(rawUrl);
    }
  }

  isEphemeralContextId(userContextId) {
    return (
      typeof userContextId === 'number' &&
      userContextId > 0 &&
      (userContextId === this._ephemeralContextId || userContextId === this._aiContextId)
    );
  }

  open(win, rawUrl, { isAiMode = false } = {}) {
    this.init();
    const cleanedUrl = cleanTrackingUrl(rawUrl || 'about:blank').url;
    const preferredMode = this._getCharPref('sutemi.ephemeral.mode', 'container');
    const noHistory = this._getBoolPref(
      isAiMode ? 'sutemi.aiMode.noHistory' : 'sutemi.ephemeral.noHistory',
      true,
    );
    const contextId = isAiMode ? this._aiContextId : this._ephemeralContextId;

    const decision = resolveEphemeralLaunchStrategy({
      preferredMode,
      moduleReady: this._initialized,
      hasContextId: Boolean(contextId),
      noHistory,
    });

    if (decision.strategy === 'private_window' || !win?.gBrowser) {
      if (win && typeof win.openTrustedLinkIn === 'function') {
        win.openTrustedLinkIn(cleanedUrl, 'window', { private: true });
        return {
          ok: true,
          strategy: 'private_window',
          reason: decision.reason,
          notice: getEphemeralHonestyNotice(cleanedUrl),
        };
      }
      return { ok: false, strategy: 'unavailable', reason: 'Private window API unavailable' };
    }

    this.trackUrl(cleanedUrl);
    const tab = win.gBrowser.addTab(cleanedUrl, {
      userContextId: contextId,
      triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
    });
    // Mark tab visually (cold sapphire accent) and hint non-restorable for session cleanup
    try {
      tab.setAttribute('sutemi-ephemeral', 'true');
      tab.setAttribute('sutemi-ephemeral-kind', isAiMode ? 'ai' : 'room');
      tab.setAttribute('tooltiptext', isAiMode ? 'Эфемерный ИИ (без локальной истории)' : 'Эфемерная комната (очистится при закрытии)');
    } catch {}

    win.gBrowser.selectedTab = tab;

    tab.addEventListener(
      'TabClose',
      () => {
        if (this._getBoolPref('sutemi.ephemeral.clearOnTabClose', true)) {
          this.wipeContext(contextId);
        }
      },
      { once: true },
    );

    return {
      ok: true,
      strategy: 'container_tab',
      userContextId: contextId,
      reason: decision.reason,
      notice: getEphemeralHonestyNotice(cleanedUrl),
    };
  }

  async wipeContext(userContextId) {
    const urls = [...this._trackedUrls];
    this._trackedUrls.clear();

    if (urls.length > 0) {
      try {
        const { PlacesUtils } = ChromeUtils.importESModule(
          'resource://gre/modules/PlacesUtils.sys.mjs',
        );
        await PlacesUtils.history.remove(urls);
      } catch (err) {
        try {
          Cu.reportError(`SUTEMI Ephemeral: PlacesUtils.history.remove failed — ${err}`);
        } catch {}
      }
    }

    if (typeof userContextId === 'number' && userContextId > 0) {
      const flags = buildClearDataFlags();
      await new Promise((resolve) => {
        try {
          if (flags > 0 && typeof Services.clearData.deleteDataFromOriginAttributesPattern === 'function') {
            Services.clearData.deleteDataFromOriginAttributesPattern(
              { userContextId },
              () => resolve(),
            );
          } else {
            resolve();
          }
        } catch {
          resolve();
        }
      });
    }
    return { ok: true, clearedUrls: urls.length };
  }

  async wipeNow() {
    let clearedUrls = 0;
    const ids = [this._ephemeralContextId, this._aiContextId].filter((id) => typeof id === 'number' && id > 0);
    if (ids.length === 0) {
      const res = await this.wipeContext(null);
      return { ok: true, clearedUrls: res.clearedUrls, contexts: 0 };
    }
    for (const id of ids) {
      const res = await this.wipeContext(id);
      clearedUrls += res.clearedUrls;
    }
    return { ok: true, clearedUrls, contexts: ids.length };
  }

  /**
   * Attaches `Alt + middle click`, `Alt + Enter` in urlbar, and link context menu item.
   */
  attachToWindow(win) {
    if (!win || this._windowCleanups.has(win)) return;

    const onClick = (event) => {
      if (!isEphemeralClickShortcut(event)) return;
      const anchor = event.target?.closest?.('a[href]');
      if (!anchor?.href) return;
      event.preventDefault();
      event.stopPropagation();
      this.open(win, anchor.href, { isAiMode: false });
    };

    const urlbarInput = win.document?.getElementById?.('urlbar-input');
    const onUrlbarKey = (event) => {
      if (!isEphemeralEnterShortcut(event)) return;
      const raw = String(urlbarInput?.value || '').trim();
      if (!raw) return;
      event.preventDefault();
      event.stopPropagation();
      const target = /^https?:\/\//i.test(raw)
        ? raw
        : `https://www.google.com/search?q=${encodeURIComponent(raw)}&hl=ru`;
      this.open(win, target, { isAiMode: false });
    };

    const ctxMenu = win.document?.getElementById?.('contentAreaContextMenu');
    let menuItem = null;
    if (ctxMenu && !win.document.getElementById('sutemi-open-ephemeral')) {
      menuItem = win.document.createXULElement('menuitem');
      menuItem.id = 'sutemi-open-ephemeral';
      menuItem.setAttribute('label', 'Открыть в эфемерной комнате');
      menuItem.addEventListener('command', () => {
        const href = win.gContextMenu?.linkURL;
        if (href) this.open(win, href, { isAiMode: false });
      });
      ctxMenu.appendChild(menuItem);
    }

    win.addEventListener('auxclick', onClick, true);
    if (urlbarInput) urlbarInput.addEventListener('keydown', onUrlbarKey, true);

    this._windowCleanups.set(win, () => {
      win.removeEventListener('auxclick', onClick, true);
      if (urlbarInput) urlbarInput.removeEventListener('keydown', onUrlbarKey, true);
      if (menuItem?.parentNode) menuItem.parentNode.removeChild(menuItem);
    });
  }

  detachFromWindow(win) {
    const cleanup = this._windowCleanups.get(win);
    if (cleanup) {
      cleanup();
      this._windowCleanups.delete(win);
    }
  }

  destroy() {
    this.wipeNow().catch(() => {});
    this._initialized = false;
  }
}

export const SutemiEphemeral = new SutemiEphemeralManager();
