/**
 * SUTEMI — Canonical privileged module: Floating Web Panels & Split View.
 * Layer 1 (`sutemi-features/` — zero upstream Gecko edits).
 *
 * Replaces RAM-heavy Electron desktop apps (Telegram/Discord 500–800 MB each)
 * with lazy-created, auto-suspended Gecko panels sharing one browser engine.
 */

import {
  DEFAULT_WEB_PANEL_PRESETS,
  addCustomWebPanel,
  clampPanelWidth,
  closeSplitState,
  createSplitState,
  resolvePanelSuspendMinutes,
  shouldSuspendPanel,
  swapSplitTabs,
  toggleSplitOrientation,
  validateWebPanelUrl,
} from '../shared/web-panels.mjs';

const SUSPEND_SWEEP_MS = 30000;

export class SutemiWebPanelsManager {
  constructor() {
    this._panels = [...DEFAULT_WEB_PANEL_PRESETS];
    this._windowStates = new WeakMap();
    this._windowTimers = new WeakMap();
    this._splitStates = new WeakMap();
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

  _getIntPref(name, fallback) {
    try {
      const val = Services.prefs.getIntPref(name, fallback);
      return Number.isFinite(val) ? val : fallback;
    } catch {
      return fallback;
    }
  }

  getPanels() {
    return [...this._panels];
  }

  addPanel(spec) {
    const result = addCustomWebPanel(this._panels, spec);
    if (result.ok) {
      this._panels = result.panels;
      try {
        Services.prefs.setStringPref('sutemi.webPanels.custom', JSON.stringify(this._panels.filter((p) => !p.builtin)));
      } catch {}
    }
    return result;
  }

  _ensureWindowState(win) {
    if (!this._windowStates.has(win)) {
      this._windowStates.set(win, new Map());
    }
    return this._windowStates.get(win);
  }

  /**
   * Opens a panel lazily — no `<browser>` element or process exists until first click.
   */
  openPanel(win, panelId) {
    const panel = this._panels.find((p) => p.id === panelId);
    if (!panel) return { ok: false, error: 'Панель не найдена.' };

    const check = validateWebPanelUrl(panel.url, { localOnly: Boolean(panel.localOnly) });
    if (!check.ok) return { ok: false, error: check.error };

    const stateMap = this._ensureWindowState(win);
    const existing = stateMap.get(panelId) ?? {
      id: panelId,
      created: false,
      open: false,
      width: clampPanelWidth(panel.width),
      uaMode: panel.uaMode || 'desktop',
      lastClosedAt: 0,
      audioPlaying: false,
      webrtcActive: false,
      browserEl: null,
    };

    if (!existing.created && win?.document) {
      // Lazy creation: attach container/browser only on first user open
      existing.created = true;
      existing.url = check.url;
    }
    existing.open = true;
    stateMap.set(panelId, existing);
    return { ok: true, panel: { ...existing, title: panel.title, containerName: panel.containerName } };
  }

  closePanel(win, panelId) {
    const stateMap = this._ensureWindowState(win);
    const existing = stateMap.get(panelId);
    if (!existing) return { ok: false };
    existing.open = false;
    existing.lastClosedAt = Date.now();
    stateMap.set(panelId, existing);
    return { ok: true };
  }

  suspendPanelNow(win, panelId) {
    const stateMap = this._ensureWindowState(win);
    const existing = stateMap.get(panelId);
    if (!existing) return { ok: false };
    if (existing.browserEl?.parentNode) {
      existing.browserEl.parentNode.removeChild(existing.browserEl);
    }
    existing.browserEl = null;
    existing.created = false;
    existing.open = false;
    stateMap.set(panelId, existing);
    return { ok: true };
  }

  resizePanel(win, panelId, nextWidth) {
    const stateMap = this._ensureWindowState(win);
    const existing = stateMap.get(panelId);
    const width = clampPanelWidth(nextWidth);
    if (existing) {
      existing.width = width;
      stateMap.set(panelId, existing);
    }
    return { ok: true, width };
  }

  sweepWindow(win) {
    const stateMap = this._windowStates.get(win);
    if (!stateMap) return 0;

    const suspendMinutes = resolvePanelSuspendMinutes({
      memoryProfile: this._getCharPref('sutemi.memory.profile', 'memory-saver'),
      gameMode: this._getBoolPref('sutemi.gameMode.enabled', false),
      userMinutes: this._getIntPref('sutemi.webPanels.suspendMinutes', -1) >= 0
        ? this._getIntPref('sutemi.webPanels.suspendMinutes', 3)
        : null,
    });

    const now = Date.now();
    let suspended = 0;
    for (const [panelId, state] of stateMap.entries()) {
      if (shouldSuspendPanel(state, now, suspendMinutes)) {
        this.suspendPanelNow(win, panelId);
        suspended += 1;
      }
    }
    return suspended;
  }

  // --- Split View API (preserves second tab when closing split) ---
  getSplitState(win) {
    return (
      this._splitStates.get(win) ?? {
        active: false,
        primaryTabId: null,
        secondaryTabId: null,
        orientation: 'horizontal',
        ratio: 0.5,
      }
    );
  }

  openSplit(win, primaryTabId, secondaryTabId, orientation = 'horizontal') {
    const next = createSplitState({ primaryTabId, secondaryTabId, orientation });
    this._splitStates.set(win, next);
    return next;
  }

  swapSplit(win) {
    const next = swapSplitTabs(this.getSplitState(win));
    this._splitStates.set(win, next);
    return next;
  }

  toggleSplitLayout(win) {
    const next = toggleSplitOrientation(this.getSplitState(win));
    this._splitStates.set(win, next);
    return next;
  }

  closeSplit(win) {
    const result = closeSplitState(this.getSplitState(win));
    this._splitStates.set(win, result.state);
    return result;
  }

  start(win) {
    if (!win || this._windowTimers.has(win)) return;
    const id = win.setInterval(() => this.sweepWindow(win), SUSPEND_SWEEP_MS);
    this._windowTimers.set(win, id);
  }

  stop(win) {
    const id = this._windowTimers.get(win);
    if (id !== undefined) {
      this._windowTimers.delete(win);
      try {
        win.clearInterval(id);
      } catch {}
    }
    this._splitStates.delete(win);
  }
}

export const SutemiWebPanels = new SutemiWebPanelsManager();
