# Система патчей SUTEMI (`patches/`)

Все изменения исходников Mozilla Firefox/Gecko хранятся **только** в виде воспроизводимых Git-патчей (`.patch`) и применяются через **`zen-browser/surfer`**. Ручное редактирование `engine/` в обход патчей запрещено.

## Как генерировать и обновлять патчи (на Windows или в CI)

1. Загрузить зафиксированный релиз Firefox из `surfer.json`:
   ```bash
   npx surfer download
   npx surfer import
   ```
2. Внести точечное изменение в `engine/`.
3. Экспортировать изменение в `.patch`:
   ```bash
   npx surfer export patches/0001-branding-sutemi.patch
   ```
4. Проверить чистое применение:
   ```bash
   npx surfer reset
   npx surfer import
   ```

## Важное замечание по Этапу 1
Поскольку в облачной Linux-среде нет исходников Firefox (`162.0.2`), фиктивные `.patch`-файлы с угаданными номерами строк **намеренно не создаются**. Вместо этого:
- Порядок и назначение патчей зафиксированы в `patches/series.json`.
- Все готовые конфиги, брендинг (`branding/sutemi/`), политики (`configs/policies/policies.json`), настройки (`configs/prefs/`), стили хрома (`browser/chrome/`) и автономная страница New Tab (`browser/newtab/`) уже готовы к импорту на первом запуске `surfer`.
- На первом запуске Windows CI (`build-windows.yml`) сначала выполняется чистая сборка с инъекцией `branding/sutemi`, `policies.json`, `sutemi-defaults.js` и `mozconfig` (без хрупких нетестированных `.patch`-ханков), после чего нужные UI/about-патчи генерируются против реальных строк `engine/`.
