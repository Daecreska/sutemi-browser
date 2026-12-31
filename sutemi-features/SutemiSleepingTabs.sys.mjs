/**
 * SUTEMI — Canonical privileged module: Sleeping Tabs, Inactive Workspaces & Game Mode.
 * Layer 1 (`sutemi-features/` — zero upstream Gecko edits).
 *
 * Strict safety invariants — NEVER discards:
 *  - Active (selected) tab
 *  - Tabs playing audio or video
 *  - Tabs with Picture-in-Picture active
 *  - Tabs using WebRTC (camera / microphone / screen share / calls)
 *  - Tabs with dirty unsaved form inputs
 *  - Pinned tabs (unless `sutemi.sleepingTabs.allowPinnedUnload = true`)
 *  - Domains matching `sutemi.sleepingTabs.whitelist`
 */

const CHECK_INTERVAL_MS = 30000;

export class SutemiSleepingTabsManager {
  constructor() {
    this._windowTimers = new WeakMap();
    this._lastActiveMap = new WeakMap();
    this._dirtyTabs = new WeakSet();
    this._gameMode = false;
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
      const raw = Services.prefs.getStringPref(
        'sutemi.sleepingTabs.whitelist',
        '["discord.com","web.telegram.org"]',
      );
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map((d) => String(d).toLowerCase()) : [];
    } catch {
      return [];
    }
  }

  isGameModeActive() {
    return this._gameMode || this._getBoolPref('sutemi.gameMode.enabled', false);
  }

  setGameMode(win, enabled) {
    this._gameMode = Boolean(enabled);
    try {
      Services.prefs.setBoolPref('sutemi.gameMode.enabled', this._gameMode);
    } catch {}
    if (this._gameMode && win) {
      return this.unloadAllBackgroundTabs(win);
    }
    return 0;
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
    if (tab.hasAttribute('sharing') || tab.getAttribute('sharing')) return true;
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
        try {
          Cu.reportError(`SUTEMI SleepingTabs: discardBrowser failed — ${err}`);
        } catch {}
      }
    }
    return unloaded;
  }

  unloadInactiveGroups(win) {
    if (!win?.gBrowser) return 0;
    const activeTab = win.gBrowser.selectedTab;
    const activeGroup = activeTab?.group ?? null;
    const activeContextId = activeTab?.userContextId ?? 0;
    const whitelist = this._getWhitelist();
    let unloaded = 0;

    for (const tab of win.gBrowser.tabs) {
      if (this.isProtectedTab(tab, whitelist)) continue;
      const inInactiveGroup = Boolean(tab.group && tab.group !== activeGroup);
      const inInactiveWorkspace =
        activeContextId !== 0 &&
        typeof tab.userContextId === 'number' &&
        tab.userContextId !== activeContextId;

      if (!inInactiveGroup && !inInactiveWorkspace) continue;
      try {
        win.gBrowser.discardBrowser(tab);
        unloaded += 1;
      } catch (err) {
        try {
          Cu.reportError(`SUTEMI SleepingTabs: group discard failed — ${err}`);
        } catch {}
      }
    }
    return unloaded;
  }

  sweepWindow(win) {
    if (!win?.gBrowser) return 0;
    if (this.isGameModeActive()) {
      return this.unloadAllBackgroundTabs(win);
    }

    const idleMinutes = this._getIntPref('sutemi.sleepingTabs.idleMinutes', 5);
    if (idleMinutes <= 0) return 0;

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
      } catch {}
    }
    return unloaded;
  }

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
