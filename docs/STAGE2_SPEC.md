# Спецификация Этапа 2 (v0.2) — SUTEMI (`docs/STAGE2_SPEC.md`)

Цель сборки: **Mozilla Firefox `162.0.2`** (`zen-browser/surfer`, Windows x64, учёт `~13,9 ГБ` доступной ОЗУ и встроенной **AMD Radeon Graphics** с `2,0 ГБ` выделенной памяти).

---

## 1. Матрица реальных возможностей (честное разделение)

| Функция | Механизм в Firefox 162.0.2 | Статус на Этапе 2 |
| --- | --- | --- |
| Global Privacy Control (GPC) | `privacy.globalprivacycontrol.enabled = true` | **Native pref (готово)** |
| Do Not Track (DNT) | **Удалён в Firefox 135** | **Намеренно исключён** |
| Очистка tracking-параметров (`utm_*`, `fbclid`, `gclid`) | `privacy.query_stripping.enabled` + `.pbmode` | **Native pref (готово)** |
| Bounce Tracking Protection | `privacy.bounceTrackingProtection.mode = 1` | **Native pref (готово)** |
| Referer trimming | `network.http.referer.XOriginTrimmingPolicy = 2` | **Native pref (готово)** |
| WebRTC IP leak (5 режимов) | `media.peerconnection.enabled` / `ice.default_address_only` / `ice.no_host` / `ice.proxy_only` | **Native pref (готово)** |
| Анти-фингерпринтинг языка | `privacy.spoof_english` (`0` по умолчанию, `2` для `en-US`) | **Native pref (готово)** |
| AI Kill Switch | `browser.ml.enable`, `extensions.ml.enabled`, `browser.ml.chat.*`, `browser.ml.linkPreview.enabled`, `browser.tabs.groups.smart.*`, `browser.ml.pageAssist.enabled`, `browser.ml.smartAssist.enabled`, `browser.urlbar.quicksuggest.mlEnabled`, `pdfjs.enableAltText` | **Native pref (готово)** |
| Локальный перевод (opt-in) | `browser.translations.enable` | **Native pref (готово)** |
| Push-уведомления | `dom.push.enabled = false` (в Firefox Mozilla Autopush, **Google FCM нет**) | **Native pref (готово)** |
| Контейнеры вкладок | `privacy.userContext.enabled` + `.ui.enabled` + `configs/containers/presets.json` | **Native pref (готово)** |
| Глобальные разрешения | `media.autoplay.default = 5`, `permissions.default.{geo,desktop-notification,camera,microphone} = 2` | **Native pref (готово)** |
| Прозрачный DoH | `network.trr.mode` (`0` системный по умолчанию) + `network.trr.uri` | **Native pref (готово)** |
| Вертикальные вкладки | `sidebar.revamp = true`, `sidebar.verticalTabs` | **Native pref (готово)** |
| Видео / AMD Radeon iGPU | `media.hardware-video-decoding.enabled = true`, `layers.acceleration.disabled`, `gfx.webrender.all = true`, `gfx.canvas.accelerated.cache-size = 256` | **Native pref (готово)** |
| BFcache и prefetch | `browser.sessionhistory.max_total_viewers = 4`, `network.dns.disablePrefetch`, `network.prefetch-next`, `network.http.speculative-parallel-limit = 0` | **Native pref (готово)** |
| Фильтры контента (cookie, annoyances, Anti-AI, YouTube) | **uBlock Origin** (`configs/ublock/sutemi-presets.json` + `sutemi-custom-filters.txt`) | **uBO-managed (готово)** |
| Блокировка Microsoft Recall (Win11) | Win32 `SetWindowDisplayAffinity(WDA_EXCLUDEFROMCAPTURE)` (`off` / `private` / `always`) | **Спецификация `patches/specs/win11-recall-block.md` (`0007`)** |
| Лимит истории по возрасту (30/90/180 дн.) | `places.history.expiration.max_pages` (база) + привилегированный JS-модуль очистки по `visit_date` | **Гибрид: база готова + JS (`0008`)** |
| Редирект с AMP-страниц | Лёгкий встроенный listener без стороннего расширения | **Запланировано (`0009`)** |
| Шредер сайта (1 клик) | `Services.clearData.deleteDataFromHost(host, true, ...)` | **Требует привилегированного API форка** |
| Sleeping Tabs таймер + Игровой режим | `browser.tabs.unloadOnLowMemory` + `gBrowser.discardBrowser` с защитой форм/загрузок/медиа/WebRTC/pinned | **База pref готова + JS-таймер (`0006`)** |
| Монитор ресурсов | Реальные данные из `about:processes` / `ChromeUtils` (никакой симуляции) | **В UI честно помечено `недоступно` до интеграции в форк** |

---

## 2. Фильтры контента на базе uBlock Origin
- **Никакого самодельного блокировщика.**
- Пользователь сохраняет свободу (`normal_installed`, `default_area: "navbar"`, `private_browsing: true`).
- Пресеты списков (`easylist-cookies`, `ublock-annoyances`, `fanboy-annoyances`, `fanboy-social`) и пользовательские правила (`Anti-AI`, `YouTube Shorts`, `YouTube autodubbed`, `End elements`, `Members-only`, `Playables`) лежат в `configs/ublock/` и копируются одной кнопкой из раздела **«Защита и фильтры контента»** для импорта в *uBlock Origin → Мои фильтры*.
- Реальные счётчики блокировок не симулируются: в автономном UI честно указано открывать панель uBO.

---

## 3. Дизайн настроек (Anime Edition) и кастомный арт
- Левая навигация в духе чистой структуры Brave (11 разделов) на глубоком фоне `#0b0d11`.
- Панорамный **eye-slice** баннер в шапке разделов *Внешний вид и баннеры*, *Защита и фильтры контента*, *Конфиденциальность и безопасность*.
- Встроенный редактор слотов (`New Tab`, `Шапка настроек`, `Панель приватности`, `Заставка`): поворот `90°`, фокус `X/Y`, масштаб, Ч/Б-фильтр, затемнение, размытие, виньетка + автоматическое масштабирование и сжатие в **WebP** через `<canvas>` под лимиты VRAM/RAM (`2 ГБ` shared iGPU).
- **Юридическая чистота:** в репозиторий не включено ни одного чужого изображения или файла с вотермарками (включая присланный пример `@DEADSWQX`). Используются только оригинальные SVG-плейсхолдеры и локальный загрузчик.

---

## 4. Что проверено здесь vs только в Firefox / CI / Windows 11
- **Проверено в Linux-контейнере:** `scripts/verify-repo.mjs` (GPC, отсутствие DNT, AI Kill Switch, `query_stripping`, WebRTC, Push, uBO-пресеты, отсутствие вотермарков/чужих брендов/CDN), `node --test` для `browser/newtab/core.test.mjs` и `browser/settings/model.test.mjs`, синтаксис JS-модулей, рендер и интерактив `browser/settings/index.html` в headless Chromium (переключение разделов, баннер, поиск по фильтрам, исключения, редактор арта, предупреждение Recall, экспорт `user.js`).
- **Проверяется ТОЛЬКО в живом Firefox `162.0.2` / GitHub Actions / Windows 11:** фактическое действие всех prefs в Gecko, компиляция Win32-патча `0007-win11-recall-block`, реальные счётчики uBO и `about:processes`, выгрузка вкладок с формами/видео, аппаратное декодирование на AMD Radeon iGPU.
