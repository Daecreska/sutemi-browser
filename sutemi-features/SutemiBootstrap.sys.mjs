/**
 * SUTEMI — Unified Privileged Bootstrap Entry Point (`SutemiBootstrap.sys.mjs`).
 * Layer 1 (`sutemi-features/` — zero upstream Gecko edits).
 *
 * Called once from `browser/components/BrowserGlue.sys.mjs` (`_onFirstWindowLoaded`) via
 * `ChromeUtils.importESModule("resource:///modules/sutemi/features/SutemiBootstrap.sys.mjs").SutemiBootstrap.init()`.
 *
 * Initializes all 5 SUTEMI feature modules:
 *  - SutemiSearchAi.sys.mjs
 *  - SutemiEphemeral.sys.mjs
 *  - SutemiSleepingTabs.sys.mjs
 *  - SutemiWebPanels.sys.mjs
 *  - SutemiPackManager.sys.mjs
 */

import { SutemiEphemeral } from './SutemiEphemeral.sys.mjs';
import { SutemiPackManager } from './SutemiPackManager.sys.mjs';
import { SutemiSearchAi } from './SutemiSearchAi.sys.mjs';
import { SutemiSleepingTabs } from './SutemiSleepingTabs.sys.mjs';
import { SutemiWebPanels } from './SutemiWebPanels.sys.mjs';

export class SutemiBootstrapController {
  constructor() {
    this._initialized = false;
    this._observer = null;
  }

  init() {
    if (this._initialized) return;
    this._initialized = true;

    SutemiEphemeral.init();
    SutemiSearchAi.init({ ephemeralManager: SutemiEphemeral });
    SutemiPackManager.init();

    // Attach to already-open windows
    try {
      const winEnum = Services.wm.getEnumerator('navigator:browser');
      while (winEnum.hasMoreElements()) {
        this.attachToWindow(winEnum.getNext());
      }
    } catch {}

    // Observe future browser windows and shutdown
    this._observer = {
      observe: (subject, topic) => {
        if (topic === 'browser-delayed-startup-finished') {
          this.attachToWindow(subject);
        } else if (topic === 'quit-application-granted') {
          this.destroy();
        }
      },
    };
    try {
      Services.obs.addObserver(this._observer, 'browser-delayed-startup-finished');
      Services.obs.addObserver(this._observer, 'quit-application-granted');
    } catch (err) {
      try {
        Cu.reportError(`SUTEMI Bootstrap: observer registration failed — ${err}`);
      } catch {}
    }
  }

  attachToWindow(win) {
    if (!win || win.__sutemiFeaturesAttached) return;
    win.__sutemiFeaturesAttached = true;

    SutemiSleepingTabs.start(win);
    SutemiWebPanels.start(win);
    SutemiEphemeral.attachToWindow(win);

    win.SutemiBridge = {
      isPrivileged: true,
      architecture: 'sutemi-features-v2',
      searchAiLoaded: true,
      ephemeralLoaded: true,
      sleepingTabsLoaded: true,
      webPanelsLoaded: true,
      packManagerLoaded: true,
      openAiMode: (payload) => {
        const input = typeof payload === 'string' ? payload : (payload?.url || payload?.query || '');
        return SutemiSearchAi.openAiMode(win, input);
      },
      openEphemeral: (url) => SutemiEphemeral.open(win, url, { isAiMode: false }),
      wipeAiSession: () => SutemiSearchAi.wipeAiSession(),
      wipeEphemeralNow: () => SutemiEphemeral.wipeNow(),
      sanitizeClipboard: (text) => SutemiSearchAi.sanitizeClipboardText(text),
      unloadAllBackgroundTabs: () => SutemiSleepingTabs.unloadAllBackgroundTabs(win),
      unloadInactiveGroups: () => SutemiSleepingTabs.unloadInactiveGroups(win),
      setGameMode: (enabled) => SutemiSleepingTabs.setGameMode(win, enabled),
      isGameModeActive: () => SutemiSleepingTabs.isGameModeActive(),
      minimizeMemoryNow: () => SutemiSleepingTabs.minimizeMemoryNow(),
      webPanels: {
        list: () => SutemiWebPanels.getPanels(),
        add: (spec) => SutemiWebPanels.addPanel(spec),
        open: (panelId) => SutemiWebPanels.openPanel(win, panelId),
        close: (panelId) => SutemiWebPanels.closePanel(win, panelId),
        suspend: (panelId) => SutemiWebPanels.suspendPanelNow(win, panelId),
        resize: (panelId, width) => SutemiWebPanels.resizePanel(win, panelId, width),
        splitOpen: (a, b, orient) => SutemiWebPanels.openSplit(win, a, b, orient),
        splitSwap: () => SutemiWebPanels.swapSplit(win),
        splitToggleOrientation: () => SutemiWebPanels.toggleSplitLayout(win),
        splitClose: () => SutemiWebPanels.closeSplit(win),
        splitState: () => SutemiWebPanels.getSplitState(win),
      },
      packs: {
        list: () => SutemiPackManager.listInstalledPacks(),
        inspect: (nsiFile) => SutemiPackManager.inspectPackArchive(nsiFile),
      },
    };

    win.addEventListener(
      'unload',
      () => {
        SutemiSleepingTabs.stop(win);
        SutemiWebPanels.stop(win);
        SutemiEphemeral.detachFromWindow(win);
      },
      { once: true },
    );
  }

  destroy() {
    if (this._observer) {
      try {
        Services.obs.removeObserver(this._observer, 'browser-delayed-startup-finished');
        Services.obs.removeObserver(this._observer, 'quit-application-granted');
      } catch {}
      this._observer = null;
    }
    SutemiSearchAi.destroy();
    SutemiEphemeral.destroy();
    this._initialized = false;
  }
}

export const SutemiBootstrap = new SutemiBootstrapController();
