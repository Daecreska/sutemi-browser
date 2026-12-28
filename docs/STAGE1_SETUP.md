# Запуск Этапа 1 (MVP v0.1) — GitHub Actions CI и быстрый dev-профиль

Пошаговая инструкция, как загрузить созданный репозиторий **SUTEMI** на публичный GitHub, запустить первую сборку Windows x64 и мгновенно протестировать интерфейс/приватность локально на Windows 11.

---

## 1. Быстрая проверка UI и приватности прямо сейчас (без долгой сборки!)

На вашем Windows 11 ПК с установленным Firefox (или Zen Browser):

1. *(Опционально)* Скачайте локальный OFL-шрифт Manrope (внешние CDN во время работы браузера не используются):
   ```powershell
   pwsh -ExecutionPolicy Bypass -File scripts\fetch-fonts.ps1
   ```
2. Создайте изолированный dev-профиль с темой `userChrome.css`, профилем `user.js` (Betterfox) и рабочей страницей New Tab:
   ```powershell
   pwsh -ExecutionPolicy Bypass -File scripts\setup-dev-profile.ps1
   ```
3. Запустите команду, которую выведет скрипт (пример):
   ```powershell
   firefox.exe -no-remote -profile "$env:LOCALAPPDATA\SutemiDevProfile" "file:///.../sutemi-newtab/index.html"
   ```
4. Чтобы проверить автоустановку **uBlock Origin** (`normal_installed`, иконка на панели `navbar`) и отключение телеметрии:
   - Скопируйте `configs\policies\policies.json` в `<папка Firefox>\distribution\policies.json`.
   - Перезапустите Firefox и откройте `about:policies` → вкладка **Active**.
   - Убедитесь, что `DisableTelemetry: true`, `DisablePocket: true`, `uBlock0@raymondhill.net` установлен и виден на панели инструментов.

---

## 2. Загрузка на публичный GitHub (для 4 vCPU / 16 ГБ ОЗУ)

1. Создайте новый **публичный** репозиторий на GitHub (например, `sutemi-browser`), без автоматического создания `README.md`.
2. В корне локальной папки проекта выполните:
   ```powershell
   git init -b main
   git add surfer.json configs branding browser patches scripts .github docs
   git commit -m "chore: bootstrap SUTEMI Stage 1 (MVP v0.1)"
   git remote add origin https://github.com/<ВАШ_ЛОГИН>/sutemi-browser.git
   git push -u origin main
   ```
   *(Не коммитьте временные папки `node_modules/`, `.playwright-cli/`, `dist/` — проверьте `.gitignore`.)*

---

## 3. Запуск первого workflow на GitHub Actions

1. После `git push` автоматически стартует быстрый workflow **`CI Verify (Configs, Policies & New Tab Tests)`** (вкладка **Actions**). Он проверяет JSON-схемы, политики uBlock Origin, отсутствие Google Fonts/CDN, отсутствие упоминаний чужого бренда и гоняет unit-тесты `browser/newtab/core.test.mjs`.
2. Для полной сборки браузера Windows x64:
   - Откройте **Actions** → **`Build SUTEMI Windows x64 (MVP v0.1)`** → **Run workflow**.
   - При первом холодном прогоне на `windows-latest`:
     - выполняется агрессивная очистка ненужных SDK/кэшей;
     - временные каталоги и `SCCACHE_DIR` автоматически переносятся на `D:\`, если на нём больше свободного места;
     - задан `SCCACHE_IDLE_TIMEOUT=0` и `continue-on-error: true` на шагах кэша, чтобы лимиты GitHub cache не сорвали сборку.
   - По завершении скачайте артефакт **`sutemi-win64-mvp`** (`sutemi-win64-portable.zip` + `SHA256SUMS.txt`).

> **Честное предупреждение про первый запуск CI:**
> На реальном первом прогоне `windows-latest` может потребоваться подправить 1–2 пути внутри `surfer` (точный layout распакованного `engine/` и путь к `dist/bin` зависят от минорной версии `@zen-browser/surfer`). Если сборка остановится на конкретном шаге — просто пришлите лог упавшего шага, и я точечно поправлю workflow/патчи.

---

## 4. Что проверено в контейнере, а что проверяется только на GitHub Actions / Windows

### Реально проверено здесь (Linux-контейнер):
- `node scripts/verify-repo.mjs` (валидность `surfer.json`, `policies.json`, `series.json`, режим uBlock Origin `normal_installed` + `default_area: "navbar"`, отсутствие `ARKION`, отсутствие Google Fonts/CDN).
- `node --test browser/newtab/core.test.mjs` (unit-тесты URL/поиска, CRUD и перестановки быстрых ссылок, защиты от `javascript:`/`data:`, форматирования часов и защиты от битого `localStorage`).
- Визуальный рендер и интерактив `browser/newtab/index.html` в headless Chromium (`1440×900`): композиция, часы, поиск, добавление ссылки, пауза анимаций, отсутствие ошибок консоли.
- Синтаксис JS-модулей (`node --check`).

### Проверяется ТОЛЬКО на GitHub Actions CI / вашем Windows 11 ПК:
- Реальная компиляция Mozilla Firefox `162.0.2` через `@zen-browser/surfer` и `windows-latest`.
- Фактический объём освобождённого SSD и пиковый расход RAM во время `lld`-линковки на `windows-latest`.
- Отображение `userChrome.css` / `userContent.css` в настоящем Gecko chrome, работа `about:policies` и автоустановка uBlock Origin.
- Работа браузера в кириллических путях Windows 11, DPI scaling, воспроизведение видео, закрытие без зависших процессов.
