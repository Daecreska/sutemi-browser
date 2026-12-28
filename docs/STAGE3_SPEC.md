# SUTEMI Stage 3 (v0.3) — Переключаемый ИИ (Firefox 162.0.2) и атмосфера New Tab

## 1. ИИ-функции на переключателе (`AIControls`, `Locked: false`)

По умолчанию все ИИ-функции выключены (`"blocked"`), но **не заблокированы намертво**:

- **`configs/policies/policies.json`** задаёт официальную политику `AIControls` со всеми 9 ключами Firefox 162 (`Default`, `SidebarChatbot`, `LinkPreviewKeyPoints`, `SmartTabGroups`, `Translations`, `PDFAltText`, `SmartWindow`, `SpeechRecognition`, `CustomWidgets`). Для каждого ключа установлено **`"Value": "available"`** и **`"Locked": false`**, чтобы политика не перезаписывала выбор пользователя и не запускала повторное удаление локальных моделей при перезапуске браузера.
- **`configs/prefs/sutemi-defaults.js`** и **`configs/prefs/user.js`** задают дефолт `"blocked"` без `lockPref` для `browser.ai.control.{default,sidebarChatbot,linkPreviewKeyPoints,smartTabGroups,translations,pdfjsAltText,smartWindow,generatedWidgets}`.
- **`browser/settings/` → «ИИ-функции»** содержит главный тумблер (`blocked` ↔ `available`), 8 индивидуальных переключателей и выбор провайдера чат-бота (включая свой локальный сервер `Ollama` / `LM Studio`).
- **Честные ограничения:** при переключении в `"blocked"` Firefox сам удаляет скачанные локальные модели; при включении чат-бота данные уходят только выбранному пользователем провайдеру. `CustomWidgets` связан с `browser.ai.control.generatedWidgets`, а `SpeechRecognition` управляется политикой `AIControls` (отдельный `browser.ai.control.*` ключ для него не требуется).

## 2. Атмосфера и рабочие модули Этапа 3

- **4 темы на CSS-переменных** (`browser/chrome/tokens.css`): `Dark`, `Anime Night`, `Monochrome`, `Light` — синхронизируются между `browser/newtab/` и `browser/settings/` через `localStorage` (`sutemi.stage3.prefs.v1`) и событие `storage`.
- **Анимации New Tab** (только CSS `transform`/`opacity`, автопауза при `visibilitychange` и `prefers-reduced-motion: reduce`):
  - Мягкий звездопад (3 траектории метеоров + мерцающие звёзды).
  - Опциональный лёгкий след за курсором (выключен по умолчанию, без `requestAnimationFrame`).
  - Моргание маскота (плавная CSS-шторка + кнопка «Предпросмотр моргания»).
  - Короткая отключаемая заставка запуска с логотипом SUTEMI (без искусственной задержки; можно пропустить через `?nosplash=1`).
- **Рабочие локальные модули** (`browser/shared/state.mjs`):
  - **Быстрые команды (`>_` / `Ctrl+K`)**: фильтр по командам, темам, модулям и быстрым ссылкам.
  - **Заметки**: создание, редактирование, удаление, локальное сохранение.
  - **Читать позже**: валидация URL (блокировка `javascript:`/`data:`/`file:`), отметка прочитанного, удаление.
  - **Экспорт / импорт JSON** (`sutemi-workspace-v1`) без внешних CDN и облаков.
