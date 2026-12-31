# Spec `0010-google-clean-search-and-ai-mode` (Firefox 162.0.2)

## Цель
1. Устранить устаревший белый/немецкий интерфейс Google Search и Google Images в SUTEMI.
2. Убрать партнёрские параметры Firefox (`client=firefox-b-d`, `channel=entpr`) и перевести картинки с `tbm=isch` на `udm=2`.
3. Добавить «Режим ИИ» (`udm=50`) с изоляцией от основного Google-аккаунта, удалением локальной истории запущенным модулем `SutemiSearchAi.sys.mjs`, 1-клик очисткой и fallback в нативное приватное окно.

## Архитектура (без правок исходников Firefox вручную)
- **Политики (`configs/policies/policies.json` → `SearchEngines`)**:
  - `Google SUTEMI` (по умолчанию): `https://www.google.com/search?q={searchTerms}&hl=ru`, подсказки через `output=firefox` (без `client=firefox-b-d&channel=entpr`).
  - `Google Картинки` (`@img`): `udm=2&hl=ru`.
  - `Google Видео` (`@vid`): `udm=7&hl=ru`.
  - `Google Режим ИИ` (`@ai`): `udm=50&hl=ru`.
  - **Для существующих (старых) профилей:** Firefox кэширует список поисковиков в `<profile>\search.json.mozlz4`. Закройте браузер и удалите `search.json.mozlz4`, чтобы обновлённый блок `SearchEngines` из `policies.json` перечитался заново.
- **Чистые настройки (`configs/prefs/sutemi-defaults.js` → `sutemi.cfg` через `defaultPref(...)` и `user.js`)**:
  - `privacy.resistFingerprinting = false` и `privacy.resistFingerprinting.pbmode = false` (строчная `m`! RFP принудительно выставляет `prefers-color-scheme: light` и ломает вёрстку Google).
  - `privacy.fingerprintingProtection = true` и `privacy.fingerprintingProtection.pbmode = true`.
  - `privacy.fingerprintingProtection.overrides = "+AllTargets,-CSSPrefersColorScheme,-FrameRate,-JSDateTimeUTC,-CanvasRandomization"`.
    - `-CSSPrefersColorScheme` сохраняет тёмную тему (`prefers-color-scheme: dark`).
    - `-CanvasRandomization` предотвращает порчу миниатюр/canvas в Google Картинках.
    - `-FrameRate` и `-JSDateTimeUTC` предотвращают рывки анимаций и сдвиг часового пояса.
  - `layout.css.prefers-color-scheme.content-override = 0` (нативная тёмная тема сайтов).
  - `intl.accept_languages = "ru-RU,ru,en-US,en"` и `privacy.spoof_english = 0`.
  - `browser.display.background_color.dark = "#0b0d11"` (убирает белую вспышку при открытии вкладок).
- **Точка входа загрузки модулей (`configs/autoconfig/sutemi-bootstrap.js`, встраивается в `sutemi.cfg`)**:
  - `defaults\pref\autoconfig.js` задаёт `general.config.filename = "sutemi.cfg"`, `general.config.obscure_value = 0` и `general.config.sandbox_enabled = false`.
  - **Компромисс безопасности:** `general.config.sandbox_enabled = false` даёт `sutemi.cfg` полные права chrome/XPCOM (необходимы для `Services`, `ChromeUtils` и `nsIResProtocolHandler`). Граница доверия равна правам записи в папку установки рядом с `sutemi.exe` (защищается NTFS ACL и проверкой SHA-256).
  - Первая строка `sutemi.cfg` — комментарий `//`, все настройки по умолчанию записаны через `defaultPref(...)` (никогда `pref(...)` и не `lockPref(...)`).
  - Bootstrap регистрирует `resource://sutemi/` → `<GreD>/sutemi-ui/`, вызывает `ChromeUtils.importESModule("resource://sutemi/modules/SutemiSearchAi.sys.mjs")`, `SutemiSearchAi.init()`, и подписывается на `browser-delayed-startup-finished` (+ уже открытые окна `navigator:browser`).
- **Привилегированный модуль (`browser/modules/SutemiSearchAi.sys.mjs`)**:
  - Регистрирует контейнер `ИИ (Без истории)` (`ContextualIdentityService`).
  - Перехватывает `http-on-modify-request` для `*.google.*/search*` (opt-in `sutemi.google.search.webcompatUa`, по умолчанию `false`, и сбор URL `udm=50` в `_trackedAiUrls`).
  - **Честно про `disableHistory`:** это НЕ нативное свойство Firefox `contextualIdentities` и не гарантированная опция `gBrowser.addTab`. Реальное удаление истории/cookies/кэша выполняет именно запущенный `SutemiSearchAi.sys.mjs` через `PlacesUtils.history.remove(...)` и `Services.clearData.deleteDataFromOriginAttributesPattern({ userContextId })` при закрытии вкладки (`TabClose`) или по кнопке `wipeAiSession()`.
  - **Fallback при отсутствии/сбое модуля:** открывает «Режим ИИ» в нативном **приватном окне** (`openTrustedLinkIn(url, "window", { private: true })` / `OpenBrowserWindow({ private: true })`). В обычной веб-вкладке без загруженного модуля защиты истории нет — интерфейс New Tab прямо предупреждает об этом и рекомендует `Ctrl+Shift+P`.

## Честные ограничения и риски
- **Облачный Google «Режим ИИ» (`udm=50`):** текст запроса физически отправляется на серверы Google. Ни один браузер не может запретить Google обрабатывать полученный запрос. SUTEMI гарантирует только локальную чистоту и изоляцию.
- **Германия / EU без аккаунта:** в некоторых экспериментах Google в ЕС может требовать вход в аккаунт или показывать региональное ограничение для `udm=50`. В этом случае пользователь может переключиться на **Локальный ИИ (Ollama / LM Studio)** (`http://127.0.0.1:11434`).
- **Опциональная подмена User-Agent (`sutemi.google.search.webcompatUa`):** по умолчанию выключена; работает строго на `*.google.*/search*`. Включение может вызывать дополнительные проверки reCAPTCHA или безопасности аккаунта Google.
