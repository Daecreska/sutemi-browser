/* SUTEMI — Compile-time default preferences (defaults/pref/sutemi-defaults.js)
 * Verified target: Mozilla Firefox 162.0.2 (MPL-2.0)
 * Applies Privacy by Default, AI Kill Switch, and balanced RAM/AMD Radeon iGPU tuning.
 * Dead preferences (e.g. privacy.donottrackheader.enabled, removed in Firefox 135) are omitted.
 */

// Enable userChrome.css / userContent.css for unified Dark Monochrome chrome
pref("toolkit.legacyUserProfileCustomizations.stylesheets", true);
pref("svg.context-properties.content.enabled", true);
pref("layout.css.color-mix.enabled", true);

// Homepage / New Tab integration note:
// Firefox ignores legacy `browser.newtab.url`. In the compiled fork, browser/newtab/
// is integrated via patch `0005-sutemi-newtab-entry`. For dev-profile testing, open
// `file:///.../sutemi-newtab/index.html` or set `browser.startup.homepage`.

// Disable all Mozilla telemetry, studies, experiments, and health reporting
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
pref("toolkit.telemetry.coverage.opt-out", true);
pref("toolkit.coverage.opt-out", true);
pref("toolkit.coverage.endpoint.base", "");
pref("browser.newtabpage.activity-stream.feeds.telemetry", false);
pref("browser.newtabpage.activity-stream.telemetry", false);
pref("browser.ping-centre.telemetry", false);
pref("app.shield.optoutstudies.enabled", false);
pref("app.normandy.enabled", false);
pref("app.normandy.api_url", "");
pref("breakpad.reportURL", "");
pref("browser.tabs.crashReporting.sendReport", false);
pref("browser.crashReports.unsubmittedCheck.autoSubmit2", false);

// Disable Pocket, sponsored tiles, tips, and recommendations
pref("extensions.pocket.enabled", false);
pref("browser.newtabpage.activity-stream.feeds.section.topstories", false);
pref("browser.newtabpage.activity-stream.feeds.snippets", false);
pref("browser.newtabpage.activity-stream.showSponsored", false);
pref("browser.newtabpage.activity-stream.showSponsoredTopSites", false);
pref("browser.newtabpage.activity-stream.section.highlights.includePocket", false);
pref("browser.newtabpage.activity-stream.discoverystream.enabled", false);
pref("browser.discovery.enabled", false);
pref("browser.urlbar.suggest.quicksuggest.nonsponsored", false);
pref("browser.urlbar.suggest.quicksuggest.sponsored", false);
pref("browser.urlbar.trending.featureGate", false);

// AI Controls (Firefox 162.0.2) — OFF by default ("blocked"), NOT locked.
// Users can re-enable any feature from SUTEMI Settings or Firefox AI Controls.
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
pref("browser.ml.smartAssist.enabled", false);
pref("browser.urlbar.quicksuggest.mlEnabled", false);
pref("pdfjs.enableAltText", false);

// Privacy & Security (GPC instead of removed Do Not Track)
pref("privacy.globalprivacycontrol.enabled", true);
pref("dom.security.https_only_mode", true);
pref("dom.security.https_only_mode_ever_enabled", true);
pref("browser.contentblocking.category", "strict");
pref("network.cookie.cookieBehavior", 5); // Total Cookie Protection (dFPI)
pref("privacy.bounceTrackingProtection.mode", 1); // Purge bounce-tracker state
pref("privacy.query_stripping.enabled", true);
pref("privacy.query_stripping.enabled.pbmode", true);
pref("network.http.referer.XOriginTrimmingPolicy", 2);
pref("network.trr.mode", 0); // System DNS by default — transparent DoH opt-in
pref("privacy.trackingprotection.enabled", true);
pref("privacy.trackingprotection.socialtracking.enabled", true);
pref("privacy.trackingprotection.cryptomining.enabled", true);
pref("privacy.trackingprotection.fingerprinting.enabled", true);

// WebRTC IP leak protection (keep calls working while limiting local host leak)
pref("media.peerconnection.ice.default_address_only", true);
pref("media.peerconnection.ice.proxy_only_if_behind_proxy", true);

// Language anti-fingerprinting (0 = keep user language; 2 = spoof en-US)
pref("privacy.spoof_english", 0);

// Push notifications disabled by default (Firefox uses Mozilla Autopush, NOT Google FCM)
pref("dom.push.enabled", false);

// Firefox Multi-Account Containers enabled natively
pref("privacy.userContext.enabled", true);
pref("privacy.userContext.ui.enabled", true);

// Global permissions hygiene
pref("media.autoplay.default", 5); // Block audio + video autoplay
pref("permissions.default.geo", 2);
pref("permissions.default.desktop-notification", 2);
pref("permissions.default.camera", 2);
pref("permissions.default.microphone", 2);

// Downloads safety (local control, no silent auto-launch)
pref("browser.download.useDownloadDir", false);
pref("browser.download.always_ask_before_handling_new_types", true);
pref("browser.download.manager.addToRecentDocs", false);

// History retention baseline (page-count limit; 30/90/180-day age purge requires Stage 2 JS module)
pref("places.history.expiration.max_pages", 40000);

// Performance & Memory Saver (tuned for ~13.9 GB usable RAM + AMD Radeon iGPU)
pref("browser.tabs.unloadOnLowMemory", true);
pref("browser.tabs.min_inactive_duration_before_unload", 300000); // 5 min balanced
pref("browser.sessionhistory.max_total_viewers", 4); // Balanced BFcache
pref("network.dns.disablePrefetch", true);
pref("network.dns.disablePrefetchFromHTTPS", true);
pref("network.prefetch-next", false);
pref("network.http.speculative-parallel-limit", 0);
pref("media.hardware-video-decoding.enabled", true); // AMD Radeon iGPU hardware decode
pref("gfx.webrender.all", true);

// Theme & vertical tabs readiness
pref("ui.systemUsesDarkTheme", 1);
pref("layout.css.prefers-color-scheme.content-override", 0);
pref("sidebar.revamp", true);
