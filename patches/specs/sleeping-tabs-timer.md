# Spec `0006-sleeping-tabs-timer` (Firefox 162.0.2)

## Цель
Снизить потребление ОЗУ на Windows 11 (~13,9 ГБ доступной RAM + 2,0 ГБ shared AMD Radeon iGPU) за счёт контролируемой выгрузки неактивных вкладок поверх нативного `gBrowser.discardBrowser`.

## Как загружается на старте
- `build-windows.yml` копирует `browser/modules/SutemiSleepingTabs.sys.mjs` в `<appdir>\sutemi-ui\modules\`.
- `configs/autoconfig/sutemi-bootstrap.js` (встроенный в `sutemi.cfg` при `general.config.sandbox_enabled = false`) регистрирует `resource://sutemi/` → `<GreD>/sutemi-ui/`, импортирует модуль через `ChromeUtils.importESModule("resource://sutemi/modules/SutemiSleepingTabs.sys.mjs")` и вызывает `SutemiSleepingTabs.start(win)` для каждого окна `navigator:browser` (отдельный таймер в `WeakMap` на каждое окно с очисткой по `unload`).

## Реализация (`browser/modules/SutemiSleepingTabs.sys.mjs`)
- **Период проверки:** каждые 30 секунд.
- **Таймеры простоя (`sutemi.sleepingTabs.idleMinutes`):**
  - `balanced`: `15` минут (`browser.low_commit_space_threshold_mb = 1536`)
  - `memory-saver` (по умолчанию): `5` минут (`browser.low_commit_space_threshold_mb = 3072`)
  - `ultra-light`: `2` минуты (`browser.low_commit_space_threshold_mb = 4096`)
  - Пользовательский выбор: `0` (Выкл) / `1` / `2` / `5` / `10` / `15` / `30` / `60` минут.
- **Важно про нативные prefs Firefox на Windows 11:**
  - `browser.tabs.min_inactive_duration_before_unload` сам по себе **НЕ** выгружает вкладки при достаточном количестве свободной ОЗУ — активную выгрузку по таймеру выполняет именно запущенный `SutemiSleepingTabs.sys.mjs`.
  - `browser.low_commit_space_threshold_percent` — **Linux-only** (на Windows 11 игнорируется; Windows использует только `browser.low_commit_space_threshold_mb`).
- **Инварианты безопасности (вкладка НЕ выгружается):**
  - активная вкладка (`tab.selected`),
  - уже выгруженная вкладка (`discarded` / `pending`),
  - вкладка со звуком или видео (`tab.soundPlaying`),
  - Picture-in-Picture (`tab.hasAttribute("pictureinpicture")`),
  - активный WebRTC (звонок / камера / микрофон / шаринг экрана: `tab.hasAttribute("sharing")`),
  - несохранённые данные форм (`_dirtyTabs`),
  - закреплённая вкладка (`tab.pinned`, если `sutemi.sleepingTabs.allowPinnedUnload !== true`),
  - внутренние страницы `about:`, `chrome:`, `moz-extension:`,
  - домены из пользовательского белого списка `sutemi.sleepingTabs.whitelist`.
- **Действия пользователя:**
  - `unloadAllBackgroundTabs(win)` — мгновенно выгружает все незащищённые фоновые вкладки и возвращает **точное** число выгруженных вкладок.
  - `minimizeMemoryNow()` — вызывает `Services.obs.notifyObservers(null, "memory-pressure", "heap-minimize")` и `nsIMemoryReporterManager.minimizeMemoryUsage`.

## Подтверждённое отсутствие устаревших prefs
- `browser.tabs.remote.warmup.enabled` отсутствует в современном `mozilla-central` и намеренно не используется.
- `javascript.options.mem.high_water_mark` не занижается (вызывает рывки GC в Google Docs и YouTube).
