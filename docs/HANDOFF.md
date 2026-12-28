# SUTEMI — Передача проекта (Handoff, Этапы 0–4 → Этап 5)

**База браузера:** Mozilla Firefox **`162.0.2`** (Gecko, MPL-2.0) через `zen-browser/surfer`.
**Версия интерфейса:** **`0.4.0`** (Windows 10/11 x64).
**Главная цель:** минималистичный тёмный монохромный браузер с приватностью без телеметрии, переключаемыми ИИ-функциями, аниме-эстетикой без чужих брендов/вотермарков и лёгким отдельным установщиком.

## 1. Что готово по этапам

| Этап | Содержание | Статус |
| --- | --- | --- |
| **Этап 0** | Аудит референсов, архитектура, дорожная карта (`docs/REFERENCES_AUDIT.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`) | Готово |
| **Этап 1 (v0.1)** | Конфигурация `surfer.json` (`162.0.2` + `candidate: "162.0.2"`), `configs/common|windows/mozconfig`, `policies.json` (uBlock Origin + `private_browsing: true`), `sutemi-defaults.js`, `user.js`, брендинг `branding/sutemi/`, CI `build-windows.yml` | Готово |
| **Этап 2 (v0.2)** | Настройки в стиле Brave + eye-slice баннеры (`browser/settings/`), `art-editor.mjs`, каталоги uBlock (`configs/ublock/`) и контейнеров (`configs/containers/`), тюнинг под ~14 ГБ ОЗУ и AMD Radeon iGPU, спецификация блокировки Windows 11 Recall (`patches/specs/win11-recall-block.md`) | Готово |
| **Этап 3 (v0.3)** | 4 CSS-темы (`dark`, `anime-night`, `monochrome`, `light`), атмосфера New Tab (звездопад, след за курсором, моргание маскота, заставка `?nosplash=1`), локальные модули (`Ctrl+K`, заметки, «Читать позже», экспорт/импорт JSON), выделенный раздел «ИИ-функции» | Готово |
| **Этап 4 (v0.4)** | Исправление Firefox 162 `AIControls` (`PDFAltText`, `CustomWidgets` / `browser.ai.control.generatedWidgets`, `Value: "available"` + `Locked: false` в `policies.json`), установщик Windows на Rust + Tauri 2 (`installer/`), страница `sutemi://updates` (`browser/updates/`), шаблоны `.mar` / `update.xml` (`configs/updates/`), CI `build-installer.yml`, гайд `docs/UPDATES_AND_SIGNING.md` | Готово (ожидает компиляции на Windows/CI) |

## 2. Ключевые файлы репозитория

- **Ядро сборки и политики:** `surfer.json`, `configs/common/mozconfig`, `configs/windows/mozconfig`, `configs/policies/policies.json`, `configs/prefs/sutemi-defaults.js`, `configs/prefs/user.js`, `patches/series.json`
- **Интерфейс браузера (нулевые внешние CDN):**
  - `browser/chrome/{tokens.css,userChrome.css,userContent.css}`
  - `browser/shared/{state.mjs,state.test.mjs}`
  - `browser/newtab/{index.html,styles.css,app.mjs,core.mjs,core.test.mjs,assets/}`
  - `browser/settings/{index.html,styles.css,app.mjs,model.mjs,model.test.mjs,art-editor.mjs,assets/}`
  - `browser/updates/{index.html,styles.css,app.mjs,model.mjs,model.test.mjs}`
- **Установщик Windows (Rust + Tauri 2 / WebView2):**
  - `installer/src-tauri/{Cargo.toml,tauri.conf.json,build.rs}`
  - `installer/src-tauri/src/{install_ops.rs,main.rs}` (ноль `.unwrap()`/`.expect()` на runtime-путях, атомарный swap `.staging`, сохранение `%APPDATA%\Sutemi`, поддержка кириллицы, HKCU Uninstall)
  - `installer/ui/{index.html,styles.css,app.mjs,assets/mascot-placeholder.svg}`
- **Обновления и подпись:** `configs/updates/{update-config.json,update.xml.template}`, `docs/UPDATES_AND_SIGNING.md`
- **CI и скрипты:** `.github/workflows/{ci-verify.yml,build-windows.yml,build-installer.yml}`, `scripts/{verify-repo.mjs,setup-dev-profile.ps1,setup-dev-profile.sh}`

## 3. Команды для запуска на Windows 11 и GitHub Actions

### Локальная проверка конфигов и тестов (любая ОС с Node 22)
```bash
node scripts/verify-repo.mjs
node --test browser/newtab/core.test.mjs browser/shared/state.test.mjs browser/settings/model.test.mjs browser/updates/model.test.mjs
```

### Быстрый dev-профиль на Windows 11 (проверка UI без полной пересборки Gecko)
```powershell
powershell -ExecutionPolicy Bypass -File scripts\setup-dev-profile.ps1
```
После запуска откройте предложенные ссылки (`newtab`, `settings`, `updates`) в установленном Firefox 162.x через флаг `-no-remote -profile`.

### Полная сборка браузера в GitHub Actions
1. Запушьте репозиторий (публичный репозиторий даёт `4 vCPU / 16 ГБ RAM` на `windows-latest`).
2. Откройте вкладку **Actions → Build SUTEMI Windows x64 → Run workflow**.
3. Скачайте артефакт `sutemi-win64-mvp` (`sutemi-win64-portable.zip` + `SHA256SUMS.txt`).

### Тест и сборка установщика в GitHub Actions
1. Откройте **Actions → Build SUTEMI Windows Installer → Run workflow**.
2. При необходимости передайте `payload_url` и `payload_sha256` от собранного `sutemi-win64-portable.zip`.
3. Скачайте `sutemi-win64-installer` (`sutemi-setup.exe` + `SHA256SUMS-installer.txt`).

## 4. Честный статус проверок (что проверено в Linux-контейнере vs что требует Windows 11 / CI)

- **Проверено в контейнере:**
  - `node scripts/verify-repo.mjs` (включая `AIControls`, `generatedWidgets`, отсутствие `ARKION`/вотермарков/CDN/ложных статусов обновлений).
  - Unit-тесты `node --test` для `shared`, `newtab`, `settings`, `updates`.
  - Синтаксис всех `.mjs` модулей (`node --check`).
  - Рендер и отсутствие ошибок консоли в Chromium (`playwright-cli`, `1440×900`) для `browser/updates/`, `installer/ui/` (preview-режим без `window.__TAURI__`) и `browser/settings/`.
- **НЕ может быть скомпилировано в текущем Linux-контейнере (обязательно для Этапа 5 на Windows 11 / GitHub Actions):**
  - Компиляция Firefox `162.0.2` через `surfer` (`build-windows.yml`).
  - `cargo test` и `cargo build --release` для `installer/src-tauri/` (в контейнере нет `rustc`/`cargo`/MSVC).
  - Проверка финальной иконки `installer/src-tauri/icons/icon.ico` (в CI добавлена временная генерация иконки, рекомендуется заменить на брендовую перед релизом).
  - Поведение WebView2 на чистой Windows 10 без предустановленного Evergreen Runtime, запись в реестр `HKCU\...\Uninstall\Sutemi`, ярлыки с кириллическими путями, проверка UAC/SmartScreen и блокировки Windows 11 Recall.

## 5. План Этапа 5 (живое тестирование)

1. Прогнать `ci-verify.yml`, `build-installer.yml` (проверить `cargo test` + сборку `sutemi-setup.exe`) и `build-windows.yml` на GitHub Actions.
2. Установить сборку в тестовую папку с кириллицей (например, `C:\Users\Тест\AppData\Local\Programs\Sutemi`), проверить обновление поверх старой версии (отсутствие дубликатов `.staging`/`.prev` и сохранность `%APPDATA%\Sutemi`).
3. Проверить переключение всех ИИ-тумблеров и перезапуск браузера (убедиться, что выбор пользователя не сбрасывается `policies.json`).
4. Проверить потребление ОЗУ и аппаратное декодирование на целевом ПК (~13,9 ГБ ОЗУ, AMD Radeon Graphics).
5. Заменить временные SVG-маскоты/иконки на финальный авторский арт и настроить RSA-ключи `.mar` по `docs/UPDATES_AND_SIGNING.md`.
