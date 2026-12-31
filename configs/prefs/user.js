// SUTEMI — Profile user.js (v0.5 — verified target: Mozilla Firefox 162.0.2)
// Default memory profile: "memory-saver" (Экономия ОЗУ) tuned for ~13.9 GB usable RAM
// and 2.0 GB shared AMD Radeon Graphics VRAM on Windows 11 x64.
//
// Explicitly omitted dead / removed / non-existent preferences:
//   - privacy.donottrackheader.enabled (removed in Firefox 135; GPC is used instead)
//   - browser.tabs.remote.warmup.enabled (removed in modern mozilla-central)
//   - javascript.options.mem.high_water_mark (legacy; causes GC jank on heavy web apps)
//
// Drop into a Firefox/SUTEMI profile via scripts/setup-dev-profile.ps1 (or .sh).

/****************************************************************************
 * SECTION: MEMORY SAVER PROFILE & AMD RADEON iGPU (2 GB SHARED VRAM)       *
 ****************************************************************************/
user_pref("content.notify.interval", 100000);
user_pref("dom.ipc.processPrelaunch.enabled", false);
user_pref("dom.ipc.processPrelaunch.fission.number", 0);
user_pref("dom.ipc.processCount", 2);
user_pref("dom.ipc.processCount.webIsolated", 1);

// Note: min_inactive_duration_before_unload alone does NOT unload tabs without low memory;
// active timer-based unloading is performed by SutemiSleepingTabs.sys.mjs.
user_pref("browser.tabs.unloadOnLowMemory", true);
user_pref("browser.tabs.min_inactive_duration_before_unload", 300000);
user_pref("browser.low_commit_space_threshold_mb", 3072); // Windows 11 (~13.9 GB RAM)
user_pref("browser.low_commit_space_threshold_percent", 10); // Linux-only (ignored on Windows 11)
user_pref("sutemi.memory.profile", "memory-saver");
user_pref("sutemi.sleepingTabs.idleMinutes", 5);
user_pref("sutemi.sleepingTabs.allowPinnedUnload", false);

user_pref("browser.sessionstore.restore_on_demand", true);
user_pref("browser.sessionstore.restore_pinned_tabs_on_demand", true);
user_pref("browser.sessionstore.restore_hidden_tabs", false);
user_pref("browser.sessionstore.max_tabs_undo", 5);
user_pref("browser.sessionstore.max_windows_undo", 1);
user_pref("browser.sessionstore.interval", 60000);

user_pref("browser.sessionhistory.max_total_viewers", 0);
user_pref("browser.sessionhistory.max_entries", 15);
user_pref("browser.cache.memory.enable", true);
user_pref("browser.cache.memory.capacity", 32768);
user_pref("browser.cache.memory.max_entry_size", 2048);
user_pref("browser.cache.disk.enable", true);
user_pref("browser.cache.disk.capacity", 262144);
user_pref("browser.cache.jsbc_compression_level", 3);

user_pref("image.mem.discardable", true);
user_pref("image.mem.decode_bytes_at_a_time", 32768);
user_pref("image.mem.surfacecache.max_size_kb", 131072);
user_pref("image.mem.surfacecache.min_expiration_ms", 30000);

user_pref("media.memory_cache_max_size", 16384);
user_pref("media.memory_caches_combined_limit_kb", 65536);
user_pref("media.cache_readahead_limit", 120);
user_pref("media.cache_resume_threshold", 60);
user_pref("media.hardware-video-decoding.enabled", true);

user_pref("gfx.canvas.accelerated.cache-size", 128);
user_pref("gfx.content.skia-font-cache-size", 16);
user_pref("gfx.webrender.all", true);
user_pref("widget.windows.window_occlusion_tracking.enabled", true);

user_pref("browser.pagethumbnails.capturing_disabled", true);
user_pref("browser.urlbar.speculativeConnect.enabled", false);
user_pref("browser.places.speculativeConnect.enabled", false);
user_pref("network.dns.disablePrefetch", true);
user_pref("network.dns.disablePrefetchFromHTTPS", true);
user_pref("network.prefetch-next", false);
user_pref("network.predictor.enabled", false);
user_pref("network.predictor.enable-prefetch", false);
user_pref("network.http.speculative-parallel-limit", 0);

user_pref("network.http.max-connections", 1800);
user_pref("network.http.max-persistent-connections-per-server", 10);
user_pref("network.http.max-urgent-start-excessive-connections-per-host", 5);
user_pref("network.http.pacing.requests.enabled", false);
user_pref("network.dnsCacheExpiration", 3600);
user_pref("network.ssl_tokens_cache_capacity", 10240);

/****************************************************************************
 * SECTION: SECUREFOX (GPC, Query Stripping, Bounce Tracking, TLS, WebRTC)  *
 ****************************************************************************/
user_pref("browser.contentblocking.category", "strict");
user_pref("network.cookie.cookieBehavior", 5);
user_pref("privacy.bounceTrackingProtection.mode", 1);
user_pref("privacy.partition.network_state.ocsp_cache", true);
user_pref("privacy.query_stripping.enabled", true);
user_pref("privacy.query_stripping.enabled.pbmode", true);
user_pref("privacy.globalprivacycontrol.enabled", true);
user_pref("privacy.trackingprotection.enabled", true);
user_pref("privacy.trackingprotection.socialtracking.enabled", true);
user_pref("privacy.trackingprotection.cryptomining.enabled", true);
user_pref("privacy.trackingprotection.fingerprinting.enabled", true);

// Keep Russian locale intact (no en-US spoof by default)
user_pref("intl.accept_languages", "ru-RU,ru,en-US,en");
user_pref("privacy.spoof_english", 0);

// Balanced FPP instead of aggressive RFP so dark mode, timezone & Google layout work cleanly
user_pref("privacy.resistFingerprinting", false);
user_pref("privacy.resistFingerprinting.pbmode", false);
user_pref("privacy.fingerprintingProtection", true);
user_pref("privacy.fingerprintingProtection.pbmode", true);
user_pref("privacy.fingerprintingProtection.overrides", "+AllTargets,-CSSPrefersColorScheme,-FrameRate,-JSDateTimeUTC,-CanvasRandomization");

// Referer hygiene (origin only — safe for Google thumbnails/fonts)
user_pref("network.http.referer.XOriginTrimmingPolicy", 2);

// HTTPS-Only, strict TLS, CRLite, CT & Site Isolation
user_pref("dom.security.https_only_mode", true);
user_pref("dom.security.https_only_mode_pbm", true);
user_pref("dom.security.https_only_mode_error_page_user_suggestions", true);
user_pref("security.tls.version.min", 3);
user_pref("security.ssl.require_safe_negotiation", true);
user_pref("security.ssl.treat_unsafe_negotiation_as_broken", true);
user_pref("security.pki.crlite_mode", 2);
user_pref("security.remote_settings.crlite_filters.enabled", true);
user_pref("security.pki.certificate_transparency.mode", 2);
user_pref("security.pki.mitm_canary_issuer.enabled", true);
user_pref("security.cert_pinning.enforcement_level", 2);
user_pref("security.mixed_content.block_active_content", true);
user_pref("security.mixed_content.block_display_content", true);
user_pref("network.IDN_show_punycode", true);
user_pref("fission.autostart", true);
user_pref("pdfjs.enableScripting", false);
user_pref("xpinstall.signatures.required", true);
user_pref("network.protocol-handler.warn-external-default", true);
user_pref("dom.events.asyncClipboard.readText", false);
user_pref("browser.xul.error_pages.expert_bad_cert", true);
user_pref("security.tls.enable_0rtt_data", false);
user_pref("security.OCSP.require", false);

// DNS over HTTPS — system DNS by default; opt-in via Settings
user_pref("network.trr.mode", 0);

// Passwords & autofill hygiene
user_pref("signon.formlessCapture.enabled", false);
user_pref("signon.privateBrowsingCapture.enabled", false);
user_pref("signon.management.page.os-auth.enabled", true);
user_pref("network.auth.subresource-http-auth-allow", 1);
user_pref("extensions.formautofill.addresses.enabled", false);
user_pref("extensions.formautofill.creditCards.enabled", false);

// Global permissions & Push notifications
user_pref("dom.push.enabled", false);
user_pref("media.autoplay.default", 5);
user_pref("permissions.default.geo", 2);
user_pref("permissions.default.desktop-notification", 2);
user_pref("permissions.default.camera", 2);
user_pref("permissions.default.microphone", 2);
user_pref("geo.provider.ms-windows-location", false);
user_pref("geo.provider.use_geoclue", false);

// Downloads & Windows Jump Lists hygiene
user_pref("browser.download.useDownloadDir", false);
user_pref("browser.download.always_ask_before_handling_new_types", true);
user_pref("browser.download.manager.addToRecentDocs", false);
user_pref("browser.taskbar.lists.enabled", false);
user_pref("browser.taskbar.lists.frequent.enabled", false);
user_pref("browser.crashReports.unsubmittedCheck.enabled", false);
user_pref("sutemi.security.shieldMode", false);
user_pref("sutemi.privacy.tracelessMode", false);

// History retention baseline
user_pref("places.history.expiration.max_pages", 30000);

// WebRTC IP leak protection
user_pref("media.peerconnection.ice.proxy_only_if_behind_proxy", true);
user_pref("media.peerconnection.ice.default_address_only", true);
user_pref("media.peerconnection.ice.no_host", true);

// Native Multi-Account Containers (includes ephemeral AI container)
user_pref("privacy.userContext.enabled", true);
user_pref("privacy.userContext.ui.enabled", true);

/****************************************************************************
 * SECTION: AI CONTROLS (Firefox 162.0.2 — OFF by default, toggleable)      *
 ****************************************************************************/
user_pref("browser.ai.control.default", "blocked");
user_pref("browser.ai.control.sidebarChatbot", "blocked");
user_pref("browser.ai.control.linkPreviewKeyPoints", "blocked");
user_pref("browser.ai.control.smartTabGroups", "blocked");
user_pref("browser.ai.control.translations", "blocked");
user_pref("browser.ai.control.pdfjsAltText", "blocked");
user_pref("browser.ai.control.smartWindow", "blocked");
user_pref("browser.ai.control.generatedWidgets", "blocked");
user_pref("browser.ml.enable", false);
user_pref("extensions.ml.enabled", false);
user_pref("browser.ml.chat.enabled", false);
user_pref("browser.ml.chat.sidebar", false);
user_pref("browser.ml.chat.shortcuts", false);
user_pref("browser.ml.chat.menu", false);
user_pref("browser.ml.chat.page", false);
user_pref("browser.ml.chat.page.footerBadge", false);
user_pref("browser.ml.chat.page.menuBadge", false);
user_pref("browser.ml.linkPreview.enabled", false);
user_pref("browser.tabs.groups.smart.enabled", false);
user_pref("browser.tabs.groups.smart.userEnabled", false);
user_pref("browser.ml.pageAssist.enabled", false);
user_pref("browser.ml.smartAssist.enabled", false);
user_pref("browser.urlbar.quicksuggest.mlEnabled", false);
user_pref("pdfjs.enableAltText", false);

// SUTEMI Google Search & AI Mode defaults
user_pref("browser.search.suggest.enabled", true);
user_pref("browser.urlbar.suggest.searches", true);
user_pref("browser.urlbar.showSearchSuggestionsFirst", true);
user_pref("browser.search.separatePrivateDefault", false);
user_pref("sutemi.google.search.lang", "ru");
user_pref("sutemi.google.search.stripPartnerParams", true);
user_pref("sutemi.google.search.upgradeTbmIschToUdm2", true);
user_pref("sutemi.google.search.webcompatUa", false);
user_pref("sutemi.aiMode.source", "google-ai-mode");
user_pref("sutemi.aiMode.noHistory", true);
user_pref("sutemi.aiMode.isolateGoogleAccount", true);
user_pref("sutemi.aiMode.clearOnTabClose", true);
user_pref("sutemi.aiMode.interceptManualUdm50", true);
user_pref("sutemi.aiMode.localEndpoint", "http://127.0.0.1:11434");
user_pref("sutemi.aiMode.allowRemoteHttps", false);
user_pref("sutemi.privacy.cleanClipboard", true);
user_pref("sutemi.ephemeral.mode", "container");
user_pref("sutemi.ephemeral.noHistory", true);
user_pref("sutemi.ephemeral.clearOnTabClose", true);
user_pref("sutemi.gameMode.enabled", false);
user_pref("sutemi.webPanels.suspendMinutes", 3);

/****************************************************************************
 * SECTION: TELEMETRY, STUDIES, POCKET & BACKGROUND NOISE                   *
 ****************************************************************************/
user_pref("datareporting.policy.dataSubmissionEnabled", false);
user_pref("datareporting.healthreport.uploadEnabled", false);
user_pref("toolkit.telemetry.unified", false);
user_pref("toolkit.telemetry.enabled", false);
user_pref("toolkit.telemetry.server", "data:,");
user_pref("toolkit.telemetry.archive.enabled", false);
user_pref("toolkit.telemetry.newProfilePing.enabled", false);
user_pref("toolkit.telemetry.shutdownPingSender.enabled", false);
user_pref("toolkit.telemetry.updatePing.enabled", false);
user_pref("toolkit.telemetry.bhrPing.enabled", false);
user_pref("toolkit.telemetry.firstShutdownPing.enabled", false);
user_pref("toolkit.telemetry.coverage.opt-out", true);
user_pref("toolkit.coverage.opt-out", true);
user_pref("toolkit.coverage.endpoint.base", "");
user_pref("app.shield.optoutstudies.enabled", false);
user_pref("app.normandy.enabled", false);
user_pref("app.normandy.api_url", "");
user_pref("breakpad.reportURL", "");
user_pref("browser.tabs.crashReporting.sendReport", false);
user_pref("browser.crashReports.unsubmittedCheck.autoSubmit2", false);
user_pref("captivedetect.canonicalURL", "");
user_pref("network.captive-portal-service.enabled", false);
user_pref("network.connectivity-check.enabled", false);
user_pref("browser.ping-centre.telemetry", false);
user_pref("browser.newtabpage.activity-stream.feeds.telemetry", false);
user_pref("browser.newtabpage.activity-stream.telemetry", false);
user_pref("browser.newtabpage.activity-stream.default.sites", "");

// Pocket, sponsored tiles, Firefox Suggest promos, unused feeds
user_pref("extensions.pocket.enabled", false);
user_pref("browser.newtabpage.activity-stream.feeds.section.topstories", false);
user_pref("browser.newtabpage.activity-stream.feeds.section.highlights", false);
user_pref("browser.newtabpage.activity-stream.feeds.system.topsites", false);
user_pref("browser.newtabpage.activity-stream.feeds.system.topstories", false);
user_pref("browser.newtabpage.activity-stream.feeds.topsites", false);
user_pref("browser.newtabpage.activity-stream.feeds.snippets", false);
user_pref("browser.newtabpage.activity-stream.showSponsored", false);
user_pref("browser.newtabpage.activity-stream.showSponsoredTopSites", false);
user_pref("browser.newtabpage.activity-stream.section.highlights.includePocket", false);
user_pref("browser.newtabpage.activity-stream.discoverystream.enabled", false);
user_pref("browser.discovery.enabled", false);
user_pref("browser.urlbar.suggest.quicksuggest.nonsponsored", false);
user_pref("browser.urlbar.suggest.quicksuggest.sponsored", false);
user_pref("browser.urlbar.trending.featureGate", false);
user_pref("browser.urlbar.addons.featureGate", false);
user_pref("browser.urlbar.mdn.featureGate", false);
user_pref("browser.urlbar.pocket.featureGate", false);
user_pref("browser.urlbar.weather.featureGate", false);

/****************************************************************************
 * SECTION: PESKYFOX & SUTEMI DARK UI ENABLEMENT                            *
 ****************************************************************************/
user_pref("toolkit.legacyUserProfileCustomizations.stylesheets", true);
user_pref("svg.context-properties.content.enabled", true);
user_pref("layout.css.color-mix.enabled", true);
user_pref("ui.systemUsesDarkTheme", 1);
user_pref("layout.css.prefers-color-scheme.content-override", 0);
user_pref("browser.display.background_color.dark", "#0b0d11");
user_pref("browser.aboutConfig.showWarning", false);
user_pref("browser.tabs.firefox-view", false);
user_pref("browser.privatebrowsing.vpnpromourl", "");
user_pref("extensions.getAddons.showPane", false);
user_pref("extensions.htmlaboutaddons.recommendations.enabled", false);
user_pref("browser.shell.checkDefaultBrowser", false);
user_pref("browser.startup.homepage_override.mstone", "ignore");
user_pref("sidebar.revamp", true);
user_pref("full-screen-api.transition-duration.enter", "0 0");
user_pref("full-screen-api.transition-duration.leave", "0 0");
user_pref("full-screen-api.warning.timeout", 0);
user_pref("browser.compactmode.show", true);
