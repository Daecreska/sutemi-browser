/**
 * SUTEMI — AutoConfig privileged bootstrap (Firefox 162.0.2).
 *
 * Appended to `<appdir>\sutemi.cfg` by `.github/workflows/build-windows.yml`.
 * Requires `defaults\pref\autoconfig.js` to set:
 *   pref("general.config.filename", "sutemi.cfg");
 *   pref("general.config.obscure_value", 0);
 *   pref("general.config.sandbox_enabled", false);
 *
 * Security note: `general.config.sandbox_enabled = false` grants `sutemi.cfg`
 * full chrome/XPCOM access (needed for Services, ChromeUtils and nsIResProtocolHandler).
 * Trust boundary equals write access to `<install_dir>\sutemi.exe`.
 *
 * Note on `disableHistory`: Firefox's `contextualIdentities` does NOT natively
 * suppress browsing history. Actual history/cookie/cache isolation for «Режим ИИ»
 * is performed by the running `SutemiSearchAi.sys.mjs` module. If it fails to
 * load, this bootstrap provides a native Private Browsing fallback.
 */
(function sutemiBootstrap() {
  "use strict";

  const RESOURCE_HOST = "sutemi";
  let searchAi = null;
  let sleepingTabs = null;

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

  // 2. Import SutemiSearchAi.sys.mjs and initialize container + HTTP observer
  try {
    const mod = ChromeUtils.importESModule("resource://sutemi/modules/SutemiSearchAi.sys.mjs");
    searchAi = mod?.SutemiSearchAi ?? null;
    if (searchAi && typeof searchAi.init === "function") {
      searchAi.init();
    }
  } catch (err) {
    searchAi = null;
    try {
      Cu.reportError(`SUTEMI bootstrap: SutemiSearchAi.sys.mjs failed to load — ${err}`);
    } catch {}
  }

  // 3. Import SutemiSleepingTabs.sys.mjs
  try {
    const mod = ChromeUtils.importESModule("resource://sutemi/modules/SutemiSleepingTabs.sys.mjs");
    sleepingTabs = mod?.SutemiSleepingTabs ?? null;
  } catch (err) {
    sleepingTabs = null;
    try {
      Cu.reportError(`SUTEMI bootstrap: SutemiSleepingTabs.sys.mjs failed to load — ${err}`);
    } catch {}
  }

  function openPrivateFallback(win, payload) {
    const raw = typeof payload === "string" ? payload : (payload?.url || payload?.query || "");
    const targetUrl = /^https?:\/\//i.test(raw)
      ? raw
      : `https://www.google.com/search?q=${encodeURIComponent(String(raw).trim())}&udm=50&hl=ru`;
    if (win && typeof win.openTrustedLinkIn === "function") {
      win.openTrustedLinkIn(targetUrl, "window", { private: true });
      return { ok: true, mode: "private_browsing_fallback" };
    }
    if (win && typeof win.OpenBrowserWindow === "function") {
      win.OpenBrowserWindow({ private: true });
      return { ok: true, mode: "private_browsing_fallback" };
    }
    return { ok: false, mode: "unavailable" };
  }

  function attachToWindow(win) {
    if (!win || win.__sutemiBootstrapped) return;
    win.__sutemiBootstrapped = true;

    if (sleepingTabs && typeof sleepingTabs.start === "function") {
      try {
        sleepingTabs.start(win);
      } catch (err) {
        try {
          Cu.reportError(`SUTEMI bootstrap: SleepingTabs start failed — ${err}`);
        } catch {}
      }
    }

    win.SutemiBridge = {
      isPrivileged: true,
      searchAiLoaded: Boolean(searchAi),
      sleepingTabsLoaded: Boolean(sleepingTabs),
      openAiMode(payload) {
        const input = typeof payload === "string" ? payload : (payload?.url || payload?.query || "");
        if (searchAi && typeof searchAi.openAiMode === "function") {
          try {
            searchAi.openAiMode(win, input);
            return { ok: true, mode: "ephemeral_container" };
          } catch (err) {
            try {
              Cu.reportError(`SUTEMI bootstrap: openAiMode failed, falling back to private window — ${err}`);
            } catch {}
          }
        }
        return openPrivateFallback(win, payload);
      },
      wipeAiSession() {
        if (searchAi && typeof searchAi.wipeAiSession === "function") {
          return searchAi.wipeAiSession();
        }
        return Promise.resolve({ ok: false, reason: "SutemiSearchAi not loaded" });
      },
      unloadAllBackgroundTabs() {
        if (sleepingTabs && typeof sleepingTabs.unloadAllBackgroundTabs === "function") {
          return sleepingTabs.unloadAllBackgroundTabs(win);
        }
        return 0;
      },
      unloadInactiveGroups() {
        if (sleepingTabs && typeof sleepingTabs.unloadInactiveGroups === "function") {
          return sleepingTabs.unloadInactiveGroups(win);
        }
        return 0;
      },
      minimizeMemoryNow() {
        if (sleepingTabs && typeof sleepingTabs.minimizeMemoryNow === "function") {
          return sleepingTabs.minimizeMemoryNow();
        }
        return Promise.resolve({ ok: false, reason: "SutemiSleepingTabs not loaded" });
      },
    };

    win.addEventListener(
      "unload",
      () => {
        if (sleepingTabs && typeof sleepingTabs.stop === "function") {
          try {
            sleepingTabs.stop(win);
          } catch {}
        }
      },
      { once: true },
    );
  }

  // 4. Attach to any already-open browser windows
  try {
    const winEnum = Services.wm.getEnumerator("navigator:browser");
    while (winEnum.hasMoreElements()) {
      attachToWindow(winEnum.getNext());
    }
  } catch {}

  // 5. Attach to future browser windows and clean up on shutdown
  const observer = {
    observe(subject, topic) {
      if (topic === "browser-delayed-startup-finished") {
        attachToWindow(subject);
      } else if (topic === "quit-application-granted") {
        try {
          Services.obs.removeObserver(observer, "browser-delayed-startup-finished");
          Services.obs.removeObserver(observer, "quit-application-granted");
        } catch {}
        if (searchAi && typeof searchAi.destroy === "function") {
          try {
            searchAi.destroy();
          } catch {}
        }
      }
    },
  };

  try {
    Services.obs.addObserver(observer, "browser-delayed-startup-finished");
    Services.obs.addObserver(observer, "quit-application-granted");
  } catch (err) {
    try {
      Cu.reportError(`SUTEMI bootstrap: failed to register startup observer — ${err}`);
    } catch {}
  }
})();
