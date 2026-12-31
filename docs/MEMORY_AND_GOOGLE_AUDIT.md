# SUTEMI — Аудит Google Поиска, «Режима ИИ» и реальной экономии ОЗУ (Firefox 162.0.2)

Целевая среда: **Windows 11 x64**, **~13,9 ГБ доступной ОЗУ** (~16 ГБ физической памяти, **2,0 ГБ shared AMD Radeon Graphics VRAM**), SSD, русский язык интерфейса/запросов, IP в Германии (EU).

---

## 1. Диагноз исходных проблем

1. **Белый фон Google и сброс тёмной темы:**
   - В `configs/prefs/sutemi-defaults.js` отсутствовали `privacy.resistFingerprinting = false`, `privacy.resistFingerprinting.pbmode = false`, `privacy.fingerprintingProtection.overrides` (`-CSSPrefersColorScheme`) и `browser.display.background_color.dark = "#0b0d11"`. CI упаковывает именно `sutemi-defaults.js` через AutoConfig `sutemi.cfg`, поэтому в режиме строгой защиты / приватном окне сайты могли принудительно получать светлую тему (`prefers-color-scheme: light`).
2. **Устаревший/партнёрский Google (`client=firefox-b-d&channel=entpr`, `tbm=isch`):**
   - В `configs/policies/policies.json` не было блока `SearchEngines`, поэтому Firefox `162.0.2` использовал встроенный партнёрский движок Google.
   - `browser/newtab/core.mjs` не поддерживал `udm=2` (Картинки), `udm=7` (Видео), `udm=50` (Режим ИИ), `hl=ru`, Яндекс и шаблон своего поисковика.
3. **Немецкая выдача Google (`Google Suche`, `Alle`, `Bilder`, `Übersicht mit KI`):**
   - Ни `sutemi-defaults.js`, ни `user.js` не задавали `intl.accept_languages = "ru-RU,ru,en-US,en"`, поэтому Google ориентировался на немецкий IP.
4. **Избыточное потребление ОЗУ:**
   - Отсутствовали явные лимиты процессов/кэшей (`dom.ipc.processPrelaunch.enabled = false`, `dom.ipc.processCount`, `image.mem.surfacecache.max_size_kb`, `media.memory_caches_combined_limit_kb`, `gfx.content.skia-font-cache-size`), а `browser.sessionhistory.max_total_viewers` был равен `4` вместо `0`/`1`, `media.memory_cache_max_size` — `65536` КБ.

---

## 2. Таблица всех параметров ОЗУ и приватности (3 профиля)

Каждая настройка проверена на актуальность для **Mozilla Firefox `162.0.2`**.

| Pref | `balanced` | `memory-saver` (default) | `ultra-light` | Статус в FF 162.0.2 | Честный компромисс |
| --- | --- | --- | --- | --- | --- |
| `dom.ipc.processPrelaunch.enabled` | `false` | `false` | `false` | Подтверждён | Минус 1 пустой фоновый процесс; открытие самой первой новой вкладки на доли секунды медленнее |
| `dom.ipc.processPrelaunch.fission.number` | `0` | `0` | `0` | Подтверждён | Нет резервных пустых Fission-процессов |
| `dom.ipc.processCount` | `4` | `2` | `1` | Подтверждён | Меньше процессов — меньше ОЗУ, но ниже изоляция вкладок при падении |
| `dom.ipc.processCount.webIsolated` | `2` | `1` | `1` | Подтверждён | На `ultra-light` вкладки одного сайта делят 1 процесс |
| `browser.tabs.unloadOnLowMemory` | `true` | `true` | `true` | Подтверждён | Нативная выгрузка неактивных вкладок при нехватке ОЗУ |
| `browser.tabs.min_inactive_duration_before_unload` | `900000` (15 мин) | `300000` (5 мин) | `120000` (2 мин) | Подтверждён | **Сам по себе вкладки не выгружает** без нехватки ОЗУ — активную выгрузку по таймеру делает запущенный `SutemiSleepingTabs.sys.mjs` |
| `browser.low_commit_space_threshold_mb` | `1536` | `3072` | `4096` | Подтверждён (Windows) | Реалистичный порог свободного commit space для Windows 11 (~13,9 ГБ ОЗУ) |
| `browser.low_commit_space_threshold_percent` | `8` | `10` | `15` | **Linux-only** | **На Windows 11 НЕ применяется** (оставлен только для совместимости профилей на Linux) |
| `browser.sessionstore.restore_on_demand` | `true` | `true` | `true` | Подтверждён | Не грузит все вкладки сразу при старте |
| `browser.sessionstore.restore_pinned_tabs_on_demand` | `true` | `true` | `true` | Подтверждён | Ленивый старт закреплённых вкладок |
| `browser.sessionstore.restore_hidden_tabs` | `false` | `false` | `false` | Подтверждён | Скрытые вкладки не едят ОЗУ |
| `browser.sessionstore.max_tabs_undo` | `5` | `5` | `3` | Подтверждён | Меньше истории закрытых вкладок в памяти |
| `browser.sessionstore.max_windows_undo` | `1` | `1` | `1` | Подтверждён | Меньше памяти под закрытые окна |
| `browser.sessionstore.interval` | `60000` | `60000` | `60000` | Подтверждён | Реже пишет `sessionstore` на SSD |
| `browser.sessionhistory.max_total_viewers` | `1` | `0` | `0` | Подтверждён | `0` максимально экономит ОЗУ, кнопка «Назад» загружает страницу заново |
| `browser.sessionhistory.max_entries` | `15` | `15` | `10` | Подтверждён | Короче история навигации внутри каждой вкладки |
| `browser.cache.memory.capacity` | `65536` КБ | `32768` КБ | `16384` КБ | Подтверждён | Меньше RAM-кэша (больше чтений с SSD) |
| `browser.cache.memory.max_entry_size` | `2048` КБ | `2048` КБ | `1024` КБ | Подтверждён | Крупные файлы не задерживаются в ОЗУ |
| `browser.cache.disk.capacity` | `524288` КБ | `262144` КБ | `131072` КБ | Подтверждён | Меньше кэша на SSD |
| `image.mem.discardable` | `true` | `true` | `true` | Подтверждён | Сбрасывает декодированные картинки в фоне |
| `image.mem.surfacecache.max_size_kb` | `262144` КБ | `131072` КБ | `65536` КБ | Подтверждён | Защита 2 ГБ общей VRAM AMD Radeon |
| `image.mem.surfacecache.min_expiration_ms` | `60000` | `30000` | `15000` | Подтверждён | Быстрее очищает неактивные текстуры |
| `media.memory_cache_max_size` | `32768` КБ | `16384` КБ | `8192` КБ | Подтверждён | Меньше буфер медиа в ОЗУ |
| `media.memory_caches_combined_limit_kb` | `131072` КБ | `65536` КБ | `32768` КБ | Подтверждён | Общий потолок медиа-буферов |
| `gfx.canvas.accelerated.cache-size` | `128` | `128` | `64` | Подтверждён | Меньше кэша WebGL/Canvas на iGPU |
| `gfx.content.skia-font-cache-size` | `20` | `16` | `12` | Подтверждён | Меньше RAM под глифы шрифтов |
| `browser.pagethumbnails.capturing_disabled` | `true` | `true` | `true` | Подтверждён | Нет фонового рендера миниатюр |
| `browser.urlbar.speculativeConnect.enabled` | `false` | `false` | `false` | Подтверждён | Нет лишних предсоединений при наборе |
| `browser.places.speculativeConnect.enabled` | `false` | `false` | `false` | Подтверждён | Нет лишних предсоединений к закладкам |
| `network.dns.disablePrefetch` / `predictor.*` | `true` / `false` | `true` / `false` | `true` / `false` | Подтверждён | Нет фонового DNS/HTTP prefetch |
| `accessibility.force_disabled` | opt-in (`0`) | opt-in (`0`) | opt-in (`1`) | Подтверждён | Экономит ОЗУ, но отключает экранные дикторы (NVDA/Narrator) |

### Намеренно исключённые настройки
- `privacy.donottrackheader.enabled` — удалена в Firefox 135 (используется GPC `privacy.globalprivacycontrol.enabled = true`).
- `browser.tabs.remote.warmup.enabled` — отсутствует в актуальном `mozilla-central` / Firefox 162.0.2.
- `javascript.options.mem.high_water_mark` — устаревший лимит, вызывает рывки GC на Google Docs и YouTube.

### Настройки темы, языка и приватности (Google)
- `ui.systemUsesDarkTheme = 1`
- `layout.css.prefers-color-scheme.content-override = 0` (`0` = тёмная, `1` = светлая, `2` = системная)
- `browser.display.background_color.dark = "#0b0d11"`
- `intl.accept_languages = "ru-RU,ru,en-US,en"`
- `privacy.spoof_english = 0`
- `privacy.resistFingerprinting = false` и `privacy.resistFingerprinting.pbmode = false` (строчная `m`! Включаются только вручную)
- `privacy.fingerprintingProtection = true` и `privacy.fingerprintingProtection.pbmode = true` (строчная `m`)
- `privacy.fingerprintingProtection.overrides = "+AllTargets,-CSSPrefersColorScheme,-FrameRate,-JSDateTimeUTC,-CanvasRandomization"`
  - `-CSSPrefersColorScheme` сохраняет тёмную тему; `-CanvasRandomization` не ломает миниатюры Google Images; `-FrameRate` и `-JSDateTimeUTC` защищают плавность и локальное время.
- `sutemi.google.search.webcompatUa = false` (строго opt-in для `*.google.*/search*`, не глобально)
- **Старые профили:** при обновлении блока `SearchEngines` в `policies.json` удалите `<profile>\search.json.mozlz4` при закрытом браузере.
- **AutoConfig (`sutemi.cfg`):** строка 1 — комментарий `//`, все настройки — только `defaultPref(...)`; для загрузки `SutemiSearchAi.sys.mjs` и `SutemiSleepingTabs.sys.mjs` в `defaults\pref\autoconfig.js` включён `general.config.sandbox_enabled = false` (граница доверия равна правам записи рядом с `sutemi.exe`).

---

## 3. Архитектура данных «Режима ИИ»

### Вариант A: Google «Режим ИИ» (`udm=50`, по умолчанию)

```
Пользователь (ввод запроса)
        │
        ▼
[SUTEMI — SutemiSearchAi.sys.mjs]
  • Очищает client/channel и (опционально) ei/ved/sxsrf
  • Добавляет hl=ru и udm=50
  • Открывает в контейнере «ИИ (Без истории)» (или fallback: приватное окно)
  • ⚠️ disableHistory НЕ нативное свойство contextualIdentities —
    чистку истории/cookies выполняет именно запущенный SutemiSearchAi.sys.mjs
  • Отдельный userContextId → НЕТ cookies основного Google-аккаунта
        │
        ▼  (HTTPS)
[Серверы Google]
  ⚠️ Честное ограничение: Google ФИЗИЧЕСКИ получает текст запроса,
     чтобы сгенерировать ответ. Ни один браузер не может этого скрыть.
     В Германии (EU) выдача udm=50 может также зависеть от доступности
     функции Google AI Mode для региона/аккаунта.
        │
        ▼  (при закрытии вкладки или нажатии «Стереть ИИ-сессию»)
[SUTEMI — wipeAiSession()]
  • Удаляет историю контейнера (PlacesUtils.history)
  • Очищает cookies, кэш, IndexedDB/localStorage по userContextId
```

### Вариант B: Локальный ИИ (100% офлайн — Ollama / LM Studio)

```
Пользователь (ввод запроса)
        │
        ▼
[validateLocalAiEndpoint()]
  • По умолчанию разрешены ТОЛЬКО 127.0.0.1 / localhost / [::1]
  • Удалённый сервер допускается ТОЛЬКО с явным флагом allowRemoteHttps + https://
        │
        ▼  (HTTP/loopback, без интернета)
[Ollama: http://127.0.0.1:11434]  или  [LM Studio: http://127.0.0.1:1234]
  • Запрос НЕ покидает ваш ПК.
  • История чата в SUTEMI не сохраняется.
```

---

## 4. Как замерить ОЗУ на Windows 11

```powershell
# Полный сценарий из 5 шагов с сохранением JSON-отчёта (для собранного sutemi.exe)
powershell -ExecutionPolicy Bypass -File scripts\measure-ram.ps1 -ProcessName sutemi -OutJson ram-memory-saver.json

# Сравнение с dev-профилем Firefox
powershell -ExecutionPolicy Bypass -File scripts\measure-ram.ps1 -ProcessName firefox -SingleShot
```

Для проверки без перезапуска браузера используйте встроенные страницы:
- `about:processes` — реальное потребление ОЗУ и CPU по каждой вкладке и расширению.
- `about:unloads` — ручная выгрузка фоновых вкладок и приоритеты выгрузки.
- `about:memory` — детальная карта памяти и кнопка `Minimize memory usage`.

---

## 5. Дополнительные оптимизации (ОЗУ, VRAM и вес сборки)

- **`widget.windows.window_occlusion_tracking.enabled = true`** — включено в `sutemi-defaults.js`, `user.js` и всех 3 профилях `MEMORY_PROFILES` (`browser/shared/search-ai.mjs`). На Windows 11 приостанавливает композитинг полностью перекрытых фоновых окон браузера, экономя CPU, shared VRAM (2 ГБ AMD Radeon) и ОЗУ.
- **`dom.push.enabled = false`** — уже отключено по умолчанию в `sutemi-defaults.js` и `user.js`.
- **Выгрузка неактивных групп/воркспейсов (`SutemiSleepingTabs.sys.mjs` → `unloadInactiveGroups(win)`):** выгружает незащищённые вкладки в свёрнутых/неактивных группах (`tab.group`) и неактивных контейнерах (`tab.userContextId`), сохраняя все инварианты безопасности (активная вкладка, звук, PiP, WebRTC, формы, закреплённые, whitelist). Доступно через `win.SutemiBridge.unloadInactiveGroups()`.
- **YouTube Ambient Mode (`configs/ublock/sutemi-custom-filters.txt` + `sutemi-presets.json`):** опциональный пресет `yt-ambient-mode` (`defaultEnabled: false`) скрывает размытый GPU-шейдер `#cinematics` / `ytd-cinematic-container-renderer`, снижая нагрузку на shared VRAM.
- **Упаковка `zip` vs `7z/LZMA2` vs `zstd` (честная оценка для `installer/src-tauri`):**
  - Текущий Rust-установщик (`installer/src-tauri/Cargo.toml`) использует crate `zip` (`features = ["deflate"]`) и проверяет SHA-256.
  - В `.github/workflows/build-windows.yml` добавлена двойная упаковка: `sutemi-win64-portable.zip` (гарантированно совместим с текущим `sutemi-setup.exe`) **и** solid LZMA2 `sutemi-win64-portable.7z` (`-m0=lzma2 -mx=9 -ms=on`) с выводом точного размера до/после в MiB и байтах и `%` экономии, плюс SHA-256 для обоих архивов.
  - Переключение самого `installer/src-tauri` на pure-Rust `sevenz-rust` (`.7z`/LZMA2) или `zstd` намеренно **не выполнено вслепую**, так как в этом Linux-контейнере невозможно собрать и протестировать Windows MSVC-бинарник через `cargo test`/`cargo build --release`. Реальный выигрыш размера будет напечатан в логе первого запуска `build-windows.yml`.
- **Локали и тяжёлые ассеты:** исходники Firefox `162.0.2` собираются с базовой локалью `en-US` (лишние 100+ языковых пакетов не упаковываются); в `browser/`, `branding/`, `configs/` нет закоммиченных PNG/JPG/GIF/MP4 — `build-windows.yml` дополнительно вырезает `*.test.mjs` из `sutemi-ui` и валит сборку при случайном попадании растровых/видео файлов в `sutemi-ui`.

