/* SUTEMI — Compile-time / AutoConfig default preferences (defaults/pref/sutemi-defaults.js)
 * Verified target: Mozilla Firefox 162.0.2 (MPL-2.0)
 * Default memory profile: "memory-saver" (Экономия ОЗУ) tuned for ~13.9 GB usable RAM
 * and 2.0 GB shared AMD Radeon Graphics VRAM on Windows 11 x64.
 *
 * Explicitly omitted dead / removed / non-existent preferences (verified vs Firefox 162.0.2):
 *   - privacy.donottrackheader.enabled (removed in Firefox 135; replaced by GPC)
 *   - browser.tabs.remote.warmup.enabled (removed in modern mozilla-central)
 *   - javascript.options.mem.high_water_mark (legacy; causes GC jank on heavy web apps)
 *   - browser.newtab.url (ignored by modern Firefox; handled via browser/newtab/ patch)
 *   - browser.ml.smartAssist.enabled (removed; replaced by browser.ai.control.smartWindow)
 *   - browser.newtabpage.activity-stream.{discoverystream.enabled,feeds.snippets,feeds.telemetry,section.highlights.includePocket}
 *   - browser.ping-centre.telemetry, browser.privatebrowsing.vpnpromourl, browser.urlbar.pocket.featureGate
 *   - content.notify.interval, dom.events.asyncClipboard.readText, extensions.pocket.enabled
 *   - layout.css.color-mix.enabled (always-on in Gecko), network.connectivity-check.enabled (renamed to network.connectivity-service.enabled)
 *   - network.predictor.enabled, network.predictor.enable-prefetch
 *   - privacy.partition.network_state.ocsp_cache, toolkit.coverage.{endpoint.base,opt-out}, toolkit.telemetry.coverage.opt-out
 *
 * Packaged via AutoConfig defaultPref() in build-windows.yml so every setting stays
 * user-overridable and never resets choices on restart.
 */

// ---------------------------------------------------------------------------
// 1. SUTEMI Chrome & Dark Theme Sync (fixes white Google / dark flash issues)
// ---------------------------------------------------------------------------
pref("toolkit.legacyUserProfileCustomizations.stylesheets", true);
pref("svg.context-properties.content.enabled", true);

// Synchronize chrome & website prefers-color-scheme with SUTEMI dark themes:
// 0 = prefer dark, 1 = prefer light, 2 = follow system, 3 = follow browser toolbar
pref("ui.systemUsesDarkTheme", 1);
pref("layout.css.prefers-color-scheme.content-override", 0);

// Dark fallback canvas background to avoid blinding white flash before CSS paints.
// Does NOT invert websites that explicitly specify light backgrounds.
pref("browser.display.background_color.dark", "#0b0d11");

// Vertical tabs readiness
pref("sidebar.revamp", true);

// ---------------------------------------------------------------------------
// 2. Language & Google Search Compatibility (Russian default, no en-US spoof)
// ---------------------------------------------------------------------------
pref("intl.accept_languages", "ru-RU,ru,en-US,en");
pref("privacy.spoof_english", 0); // 0 = keep user language; 2 = opt-in spoof en-US

// Keep clean search suggestions enabled without Mozilla partner URL parameters
pref("browser.search.suggest.enabled", true);
pref("browser.urlbar.suggest.searches", true);
pref("browser.urlbar.showSearchSuggestionsFirst", true);
pref("browser.search.separatePrivateDefault", false);

// ---------------------------------------------------------------------------
// 3. Fingerprinting Protection (NO aggressive RFP by default!)
// ---------------------------------------------------------------------------
// Aggressive ResistFingerprinting (RFP) forces prefers-color-scheme: light,
// alters DPR/timezone/Canvas/WebGL, and causes Google to serve legacy light layouts.
// Keep RFP OFF by default; use modular FPP with targeted overrides instead.
pref("privacy.resistFingerprinting", false);
pref("privacy.resistFingerprinting.pbmode", false);
pref("privacy.fingerprintingProtection", true);
pref("privacy.fingerprintingProtection.pbmode", true);
pref("privacy.fingerprintingProtection.overrides", "+AllTargets,-CSSPrefersColorScheme,-FrameRate,-JSDateTimeUTC,-CanvasRandomization");

// ---------------------------------------------------------------------------
// 4. Disable all Mozilla telemetry, studies, experiments, and health reporting
// ---------------------------------------------------------------------------
pref("datareporting.policy.dataSubmissionEnabled", false);
pref("datareporting.healthreport.uploadEnabled", false);
pref("toolkit.telemetry.unified", false);
pref("toolkit.telemetry.enabled", false);
pref("toolkit.telemetry.server", "data:,");
pref("toolkit.telemetry.archive.enabled", false);
pref("toolkit.telemetry.newProfilePing.enabled", false);
pref("toolkit.telemetry.shutdownPingSender.enabled", false);
pref("toolkit.telemetry.updatePing.enabled", false);
pref("toolkit.telemetry.bhrPing.enabled", false);
pref("toolkit.telemetry.firstShutdownPing.enabled", false);
pref("browser.newtabpage.activity-stream.telemetry", false);
pref("network.connectivity-service.enabled", false);
pref("app.shield.optoutstudies.enabled", false);
pref("app.normandy.enabled", false);
pref("app.normandy.api_url", "");
pref("breakpad.reportURL", "");
pref("browser.tabs.crashReporting.sendReport", false);
pref("browser.crashReports.unsubmittedCheck.autoSubmit2", false);

// ---------------------------------------------------------------------------
// 5. Disable sponsored tiles, tips, and unused Activity Stream feeds
// ---------------------------------------------------------------------------
pref("browser.newtabpage.activity-stream.feeds.section.topstories", false);
pref("browser.newtabpage.activity-stream.feeds.section.highlights", false);
pref("browser.newtabpage.activity-stream.feeds.system.topsites", false);
pref("browser.newtabpage.activity-stream.feeds.system.topstories", false);
pref("browser.newtabpage.activity-stream.feeds.topsites", false);
pref("browser.newtabpage.activity-stream.showSponsored", false);
pref("browser.newtabpage.activity-stream.showSponsoredTopSites", false);
pref("browser.newtabpage.activity-stream.default.sites", "");
pref("browser.discovery.enabled", false);
pref("browser.urlbar.suggest.quicksuggest.nonsponsored", false);
pref("browser.urlbar.suggest.quicksuggest.sponsored", false);
pref("browser.urlbar.trending.featureGate", false);
pref("browser.urlbar.addons.featureGate", false);
pref("browser.urlbar.mdn.featureGate", false);
pref("browser.urlbar.weather.featureGate", false);

// ---------------------------------------------------------------------------
// 6. AI Controls (Firefox 162.0.2) — OFF by default ("blocked"), NOT locked.
// ---------------------------------------------------------------------------
// Prevents Firefox from downloading multi-GB ML models or allocating RAM
// until the user explicitly enables an AI toggle in SUTEMI Settings.
pref("browser.ai.control.default", "blocked");
pref("browser.ai.control.sidebarChatbot", "blocked");
pref("browser.ai.control.linkPreviewKeyPoints", "blocked");
pref("browser.ai.control.smartTabGroups", "blocked");
pref("browser.ai.control.translations", "blocked");
pref("browser.ai.control.pdfjsAltText", "blocked");
pref("browser.ai.control.smartWindow", "blocked");
pref("browser.ai.control.generatedWidgets", "blocked");
pref("browser.ml.enable", false);
pref("extensions.ml.enabled", false);
pref("browser.ml.chat.enabled", false);
pref("browser.ml.chat.sidebar", false);
pref("browser.ml.chat.shortcuts", false);
pref("browser.ml.chat.menu", false);
pref("browser.ml.chat.page", false);
pref("browser.ml.chat.page.footerBadge", false);
pref("browser.ml.chat.page.menuBadge", false);
pref("browser.ml.linkPreview.enabled", false);
pref("browser.tabs.groups.smart.enabled", false);
pref("browser.tabs.groups.smart.userEnabled", false);
pref("browser.ml.pageAssist.enabled", false);
pref("browser.urlbar.quicksuggest.mlEnabled", false);
pref("pdfjs.enableAltText", false);

// ---------------------------------------------------------------------------
// 7. SUTEMI Custom AI Mode & Google Search Defaults (read by SutemiSearchAi.sys.mjs)
// ---------------------------------------------------------------------------
pref("sutemi.google.search.lang", "ru");
pref("sutemi.google.search.stripPartnerParams", true);
pref("sutemi.google.search.upgradeTbmIschToUdm2", true);
pref("sutemi.google.search.webcompatUa", false); // Strictly opt-in *.google.*/search* only
pref("sutemi.aiMode.source", "google-ai-mode"); // "google-ai-mode" | "local-ollama" | "off"
pref("sutemi.aiMode.noHistory", true);
pref("sutemi.aiMode.isolateGoogleAccount", true);
pref("sutemi.aiMode.clearOnTabClose", true);
pref("sutemi.aiMode.interceptManualUdm50", true);
pref("sutemi.aiMode.localEndpoint", "http://127.0.0.1:11434");
pref("sutemi.aiMode.allowRemoteHttps", false);
pref("sutemi.privacy.cleanClipboard", true);
pref("sutemi.ephemeral.mode", "container"); // "container" | "private-window"
pref("sutemi.ephemeral.noHistory", true);
pref("sutemi.ephemeral.clearOnTabClose", true);
pref("sutemi.gameMode.enabled", false);
pref("sutemi.webPanels.suspendMinutes", 3);

// ---------------------------------------------------------------------------
// 8. Privacy & Security (GPC instead of removed Do Not Track)
// ---------------------------------------------------------------------------
pref("privacy.globalprivacycontrol.enabled", true);
pref("dom.security.https_only_mode", true);
pref("dom.security.https_only_mode_ever_enabled", true);
pref("dom.security.https_only_mode_pbm", true);
pref("security.tls.version.min", 3); // TLS 1.2 & 1.3 only
pref("security.ssl.require_safe_negotiation", true);
pref("security.ssl.treat_unsafe_negotiation_as_broken", true);
pref("security.pki.crlite_mode", 2); // Enforced CRLite offline revocation checks
pref("security.remote_settings.crlite_filters.enabled", true);
pref("security.pki.certificate_transparency.mode", 2); // Enforced Certificate Transparency
pref("security.pki.mitm_canary_issuer.enabled", true);
pref("security.cert_pinning.enforcement_level", 2);
pref("security.mixed_content.block_active_content", true);
pref("security.mixed_content.block_display_content", true);
pref("network.IDN_show_punycode", true); // Prevent homograph phishing (аррlе.com)
pref("fission.autostart", true); // Site Isolation always ON by default
pref("pdfjs.enableScripting", false); // Block JS execution inside built-in PDF viewer
pref("xpinstall.signatures.required", true); // Never allow unsigned extensions
pref("network.protocol-handler.warn-external-default", true);
pref("browser.contentblocking.category", "strict");
pref("network.cookie.cookieBehavior", 5); // Total Cookie Protection (dFPI)
pref("privacy.bounceTrackingProtection.mode", 1);
pref("privacy.query_stripping.enabled", true);
pref("privacy.query_stripping.enabled.pbmode", true);
pref("network.http.referer.XOriginTrimmingPolicy", 2); // Origin only (safe for Google thumbs/fonts)
pref("network.trr.mode", 0); // System DNS by default; opt-in DoH in Settings
pref("privacy.trackingprotection.enabled", true);
pref("privacy.trackingprotection.socialtracking.enabled", true);
pref("privacy.trackingprotection.cryptomining.enabled", true);
pref("privacy.trackingprotection.fingerprinting.enabled", true);

// WebRTC IP leak protection (keeps Discord/calls working while hiding local host LAN IP)
pref("media.peerconnection.ice.default_address_only", true);
pref("media.peerconnection.ice.no_host", true);
pref("media.peerconnection.ice.proxy_only_if_behind_proxy", true);

// Push notifications disabled by default (Firefox uses Mozilla Autopush, not Google FCM)
pref("dom.push.enabled", false);

// Native Multi-Account Containers (required for isolated AI & Ephemeral rooms)
pref("privacy.userContext.enabled", true);
pref("privacy.userContext.ui.enabled", true);

// Global permissions hygiene
pref("media.autoplay.default", 5); // Block audio + video autoplay
pref("permissions.default.geo", 2);
pref("permissions.default.desktop-notification", 2);
pref("permissions.default.camera", 2);
pref("permissions.default.microphone", 2);

// Downloads & local privacy hygiene
// Note: Windows Zone.Identifier (Mark-of-the-Web) is controlled by Windows Attachment Manager policy.
pref("browser.download.useDownloadDir", false);
pref("browser.download.always_ask_before_handling_new_types", true);
pref("browser.download.manager.addToRecentDocs", false);
pref("browser.taskbar.lists.enabled", false); // Disable Windows Jump Lists URL leakage
pref("browser.taskbar.lists.frequent.enabled", false);
pref("browser.crashReports.unsubmittedCheck.enabled", false);
pref("signon.management.page.os-auth.enabled", true); // Require Windows Hello/PIN for passwords

// Toggleable hardening modes (OFF by default for daily compatibility)
pref("sutemi.security.shieldMode", false); // Disables JIT, WASM, WebGL, MathML
pref("sutemi.privacy.tracelessMode", false); // RAM-only cache, no formfill, session privacy_level=2

// History retention baseline
pref("places.history.expiration.max_pages", 30000);

// ---------------------------------------------------------------------------
// 9. Memory Saver Profile (default: "memory-saver" — 13.9 GB RAM + 2 GB AMD iGPU)
// ---------------------------------------------------------------------------
// Process limits & no idle pre-launched content processes (saves ~50-120 MB on cold start)
pref("dom.ipc.processPrelaunch.enabled", false);
pref("dom.ipc.processPrelaunch.fission.number", 0);
pref("dom.ipc.processCount", 2);
pref("dom.ipc.processCount.webIsolated", 1);

// Native Tab Unloader + Sleeping Tabs timer (SutemiSleepingTabs.sys.mjs)
// Note: min_inactive_duration_before_unload alone does NOT unload tabs without low memory;
// active timer-based unloading is performed by SutemiSleepingTabs.sys.mjs.
// Note: low_commit_space_threshold_percent is Linux-only (ignored on Windows 11).
pref("browser.tabs.unloadOnLowMemory", true);
pref("browser.tabs.min_inactive_duration_before_unload", 300000); // 5 min idle
pref("browser.low_commit_space_threshold_mb", 3072); // Windows 11 (~13.9 GB RAM)
pref("browser.low_commit_space_threshold_percent", 10); // Linux-only
pref("sutemi.memory.profile", "memory-saver");
pref("sutemi.sleepingTabs.idleMinutes", 5);
pref("sutemi.sleepingTabs.allowPinnedUnload", false);

// Lazy session restore (never loads all tabs into RAM on launch)
pref("browser.sessionstore.restore_on_demand", true);
pref("browser.sessionstore.restore_pinned_tabs_on_demand", true);
pref("browser.sessionstore.restore_hidden_tabs", false);
pref("browser.sessionstore.max_tabs_undo", 5);
pref("browser.sessionstore.max_windows_undo", 1);
pref("browser.sessionstore.interval", 60000);

// Hard caps on BFcache, RAM cache, disk cache, decoded images & media buffers
pref("browser.sessionhistory.max_total_viewers", 0); // Do not retain full DOM trees in RAM
pref("browser.sessionhistory.max_entries", 15);
pref("browser.cache.memory.enable", true);
pref("browser.cache.memory.capacity", 32768); // 32 MB cap (replaces unbounded -1)
pref("browser.cache.memory.max_entry_size", 2048); // 2 MB per entry
pref("browser.cache.disk.enable", true);
pref("browser.cache.disk.capacity", 262144); // 256 MB SSD cap
pref("image.mem.discardable", true);
pref("image.mem.decode_bytes_at_a_time", 32768);
pref("image.mem.surfacecache.max_size_kb", 131072); // 128 MB decoded image surface cap
pref("image.mem.surfacecache.min_expiration_ms", 30000); // 30 s
pref("media.memory_cache_max_size", 16384); // 16 MB per media stream buffer
pref("media.memory_caches_combined_limit_kb", 65536); // 64 MB combined media cache cap

// AMD Radeon shared 2 GB VRAM tuning (keep HW video decode ON to save CPU + RAM)
pref("gfx.canvas.accelerated.cache-size", 128);
pref("gfx.content.skia-font-cache-size", 16);
pref("media.hardware-video-decoding.enabled", true);
pref("gfx.webrender.all", true);
pref("widget.windows.window_occlusion_tracking.enabled", true);

// Disable speculative network prefetch & hidden page thumbnail capture
pref("browser.pagethumbnails.capturing_disabled", true);
pref("browser.urlbar.speculativeConnect.enabled", false);
pref("browser.places.speculativeConnect.enabled", false);
pref("network.dns.disablePrefetch", true);
pref("network.dns.disablePrefetchFromHTTPS", true);
pref("network.prefetch-next", false);
pref("network.http.speculative-parallel-limit", 0);
