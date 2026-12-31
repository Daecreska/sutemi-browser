# SUTEMI Browser — Подпись кода, релизы и воспроизводимые сборки

Документ описывает целевую процедуру подписи бинарников Windows, релизных тегов и обновлений `.mar` (подход `Floorp` + `mullvad-browser`).

**Текущий статус (честно):** релизные артефакты CI на данном этапе **не подписаны** коммерческим сертификатом Authenticode; пользователи проверяют целостность через `SHA256SUMS.txt`. Подпись будет включена после одобрения open-source сертификата.

---

## 1. Подпись Windows `.exe` и установщика (`sutemi.exe`, `sutemi-setup.exe`)

### Рекомендуемые варианты для open-source (MPL-2.0)
1. **SignPath Foundation** (бесплатная подпись для открытых проектов с публичной историей коммитов, воспроизводимым GitHub Actions workflow и политикой безопасности).
2. **Certum Open Source Code Signing** (облачный токен SimplySign для мейнтейнеров с открытым репозиторием).

### Требования к CI перед подачей заявки
- Сборка выполняется только из чистого git-тега `vX.Y.Z` через `.github/workflows/build-windows.yml` и `.github/workflows/build-installer.yml`.
- Исходник Firefox `162.0.2` скачивается исключительно с `archive.mozilla.org` со строгой сверкой `SHA256SUMS`.
- Архив `sutemi-win64-portable.zip` (и `sutemi-win64-portable.7z`) проверяется по `SHA256SUMS.txt` перед упаковкой и установкой.
- В релизных заметках явно фиксируется статус подписи (`unsigned-ci` до получения сертификата).

---

## 2. Подпись git-тегов и релизных коммитов (GPG / SSH)

Для защиты цепочки поставок (опыт `mullvad-browser`):
1. Каждый релизный тег создаётся подписанным:
   ```bash
   git tag -s v0.6.0 -m "SUTEMI v0.6.0 (Firefox 162.0.2)"
   git push origin v0.6.0
   ```
   (либо с SSH-подписью `git config gpg.format ssh`).
2. Публичный ключ мейнтейнера публикуется в репозитории (`KEYS.asc` / GitHub Verified Keys).
3. Черновик релиза (`draft: true`) публикуется только после прохождения `ci-verify.yml` и проверки контрольных сумм.

---

## 3. Воспроизводимые суммы `SHA256SUMS.txt` и обновления `.mar`

- `build-windows.yml` формирует `out/SHA256SUMS.txt` с SHA-256 для обоих форматов архива (`sutemi-win64-portable.zip` и `sutemi-win64-portable.7z`).
- `installer/src-tauri/src/install_ops.rs` обязан сверять SHA-256 перед распаковкой и защищать путь от Zip-Slip.
- `configs/updates/update-config.json` жёстко требует:
  - `"signatureRequired": true`
  - `"allowUnsignedInstall": false`
- Пока приватный ключ подписи `.mar` не настроен, страница `sutemi://updates` честно сообщает о ненастроенном подписанном фиде и никогда не показывает фиктивное «У вас последняя версия».

---

## 4. Опциональное ускорение Windows-сборок

По умолчанию используется бесплатный GitHub-hosted `windows-latest` (4 vCPU / 16 ГБ ОЗУ) с `sccache`.
При необходимости ускорить холодную компиляцию Firefox (без жёсткой платной привязки в CI):
- Self-hosted Windows 11 x64 раннер с быстрым NVMe и локальным кэшем `sccache` (16–32 ГБ).
- Альтернативные ephemeral-раннеры (Depot-подобные / выделенные VM) через стандартный `runs-on:` параметр или ручной fork-workflow.
