/**
 * SUTEMI — AutoConfig privileged bootstrap (Firefox 162.0.2, Architecture V2).
 *
 * Appended to `<appdir>\sutemi.cfg` by `.github/workflows/build-windows.yml`.
 * Requires `defaults\pref\autoconfig.js` to set:
 *   pref("general.config.filename", "sutemi.cfg");
 *   pref("general.config.obscure_value", 0);
 *   pref("general.config.sandbox_enabled", false);
 *
 * Security note: `general.config.sandbox_enabled = false` grants `sutemi.cfg`
 * full chrome/XPCOM access (needed for Services, ChromeUtils, and nsIResProtocolHandler).
 * Trust boundary equals write access to `<install_dir>\sutemi.exe`.
 *
 * Primary entry point: `resource://sutemi/features/SutemiBootstrap.sys.mjs`
 * which initializes: SutemiSearchAi, SutemiEphemeral, SutemiSleepingTabs,
 * SutemiWebPanels, and SutemiPackManager.
 * If module bootstrap fails, provides a native Private Browsing fallback for AI Mode / Ephemeral.
 */
(function sutemiBootstrap() {
  "use strict";

  const RESOURCE_HOST = "sutemi";

  try {
    if (typeof Services === "undefined" || typeof ChromeUtils === "undefined" || typeof Ci === "undefined") {
      return;
    }

    // 1. Register resource://sutemi/ -> <GreD>/sutemi-ui/
    const uiDir = Services.dirsvc.get("GreD", Ci.nsIFile);
    uiDir.append("sutemi-ui");
    if (uiDir.exists() && uiDir.isDirectory()) {
      const resHandler = Services.io
        .getProtocolHandler("resource")
        .QueryInterface(Ci.nsIResProtocolHandler);
      const uiUri = Services.io.newFileURI(uiDir);
      resHandler.setSubstitution(RESOURCE_HOST, uiUri);
    }
  } catch (err) {
    try {
      Cu.reportError(`SUTEMI bootstrap: failed to register resource://sutemi/ — ${err}`);
    } catch {}
    return;
  }

  // 2. Primary Architecture V2 entry point: sutemi-features/SutemiBootstrap.sys.mjs
  try {
    const mod = ChromeUtils.importESModule("resource://sutemi/features/SutemiBootstrap.sys.mjs");
    if (mod?.SutemiBootstrap && typeof mod.SutemiBootstrap.init === "function") {
      mod.SutemiBootstrap.init();
      return;
    }
  } catch (err) {
    try {
      Cu.reportError(`SUTEMI bootstrap: SutemiBootstrap.sys.mjs failed to load — ${err}`);
    } catch {}
  }

  // 3. Honest fallback: native Private Browsing window for AI Mode / Ephemeral links
  function openPrivateFallback(win, payload) {
    const raw = typeof payload === "string" ? payload : (payload?.url || payload?.query || "");
    const targetUrl = /^https?:\/\//i.test(raw)
      ? raw
      : `https://www.google.com/search?q=${encodeURIComponent(String(raw).trim())}&udm=50&hl=ru`;
    if (win && typeof win.openTrustedLinkIn === "function") {
      win.openTrustedLinkIn(targetUrl, "window", { private: true });
      return { ok: true, mode: "private_window_fallback" };
    }
    if (win && typeof win.OpenBrowserWindow === "function") {
      win.OpenBrowserWindow({ private: true });
      return { ok: true, mode: "private_window_fallback" };
    }
    return { ok: false, mode: "unavailable" };
  }

  function attachFallbackBridge(win) {
    if (!win || win.SutemiBridge) return;
    win.SutemiBridge = {
      isPrivileged: true,
      architecture: "fallback-private-only",
      searchAiLoaded: false,
      ephemeralLoaded: false,
      sleepingTabsLoaded: false,
      webPanelsLoaded: false,
      packManagerLoaded: false,
      openAiMode: (payload) => openPrivateFallback(win, payload),
      openEphemeral: (url) => openPrivateFallback(win, url),
      wipeAiSession: () => Promise.resolve({ ok: false, reason: "SutemiBootstrap not loaded" }),
      wipeEphemeralNow: () => Promise.resolve({ ok: false, reason: "SutemiBootstrap not loaded" }),
    };
  }

  try {
    const winEnum = Services.wm.getEnumerator("navigator:browser");
    while (winEnum.hasMoreElements()) {
      attachFallbackBridge(winEnum.getNext());
    }
  } catch {}

  const observer = {
    observe(subject, topic) {
      if (topic === "browser-delayed-startup-finished") {
        attachFallbackBridge(subject);
      } else if (topic === "quit-application-granted") {
        try {
          Services.obs.removeObserver(observer, "browser-delayed-startup-finished");
          Services.obs.removeObserver(observer, "quit-application-granted");
        } catch {}
      }
    },
  };

  try {
    Services.obs.addObserver(observer, "browser-delayed-startup-finished");
    Services.obs.addObserver(observer, "quit-application-granted");
  } catch {}
})();
