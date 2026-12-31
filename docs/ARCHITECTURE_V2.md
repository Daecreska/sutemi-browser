# SUTEMI Browser — Архитектура V2 (`sutemi-features/` и 4-уровневая дисциплина изменений)

**База:** Mozilla Firefox **`162.0.2`** (Gecko, MPL-2.0) — с профилем через `surfer.json` и воспроизводимой Windows-сборкой через MozillaBuild (`archive.mozilla.org` + `SHA256SUMS`).
**Целевая конфигурация:** Windows 10/11 x64, **13,9 ГБ доступной ОЗУ**, **2,0 ГБ shared AMD Radeon Graphics iGPU**, SSD, интерфейс на русском языке.

---

## 1. Инженерные принципы, закреплённые по 5 эталонным браузерам

Без копирования чужих брендов, крипто-функций, кошельков, встроенных VPN и несвободных ассетов:

### 1.1. От `Floorp-Projects/Floorp` (v12, MPL-2.0)
- Весь собственный функционал браузера изолируется в отдельном слое **`sutemi-features/`** (чистые ES-модули `.sys.mjs` с JSDoc-типами, нулевой обязательный runtime-балласт).
- Взаимодействие с Gecko идёт только через тонкий адаптер (`gBrowser`, `Services`, `ContextualIdentityService`, `ChromeUtils`, `nsIClearDataService`, `PlacesUtils`).
- Готовность к бесплатной подписи open-source `.exe` через **SignPath Foundation / Certum** — подробности в `docs/SIGNING_AND_RELEASES.md`.

### 1.2. От `brave/brave-core` (MPL-2.0) — 4-уровневая иерархия изменений
Чтобы обновление безопасности Firefox занимало часы, а не недели, каждое изменение обязано находиться на **максимально высоком (минимально инвазивном)** уровне:

1. **Уровень 1 — Собственный каталог `sutemi-features/` и `browser/shared/`**
   Новые модули (`SutemiBootstrap.sys.mjs`, `SutemiSearchAi.sys.mjs`, `SutemiEphemeral.sys.mjs`, `SutemiSleepingTabs.sys.mjs`, `SutemiWebPanels.sys.mjs`, `SutemiPackManager.sys.mjs`) и чистая тестируемая логика без правок upstream-кода Gecko.
2. **Уровень 2 — Переопределение и регистрация ресурсов**
   `resource://sutemi/...`, `configs/policies/policies.json` (`SearchEngines`, `AIControls`, `ExtensionSettings`), `configs/prefs/sutemi-defaults.js` через `sutemi.cfg` (`defaultPref()`), `configs/ublock/`, `configs/containers/presets.json`.
3. **Уровень 3 — Наследование, обёртки и слушатели штатных API Gecko**
   Слушатели `browser-delayed-startup-finished`, `http-on-modify-request`, `TabClose`, `quit-application-granted`, вызовы `gBrowser.discardBrowser`, `ContextualIdentityService`, `Services.clearData`, `PlacesUtils.history.remove`.
4. **Уровень 4 — Минимальный `.patch` в upstream-дерево Firefox**
   Применяется **только**, если уровни 1–3 технически невозможны (например, Win32 `SetWindowDisplayAffinity(WDA_EXCLUDEFROMCAPTURE)` в `widget/windows/nsWindow.cpp`), с обязательным обоснованием причины и статуса в `patches/series.json`.

### 1.3. От `zen-browser/desktop` (MPL-2.0)
- Ориентация на `surfer`-метаданные (`surfer.json`), компактный тёмный хром, **Split View** (2 вкладки рядом без потери второй вкладки при закрытии), пространства/контейнеры (**Workspaces**).
- Одноразовое извлечение приглушённого акцентного цвета через `32×32 <canvas>` при импорте персонажа/обоев (`0%` фоновой нагрузки).
- Согласованность тёмной темы сайтов через `layout.css.prefers-color-scheme.content-override = 0` и `ui.systemUsesDarkTheme = 1`.

### 1.4. От `imputnet/helium` (GPL-3.0 / BSD-3-Clause)
- Жёсткое разделение исходного кода и тяжёлых/несвободных медиа-ассетов: **ноль** чужих иллюстраций, вотермарков и брендов (`ARKION`, `@arkion_xleb`, `@DEADSWQX`) в репозитории. Все персонажи вынесены в локальные пользовательские архивы **`.sutemi-pack`** (`docs/SUTEMI_PACK_SPEC.md`).
- Радикальная честность интерфейса и **ноль встроенного мусора**: никаких криптокошельков, наград, спонсорских плиток, встроенных VPN и рекламных рекомендаций.
- **Ускорение Windows-сборок:** GitHub-hosted `windows-latest` (4 vCPU / 16 ГБ ОЗУ) поддерживается по умолчанию; для командных/личных сборок допускается подключение self-hosted раннеров или внешних ephemeral Windows-раннеров с `sccache` без платной жёсткой привязки в workflow.

### 1.5. От `mullvad/mullvad-browser` (MPL-2.0)
- Политика **«никаких недоказанных обещаний приватности»**: каждое утверждение подтверждается реальным кодом или автоматической проверкой в `scripts/verify-repo.mjs` и `node --test`.
- Публично задокументированные ограничения: облачный Google «Режим ИИ» (`udm=50`) отправляет текст запроса на серверы Google; эфемерные комнаты очищают локальные следы через `SutemiEphemeral.sys.mjs`, а для абсолютного нуля записей с первой миллисекунды предусмотрен fallback в нативное приватное окно Firefox (`private_browsing`).
- Процесс GPG/SSH-подписанных тегов, `SHA256SUMS.txt` и подписанных `.mar` описан в `docs/SIGNING_AND_RELEASES.md`.

---

## 2. Осознанно отвергнутые варианты базы (на конец 2026 года)

- **Ladybird / Servo:** не готовы как повседневный Windows-браузер для современного веб-стека (DRM, WebRTC, uBlock Origin, полный Google Search/YouTube, стабильность под 13,9 ГБ ОЗУ).
- **Electron / WebView2-обёртка / React-SPA вместо браузера:** корневые файлы шаблона (`src/`, `index.html`, `vite.config.ts`) не являются браузером и не участвуют в сборке Firefox или Tauri-установщика.
- **Агрессивный `RFP` / дефолт `LibreWolf`:** включение `privacy.resistFingerprinting = true` по умолчанию ломает `prefers-color-scheme: dark` (отдаёт светлый Google), портит DPR, часовой пояс и вызывает постоянные капчи. В SUTEMI вместо него используется модульный **FPP** (`privacy.fingerprintingProtection = true`, `privacy.fingerprintingProtection.pbmode = true`) с точным override `-CSSPrefersColorScheme,-FrameRate,-JSDateTimeUTC,-CanvasRandomization`.

---

## 3. Единая архитектура `sutemi-features/`

```text
sutemi-features/
├── SutemiBootstrap.sys.mjs      # Единая точка входа (browser-delayed-startup-finished)
├── SutemiSearchAi.sys.mjs       # Очистка Google Search, udm=2/50, Game Mode / Clean Clipboard bridge
├── SutemiEphemeral.sys.mjs      # Эфемерные комнаты (userContextId, Places/clearData, PB fallback)
├── SutemiSleepingTabs.sys.mjs   # Таймер выгрузки вкладок, группы/воркспейсы, heap-minimize
├── SutemiWebPanels.sys.mjs      # Плавающие Web-панели (lazy create + auto-suspend) и Split View
└── SutemiPackManager.sys.mjs    # Безопасный менеджер локальных .sutemi-pack (без JS/HTML)
```

Чистая (zero-DOM) логика, тестируемая через `node --test`, живёт в `browser/shared/`:
- `browser/shared/search-ai.mjs` + `search-ai.test.mjs`
- `browser/shared/web-panels.mjs` + `web-panels.test.mjs`
- `browser/shared/ephemeral.mjs` + `ephemeral.test.mjs`
- `browser/shared/sutemi-pack.mjs` + `sutemi-pack.test.mjs`
- `browser/shared/character-packs.mjs` + `character-packs.test.mjs`
- `browser/shared/state.mjs` + `state.test.mjs`

Старые пути `browser/modules/SutemiSearchAi.sys.mjs` и `browser/modules/SutemiSleepingTabs.sys.mjs` сохранены как тонкие совместимые ре-экспорты на `sutemi-features/` (или перенаправляются через `resource://sutemi/features/`), чтобы существующие ссылки и проверки оставались целостными.

---

## 4. Статус проверки `resource://sutemi/` и безопасности AutoConfig

В Firefox `162.0.2` при запуске через `defaults/pref/autoconfig.js`:
- Первая строка `sutemi.cfg` **обязательно** начинается с `//` (парсер AutoConfig пропускает первую строку).
- Все пользовательские настройки пишутся только через **`defaultPref(...)`** (никогда `pref(...)` / `lockPref(...)`), чтобы выбор темы, ОЗУ, языка и ИИ сохранялся между перезапусками.
- **`general.config.sandbox_enabled = false`** требуется только тогда, когда bootstrap выполняется из `sutemi.cfg` для доступа к `Services`, `ChromeUtils` и `nsIResProtocolHandler`. Граница доверия равна правам записи в `<install_dir>\sutemi.exe`. При будущем переходе на полную staging-регистрацию через `chrome.manifest` / `moz.build` внутри `omni.ja` sandbox сможет оставаться включённым (`true`).
