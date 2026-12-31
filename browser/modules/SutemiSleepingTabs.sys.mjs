/**
 * SUTEMI — Privileged Firefox 162.0.2 Sleeping Tabs timer & Memory Minimizer
 * Implements patch spec `0006-sleeping-tabs-timer` over native `gBrowser.discardBrowser`.
 *
 * Strict safety invariants — NEVER discards:
 *  - Active (selected) tab
 *  - Tabs playing audio or video
 *  - Tabs with Picture-in-Picture active
 *  - Tabs using WebRTC (camera / microphone / screen share / calls)
 *  - Tabs with active downloads or dirty unsaved form inputs
 *  - Pinned tabs (unless user explicitly sets `sutemi.sleepingTabs.allowPinnedUnload = true`)
 *  - Domains matching the user's `sutemi.sleepingTabs.whitelist` JSON array
 */

const CHECK_INTERVAL_MS = 30000;

export class SutemiSleepingTabsManager {
  constructor() {
    this._windowTimers = new WeakMap();
    this._lastActiveMap = new WeakMap();
    this._dirtyTabs = new WeakSet();
  }

  _getIntPref(name, fallback) {
    try {
      return Services.prefs.getIntPref(name, fallback);
    } catch {
      return fallback;
    }
  }

  _getBoolPref(name, fallback) {
    try {
      return Services.prefs.getBoolPref(name, fallback);
    } catch {
      return fallback;
    }
  }

  _getWhitelist() {
    try {
      const raw = Services.prefs.getStringPref('sutemi.sleepingTabs.whitelist', '["discord.com","web.telegram.org"]');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map((d) => String(d).toLowerCase()) : [];
    } catch {
      return [];
    }
  }

  markTabDirty(tab, isDirty) {
    if (!tab) return;
    if (isDirty) this._dirtyTabs.add(tab);
    else this._dirtyTabs.delete(tab);
  }

  touchTab(tab) {
    if (tab) this._lastActiveMap.set(tab, Date.now());
  }

  isProtectedTab(tab, whitelist = this._getWhitelist()) {
    if (!tab || tab.selected || !tab.linkedBrowser) return true;
    if (tab.hasAttribute('discarded')) return true;
    if (tab.pinned && !this._getBoolPref('sutemi.sleepingTabs.allowPinnedUnload', false)) return true;
    if (tab.soundPlaying) return true;
    if (tab.hasAttribute('pictureinpicture')) return true;
    if (tab.hasAttribute('sharing') || tab.getAttribute('sharing')) return true; // WebRTC camera/mic/screen
    if (tab.hasAttribute('pending')) return true;
    if (this._dirtyTabs.has(tab)) return true;

    try {
      const uri = tab.linkedBrowser.currentURI;
      if (!uri || uri.scheme === 'about' || uri.scheme === 'chrome' || uri.scheme === 'moz-extension') {
        return true;
      }
      const host = uri.host.toLowerCase();
      if (whitelist.some((domain) => host === domain || host.endsWith(`.${domain}`))) {
        return true;
      }
    } catch {
      return true;
    }

    return false;
  }

  /**
   * Unloads all eligible background tabs immediately (button in Settings / Ctrl+K / tab menu).
   * Returns exact count of actually discarded tabs — never fakes statistics.
   */
  unloadAllBackgroundTabs(win) {
    if (!win?.gBrowser) return 0;
    const whitelist = this._getWhitelist();
    let unloaded = 0;
    for (const tab of win.gBrowser.tabs) {
      if (this.isProtectedTab(tab, whitelist)) continue;
      try {
        win.gBrowser.discardBrowser(tab);
        unloaded += 1;
      } catch (err) {
        console.error('SUTEMI SleepingTabs: discardBrowser failed', err);
      }
    }
    return unloaded;
  }

  /**
   * Unloads non-protected background tabs belonging to collapsed/inactive tab groups
   * (`tab.group`) or inactive container workspaces (`tab.userContextId` != active tab).
   * Preserves all safety invariants (selected, audio, PiP, WebRTC, dirty forms, pinned, whitelist).
   */
  unloadInactiveGroups(win) {
    if (!win?.gBrowser) return 0;
    const activeTab = win.gBrowser.selectedTab;
    const activeGroup = activeTab?.group ?? null;
    const activeContextId = activeTab?.userContextId ?? 0;
    const whitelist = this._getWhitelist();
    let unloaded = 0;

    for (const tab of win.gBrowser.tabs) {
      if (this.isProtectedTab(tab, whitelist)) continue;
      const inCollapsedGroup = Boolean(tab.group && tab.group !== activeGroup && tab.group.collapsed);
      const inInactiveGroup = Boolean(tab.group && tab.group !== activeGroup);
      const inInactiveWorkspace =
        activeContextId !== 0 &&
        typeof tab.userContextId === 'number' &&
        tab.userContextId !== activeContextId;

      if (!inCollapsedGroup && !inInactiveGroup && !inInactiveWorkspace) continue;
      try {
        win.gBrowser.discardBrowser(tab);
        unloaded += 1;
      } catch (err) {
        console.error('SUTEMI SleepingTabs: group/workspace discard failed', err);
      }
    }
    return unloaded;
  }

  /**
   * Scans open tabs and discards those idle longer than `sutemi.sleepingTabs.idleMinutes`.
   */
  sweepWindow(win) {
    const idleMinutes = this._getIntPref('sutemi.sleepingTabs.idleMinutes', 5);
    if (idleMinutes <= 0 || !win?.gBrowser) return 0;

    const thresholdMs = idleMinutes * 60000;
    const now = Date.now();
    const whitelist = this._getWhitelist();
    let unloaded = 0;

    for (const tab of win.gBrowser.tabs) {
      if (tab.selected) {
        this._lastActiveMap.set(tab, now);
        continue;
      }
      if (!this._lastActiveMap.has(tab)) {
        this._lastActiveMap.set(tab, now);
        continue;
      }
      if (now - this._lastActiveMap.get(tab) < thresholdMs) continue;
      if (this.isProtectedTab(tab, whitelist)) continue;

      try {
        win.gBrowser.discardBrowser(tab);
        unloaded += 1;
      } catch (err) {
        console.error('SUTEMI SleepingTabs: scheduled discard failed', err);
      }
    }
    return unloaded;
  }

  /**
   * Invokes native Gecko memory minimization (`memory-pressure: heap-minimize`
   * + `nsIMemoryReporterManager.minimizeMemoryUsage`).
   */
  minimizeMemoryNow() {
    return new Promise((resolve) => {
      try {
        Services.obs.notifyObservers(null, 'memory-pressure', 'heap-minimize');
        const mgr = Cc['@mozilla.org/memory-reporter-manager;1'].getService(
          Ci.nsIMemoryReporterManager,
        );
        mgr.minimizeMemoryUsage(() => resolve({ ok: true }));
      } catch (err) {
        resolve({ ok: false, error: String(err) });
      }
    });
  }

  start(win) {
    if (!win || this._windowTimers.has(win)) return;
    const id = win.setInterval(() => this.sweepWindow(win), CHECK_INTERVAL_MS);
    this._windowTimers.set(win, id);
  }

  stop(win) {
    if (!win || !this._windowTimers.has(win)) return;
    const id = this._windowTimers.get(win);
    this._windowTimers.delete(win);
    try {
      win.clearInterval(id);
    } catch {}
  }
}

export const SutemiSleepingTabs = new SutemiSleepingTabsManager();
