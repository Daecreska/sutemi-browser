# SUTEMI — Передача проекта (Handoff, Этапы 0–5)

**База браузера:** Mozilla Firefox **`162.0.2`** (Gecko, MPL-2.0) через MozillaBuild CI (`archive.mozilla.org` + SHA-256).
**Версия интерфейса:** **`0.5.0`** (Windows 10/11 x64).
**Целевой ПК:** Windows 11 x64, ~13,9 ГБ доступной ОЗУ (~16 ГБ физ., 2,0 ГБ shared AMD Radeon Graphics VRAM), SSD, русский язык, IP в Германии (EU).

## 1. Что готово по этапам

| Этап | Содержание | Статус |
| --- | --- | --- |
| **Этап 0** | Аудит референсов, архитектура, дорожная карта (`docs/REFERENCES_AUDIT.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`) | Готово |
| **Этап 1 (v0.1)** | `surfer.json` (`162.0.2`), `configs/common\|windows/mozconfig`, `policies.json` (uBlock Origin + `private_browsing: true`), `sutemi-defaults.js`, `user.js`, брендинг `branding/sutemi/`, CI `build-windows.yml` | Готово |
| **Этап 2 (v0.2)** | Настройки в стиле Brave + eye-slice баннеры (`browser/settings/`), `art-editor.mjs`, каталоги uBlock (`configs/ublock/`) и контейнеров (`configs/containers/`), спецификация блокировки Windows 11 Recall (`patches/specs/win11-recall-block.md`) | Готово |
| **Этап 3 (v0.3)** | 4 CSS-темы (`dark`, `anime-night`, `monochrome`, `light`), атмосфера New Tab (звездопад, след за курсором, моргание маскота, заставка `?nosplash=1`), локальные модули (`Ctrl+K`, заметки, «Читать позже», экспорт/импорт JSON), выделенный раздел «ИИ-функции» | Готово |
| **Этап 4 (v0.4)** | `AIControls` (`Value: "available"`, `Locked: false` в `policies.json`, default `"blocked"` в prefs), установщик Windows на Rust + Tauri 2 (`installer/`), страница `sutemi://updates` (`browser/updates/`), шаблоны `.mar` / `update.xml` (`configs/updates/`), CI `build-installer.yml` | Готово (ожидает компиляции на Windows/CI) |
| **Этап 5 (v0.5)** | Фикс современного тёмного Google Поиска (`hl=ru`, `udm=2`, `udm=7`, `udm=50`, без `client=firefox-b-d&channel=entpr`, безопасный FPP вместо жёсткого RFP), «Режим ИИ» с эфемерным контейнером `ИИ (Без истории)` и поддержкой локального Ollama/LM Studio, 3 проверенных профиля ОЗУ (`balanced`, `memory-saver`, `ultra-light`), модуль Sleeping Tabs (`0006-sleeping-tabs-timer`), динамический `resolveTauriIpc()` в установщике, `scripts/measure-ram.ps1`, аудит `docs/MEMORY_AND_GOOGLE_AUDIT.md` | Готово (тесты Node пройдены; сборка Firefox/Tauri требует Windows/CI) |

## 2. Ключевые файлы репозитория

- **Ядро сборки, политики и prefs:** `surfer.json`, `configs/common/mozconfig`, `configs/windows/mozconfig`, `configs/policies/policies.json` (`SearchEngines` + `AIControls` + uBO), `configs/prefs/sutemi-defaults.js`, `configs/prefs/user.js`, `configs/autoconfig/sutemi-bootstrap.js`, `configs/containers/presets.json` (`ai-ephemeral`), `configs/ublock/{sutemi-presets.json,sutemi-custom-filters.txt}`
- **Общая логика и привилегированные модули Firefox 162.0.2:**
  - `browser/shared/{state.mjs,state.test.mjs,search-ai.mjs,search-ai.test.mjs}`
  - `sutemi-features/*.sys.mjs` и `browser/modules/{SutemiSearchAi.sys.mjs,SutemiSleepingTabs.sys.mjs}` (регистрируются в `browser/modules/sutemi/` через `moz.build` и запускаются из `BrowserGlue.sys.mjs` `_onFirstWindowLoaded` при `general.config.sandbox_enabled = true`)
  - `patches/series.json`, `patches/specs/{win11-recall-block.md,google-clean-search-and-ai-mode.md,sleeping-tabs-timer.md}`
- **Интерфейс браузера (нулевые внешние CDN):**
  - `browser/chrome/{tokens.css,userChrome.css,userContent.css}`
  - `browser/newtab/{index.html,styles.css,app.mjs,core.mjs,core.test.mjs,assets/}` (переключатель `Все / Картинки / Видео / Режим ИИ`, WebP-сжатие арта, команды памяти и ИИ в `Ctrl+K`)
  - `browser/gallery/index.html` (CSP-защищённый статичный каркас галереи `.sutemi-pack`)
  - `browser/settings/{index.html,styles.css,app.mjs,model.mjs,model.test.mjs,art-editor.mjs,assets/}` (выделенные разделы «Поиск Google и движки», «ИИ-функции и Режим ИИ», «Память и производительность», предупреждение о `cert_pinning = 2` и SSL-антивирусах)
  - `browser/updates/{index.html,styles.css,app.mjs,model.mjs,model.test.mjs}` (`connect-src 'none'` до включения канала релизов)
- **Установщик Windows (Rust + Tauri 2 / WebView2):**
  - `installer/src-tauri/{Cargo.toml,tauri.conf.json,capabilities/default.json,build.rs,src/install_ops.rs,src/main.rs}`
  - `installer/ui/{index.html,styles.css,app.mjs,assets/mascot-placeholder.svg}` (динамический `resolveTauriIpc()`, magic bytes + WebP-перекодирование)
- **Документация и скрипты:** `SECURITY.md`, `docs/{SECURITY.md,MEMORY_AND_GOOGLE_AUDIT.md,UPDATES_AND_SIGNING.md}`, `scripts/{verify-repo.mjs,security-check.mjs,measure-ram.ps1,setup-dev-profile.ps1,setup-dev-profile.sh}`
- **CI:** `.github/workflows/{ci-verify.yml,ci-privacy-audit.yml,build-windows.yml,build-installer.yml}` (все Actions закреплены по 40-символьному SHA, `permissions: contents: read`, отдельный `publish-release` с `contents: write`; `build-windows.yml` держит `sandbox_enabled = true`, проверяет все prefs по реальному tarball в `$GITHUB_STEP_SUMMARY`, регистрирует модули в `browser/modules/sutemi/` + `BrowserGlue.sys.mjs` и проверяет `dist\bin` / `omni.ja`; `build-installer.yml` проверяет `dumpbin /dependents` на отсутствие `WebView2Loader.dll` и выгружает `Cargo.lock`)

## 3. Команды проверки и запуска

### Локальная проверка конфигов, безопасности, модулей и unit-тестов (Node 22)
```bash
node scripts/verify-repo.mjs
node scripts/security-check.mjs
node --test browser/shared/security-hardening.test.mjs browser/shared/search-ai.test.mjs browser/shared/ephemeral.test.mjs browser/shared/web-panels.test.mjs browser/shared/sutemi-pack.test.mjs browser/shared/character-packs.test.mjs browser/shared/state.test.mjs browser/newtab/core.test.mjs browser/settings/model.test.mjs browser/updates/model.test.mjs
```

### Быстрый dev-профиль на Windows 11
```powershell
powershell -ExecutionPolicy Bypass -File scripts\setup-dev-profile.ps1
```

### Замер реального потребления ОЗУ на Windows 11
```powershell
powershell -ExecutionPolicy Bypass -File scripts\measure-ram.ps1 -ProcessName sutemi -OutJson ram-memory-saver.json
```

### Сборка браузера и установщика в GitHub Actions
1. **Actions → Build SUTEMI Windows x64 → Run workflow** → скачать `sutemi-win64-portable.zip` + `SHA256SUMS.txt`.
2. **Actions → Build SUTEMI Windows Installer → Run workflow** → скачать `sutemi-setup.exe` + `SHA256SUMS-installer.txt`.

## 4. Чеклист живой проверки на Windows 11

- **Google Поиск и Картинки:**
  - Запрос на русском открывается на русском (`hl=ru`), без немецкого интерфейса.
  - В адресной строке нет `client=firefox-b-d` и `channel=entpr`.
  - Вкладка «Картинки» использует `udm=2` (не `tbm=isch`), тёмная тема без белых вспышек и горизонтальной прокрутки.
  - Все миниатюры `encrypted-tbn*.gstatic.com` грузятся с активным uBlock Origin.
- **«Режим ИИ» (`udm=50`):**
  - Открывается в отдельном контейнере «ИИ (Без истории)» (без входа в основной Google-аккаунт).
  - После закрытия вкладки запрос отсутствует в `Ctrl+H` и cookies контейнера пусты.
  - Локальный режим проверяется с запущенной Ollama (`http://127.0.0.1:11434`).
- **ОЗУ и Sleeping Tabs:**
  - Сравнить JSON-отчёты `scripts\measure-ram.ps1` для `balanced`, `memory-saver`, `ultra-light`, `hardened`.
  - Убедиться, что вкладки со звуком, WebRTC, PiP, закреплённые и с несохранёнными формами не выгружаются.
  - Проверить `about:processes`, `about:unloads`, `about:memory`.
- **Установщик и AIControls:**
  - Запустить `sutemi-setup.exe` в папке с кириллицей, убедиться, что не включается режим предпросмотра UI.
  - Переключить любой ИИ-тумблер, перезапустить браузер — выбор должен сохраниться.

## 5. Эволюция V2 (Фазы A, B и C1)

| Фаза | Содержание | Статус |
| --- | --- | --- |
| **Фаза A** | Архитектура V2 (`docs/ARCHITECTURE_V2.md`, `docs/SIGNING_AND_RELEASES.md`), единый `sutemi-features/SutemiBootstrap.sys.mjs`, строгие проверки `pbmode`/`defaultPref`/отсутствия `disableHistory`/`ARKION`/`deadswqx` в `scripts/verify-repo.mjs`, Game Mode и Clean Clipboard | Готово и проверено |
| **Фаза B** | `sutemi-features/SutemiWebPanels.sys.mjs` + `browser/shared/web-panels.mjs` (Telegram/Discord/Local AI/Notes, lazy create, auto-suspend, Split View) и `sutemi-features/SutemiEphemeral.sys.mjs` + `browser/shared/ephemeral.mjs` (`Alt+СКМ`/`Alt+Enter`, `PlacesUtils`/`clearData`, crash-recovery, fallback в приватное окно) | Готово (модули и unit-тесты зелёные; XUL/DOM интеграция в живом окне Firefox требует Windows/CI) |
| **Фаза C1** | Открытая спецификация `docs/SUTEMI_PACK_SPEC.md`, валидатор `browser/shared/sutemi-pack.mjs` + тесты и менеджер `sutemi-features/SutemiPackManager.sys.mjs` (`nsIZipReader`, защита от Zip-Slip, лимиты `16 МиБ` / `12` файлов / без JS/HTML/SVG/GIF/MP4/Live2D) | Готово (интерактивная страница `sutemi://gallery` и UI-боковая рейка Web-панелей — следующий шаг) |

## 6. Аудит безопасности и Hardening (P0–P3)

| Приоритет | Изменения | Статус |
| --- | --- | --- |
| **P0** | Возвращён RLBox (удалён `--without-wasm-sandboxed-libraries`), возвращён `general.config.sandbox_enabled = true` + `chrome.manifest`, запрещён `image/svg+xml` в загрузках + проверка magic bytes + перекодирование в WebP, строгий CSP без `'unsafe-inline'` на всех страницах и в Tauri, hardened Rust-установщик (single-FD SHA-256 + rewind, Zip-Slip, symlink/reparse point, Zip-Bomb лимиты, `SetDefaultDllDirectories`), пиннинг всех GitHub Actions по 40-символьному SHA, `permissions: contents: read` + отдельный job `publish-release`, шаг `cargo audit` | Готово (код + unit/CI-проверки; компиляция Firefox/Tauri и `wasi-sysroot` требуют Windows/CI) |
| **P1** | Проверенные prefs (`fission.autostart`, `https_only_mode_pbm`, `security.tls.version.min = 3`, `crlite_mode = 2`, `certificate_transparency.mode = 2`, `mitm_canary_issuer`, `cert_pinning = 2`, `mixed_content.block_*`, `IDN_show_punycode`, `pdfjs.enableScripting = false`, `xpinstall.signatures.required = true`, `asyncClipboard.readText = false`, `ice.no_host = true`), 4-й профиль `hardened`, честное предупреждение в `ultra-light`, переключаемый `SHIELD_MODE_PREFS` | Готово и проверено |
| **P2** | `TRACELESS_MODE_PREFS` (`sutemi.privacy.tracelessMode`), выключены Jump Lists (`browser.taskbar.lists.*`), `browser.crashReports.unsubmittedCheck.enabled = false`, `signon.management.page.os-auth.enabled = true`, ноль `MOZ_LOG`, честная заметка про Windows Attachment Manager (`saveZoneInformation`) | Готово и проверено |
| **P3** | Hardened `validateLocalAiEndpoint` + `safeLocalAiFetchOptions()` (`redirect: 'error'`), hardened `sutemi-pack.mjs` (Windows reserved names, symlink, magic bytes, XSS-фильтр), `SECURITY.md`, `docs/SECURITY.md`, `scripts/security-check.mjs`, `browser/shared/security-hardening.test.mjs`, обновлённый `scripts/verify-repo.mjs` | Готово и проверено |

## 7. Честный статус ограничений текущего контейнера

- **Проверено в Linux-контейнере:** `node scripts/verify-repo.mjs`, `node scripts/security-check.mjs`, все `node --test` наборы (`security-hardening`, `search-ai`, `ephemeral`, `web-panels`, `sutemi-pack`, `character-packs`, `state`, `newtab`, `settings`, `updates`, итого 45/45), `node --check` для всех 35 `.mjs`/`.js`/`.sys.mjs` файлов и сборка/линт корневого шаблона (`compile_applet` / `lint_applet`). Воркфлоу проверены `security-check.mjs` (модуль PyYAML в контейнере не установлен, полный разбор YAML выполнит GitHub Actions).
- **Требует Windows 11 / GitHub Actions:** компиляция Firefox `162.0.2` с RLBox (`wasm-ld` / `wasi-sysroot`), реальная загрузка `SutemiBootstrap.sys.mjs` через `chrome.manifest` / `omni.ja` при `sandbox_enabled = true`, `cargo audit` (после фиксации `Cargo.lock`) и `cargo test` / `cargo build --release` с проверкой `SetDefaultDllDirectories` + `WebView2Loader.dll`, реальные размеры `.zip` vs `.7z (LZMA2)`, замеры ОЗУ, настройка `Primary Password` / Windows Hello, проверка TLS/CRLite/`about:support`, Google `udm=50` с EU IP и подпись SignPath/Certum.
