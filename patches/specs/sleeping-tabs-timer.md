# Spec `0006-sleeping-tabs-timer` (Firefox 162.0.2)

## Цель
Снизить потребление ОЗУ на Windows 11 (~13,9 ГБ доступной RAM + 2,0 ГБ shared AMD Radeon iGPU) за счёт контролируемой выгрузки неактивных вкладок поверх нативного `gBrowser.discardBrowser`.

## Реализация (`browser/modules/SutemiSleepingTabs.sys.mjs`)
- **Период проверки:** каждые 30 секунд.
- **Таймеры простоя (`sutemi.sleepingTabs.idleMinutes`):**
  - `balanced`: `15` минут
  - `memory-saver` (по умолчанию): `5` минут
  - `ultra-light`: `2` минуты
  - Пользовательский выбор: `0` (Выкл) / `1` / `2` / `5` / `10` / `15` / `30` / `60` минут.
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
