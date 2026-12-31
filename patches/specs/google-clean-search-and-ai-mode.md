# Spec `0010-google-clean-search-and-ai-mode` (Firefox 162.0.2)

## Цель
1. Устранить устаревший белый/немецкий интерфейс Google Search и Google Images в SUTEMI.
2. Убрать партнёрские параметры Firefox (`client=firefox-b-d`, `channel=entpr`) и перевести картинки с `tbm=isch` на `udm=2`.
3. Добавить «Режим ИИ» (`udm=50`) с гарантированной нулевой локальной историей, изоляцией cookies от основного Google-аккаунта и 1-клик очисткой.

## Архитектура (без правок исходников Firefox вручную)
- **Политики (`configs/policies/policies.json` → `SearchEngines`)**:
  - `Google SUTEMI` (по умолчанию): `https://www.google.com/search?q={searchTerms}&hl=ru`, подсказки через `output=firefox` (без `client=firefox-b-d&channel=entpr`).
  - `Google Картинки` (`@img`): `udm=2&hl=ru`.
  - `Google Видео` (`@vid`): `udm=7&hl=ru`.
  - `Google Режим ИИ` (`@ai`): `udm=50&hl=ru`.
- **Чистые настройки (`configs/prefs/sutemi-defaults.js` и `user.js`)**:
  - `privacy.resistFingerprinting = false` и `privacy.resistFingerprinting.pbMode = false` (RFP принудительно выставляет `prefers-color-scheme: light` и ломает вёрстку Google).
  - `privacy.fingerprintingProtection = true` с исключениями `+AllTargets,-CSSPrefersColorScheme,-FrameRate,-JSDateTimeUTC,-CanvasRandomization`.
  - `layout.css.prefers-color-scheme.content-override = 0` (нативная тёмная тема сайтов).
  - `intl.accept_languages = "ru-RU,ru,en-US,en"` и `privacy.spoof_english = 0`.
  - `browser.display.background_color.dark = "#0b0d11"` (убирает белую вспышку при открытии вкладок).
- **Привилегированный модуль (`browser/modules/SutemiSearchAi.sys.mjs`)**:
  - Регистрирует эфемерный контейнер `ИИ (Без истории)` (`ContextualIdentityService`).
  - Перехватывает `http-on-modify-request` для `*.google.*/search*`:
    - применяет opt-in `sutemi.google.search.webcompatUa` (по умолчанию `false`),
    - отслеживает URL `udm=50` для гарантированного удаления из `places.sqlite`.
  - При вызове `openAiMode(win, queryOrUrl)` открывает вкладку в изолированном контейнере с `disableHistory: true` (или в Private Browsing) и очищает контейнер через `Services.clearData.deleteDataFromOriginAttributesPattern` при закрытии вкладки.
  - Вырезает трекинговые параметры `client`, `channel`, `ei`, `ved`, `sxsrf`, `gs_lp`, `gs_lcrp`, `oq`, `uact`, `aqs`, `sourceid`, `ie`, сохраняя `q`, `udm`, `hl`, `sca_esv`, `start`, `safe`, `lr`, `tbs`.

## Честные ограничения и риски
- **Облачный Google «Режим ИИ» (`udm=50`):** текст запроса физически отправляется на серверы Google. Ни один браузер не может запретить Google обрабатывать полученный запрос. SUTEMI гарантирует только локальную чистоту и изоляцию.
- **Германия / EU без аккаунта:** в некоторых экспериментах Google в ЕС может требовать вход в аккаунт или показывать региональное ограничение для `udm=50`. В этом случае пользователь может переключиться на **Локальный ИИ (Ollama / LM Studio)** (`http://127.0.0.1:11434`).
- **Опциональная подмена User-Agent (`sutemi.google.search.webcompatUa`):** по умолчанию выключена; работает строго на `*.google.*/search*`. Включение может вызывать дополнительные проверки reCAPTCHA или безопасности аккаунта Google.
