# Модель угроз и безопасность SUTEMI Browser

Документ описывает **фактическую** защиту SUTEMI (`Daecreska/sutemi-browser`, Windows 10/11 x64, Mozilla Firefox `162.0.2`, установщик Rust + Tauri 2) без «театральной безопасности». Ни один браузер не может считаться «невозможным для взлома».

---

## 1. Честная матрица: от чего защищает / от чего НЕ защищает

| Мера | От чего защищает | От чего НЕ защищает |
| --- | --- | --- |
| **RLBox WASM-песочница** (флаг `--without-wasm-sandboxed-libraries` удалён) | Уязвимости в парсерах шрифтов, графики и медиа (Ogg, Graphite, Wasmtime) изолируются внутри WASM-песочницы | Эксплойты в самом SpiderMonkey, DOM, GPU-процессе или ядре ОС |
| **Site Isolation (`fission.autostart = true`)** | Межсайтовые атаки (Spectre/UXSS) между разными origin в `balanced`, `memory-saver`, `hardened` | В профиле `ultra-light` задано `webIsolated = 1` — изоляция сайтов резко ослаблена (пользователю показано предупреждение) |
| **AutoConfig `general.config.sandbox_enabled = true`** | `sutemi.cfg` содержит только `//` + `defaultPref(...)`; произвольный непесоченный JS из перезаписываемой папки `%LOCALAPPDATA%` больше не выполняется при старте | Если локальная малварь уже работает под вашим пользователем Windows, она может заменить `sutemi.exe` или файлы профиля напрямую |
| **TLS 1.2+ / HTTPS-Only / CRLite / CT / HPKP / Punycode** | Даунгрейд шифров, MITM без валидного CT/пина, отозванные сертификаты (CRLite offline), IDN-гомографы (`аррlе.com`) | Компрометация корневого хранилища ОС (установленный малварью/корпоративным прокси сертификат), фишинг на легитимном домене по решению пользователя |
| **Строгий CSP + запрет `image/svg+xml` + magic-bytes + перекодирование в WebP** | XSS через SVG-полиглоты и внедрение inline-скриптов на `newtab`, `settings`, `updates`, `gallery` и в UI установщика | Уязвимости в самом декодере изображений Gecko/WebView2 |
| **Защита установщика Rust (SHA-256 на одном FD + rewind, Zip-Slip, symlink/reparse point, лимиты Zip-Bomb, `SetDefaultDllDirectories(LOAD_LIBRARY_SEARCH_SYSTEM32)`)** | TOCTOU между проверкой хеша и распаковкой, выход файлов за папку установки, Zip-Bomb (лимиты `320 MiB` на файл / `2 GiB` суммарно), подмена системных DLL из текущей папки | Подмена самого `sutemi-setup.exe` до запуска, либо отсутствие Authenticode-подписи до её оформления |
| **Режим «Щит» (`SHIELD_MODE_PREFS`, выключен по умолчанию)** | Отключает JIT (`ion`, `baselinejit`), WASM, WebGL, WebAudio и MathML — существенно сужает поверхность 0-day в движке JS на незнакомых сайтах | Замедляет тяжёлые веб-приложения; при включении некоторые игры/Figma/Meet/Discord-эффекты могут не работать |
| **Локальные ИИ-запросы (`validateLocalAiEndpoint` + `safeLocalAiFetchOptions`)** | Блокирует `user:pass@`, поддельные loopback-хосты (`127.0.0.1.evil.com`), опасные схемы (`javascript:`, `file:`, `data:`) и HTTP-редиректы (`redirect: 'error'`) | Не может скрыть запросы к **облачному** Google «Режиму ИИ» (`udm=50`) от серверов Google — это честно указано в UI |
| **Эфемерные комнаты, отключение Jump Lists, `addToRecentDocs = false`, `tracelessMode`** | Снижает локальные следы в истории, списке недавних файлов Windows и панели задач | Не скрывает сетевой трафик от провайдера, VPN или целевых сайтов |
| **Блокировка Windows 11 Recall (`patches/specs/win11-recall-block.md`)** | Описывает ограничение захвата снимков на уровне окна/политик (где поддерживается Windows) | Не гарантирует защиту от захвата экрана другими процессами ОС, драйверами GPU, OBS или малварью с правами администратора |
| **Отказ от `MOZ_LOG` в релизах** | Исключает случайную запись URL, cookie или отладочных данных в текстовые логи на диске | Не влияет на логи самого прокси/фаервола пользователя |

---

## 2. Матрица доверия

- **Mozilla Firefox `162.0.2` (исходники):** скачиваются только с `archive.mozilla.org` с обязательной сверкой по `SHA256SUMS`.
- **Расширения (`xpinstall.signatures.required = true`):** разрешены только подписанные Mozilla дополнения; `uBlock0@raymondhill.net` ставится с `addons.mozilla.org` и работает в приватных окнах (`private_browsing: true`).
- **Локальные паки `.sutemi-pack`:** только статичные растровые форматы (`.avif`, `.webp`, `.png`) с проверкой magic bytes, запретом Windows-имён (`CON`, `PRN`, `AUX`, `NUL`, `COM1..9`, `LPT1..9`), симлинков и HTML/JS-конструкций в `manifest.json`.
- **GitHub Actions CI:** все внешние Actions закреплены за неизменяемыми 40-символьными commit SHA; по умолчанию `permissions: contents: read`, права `contents: write` выданы только отдельному job `publish-release` при пуше тега `v*`.

---

## 3. Честные ограничения и открытые риски (НЕ скрываем)

1. **`--disable-updater` в `configs/common/mozconfig` и CSP `browser/updates/index.html`:**
   - Автообновление сейчас **отключено**, пока в репозитории не выпущена и не внедрена реальная пара RSA-ключей (`release_primary.der` + подписанный `update.xml` / `.mar`).
   - В `browser/updates/index.html` установлено `connect-src 'none'`. При включении канала релизов сузьте политику строго до `connect-src https://api.github.com https://github.com` (без широкого `https:`).
2. **Конфликт `security.cert_pinning.enforcement_level = 2` с антивирусами (перехват SSL):**
   - Строгий pinning сертификатов (`enforcement_level = 2`) может вызывать ошибки соединений при работе антивирусов и сетевых фильтров с подменой TLS-сертификата (**Kaspersky, Avast, AdGuard**). При необходимости отключите HTTPS-сканирование в антивирусе или переведите `security.cert_pinning.enforcement_level` в `1` через `about:config`.
3. **Установка в `%LOCALAPPDATA%\Programs\Sutemi` (per-user) против `%ProgramFiles%` (admin):**
   - Установка per-user не требует прав администратора, но папка доступна для записи любым процессом текущего пользователя Windows.
   - Для более жёсткой защиты от локальной подмены бинарников предпочтительна установка от администратора в `%ProgramFiles%\Sutemi` (опциональный будущий режим установщика).
4. **`browser.download.saveZoneInformation`:**
   - Это **не** надёжный самостоятельный pref Firefox — запись NTFS-потока `Zone.Identifier` (Mark-of-the-Web) на Windows управляется политикой **Windows Attachment Manager** (`SaveZoneInformation` в GPO / реестре). Мы намеренно не добавляем фиктивный pref в `sutemi-defaults.js`.
5. **RLBox, `wasi-sysroot` и реальная регистрация `SutemiBootstrap.sys.mjs` в CI:**
   - Флаг `--without-wasm-sandboxed-libraries` удалён; на чистом раннере Windows сборка с RLBox требует наличия `wasm-ld` / `wasi-sysroot`.
   - `sutemi-features/*.sys.mjs` и `browser/shared/{ephemeral,sutemi-pack,web-panels}.mjs` больше не полагаются на `sutemi-ui\chrome.manifest` — `build-windows.yml` копирует их в `browser/modules/sutemi/` через `moz.build`, подключает вызов `SutemiBootstrap.init()` в `browser/components/BrowserGlue.sys.mjs` (`_onFirstWindowLoaded`) и падает (fail-fast), если модуль не найден в `dist\bin` / `omni.ja`.
6. **Пароли и Windows Hello:**
   - Включён `signon.management.page.os-auth.enabled = true`, но для реального шифрования сохранённых паролей на диске пользователю рекомендуется дополнительно задать **Основной пароль (Primary Password)** в настройках Firefox/SUTEMI.
7. **`SetDefaultDllDirectories(LOAD_LIBRARY_SEARCH_SYSTEM32)` и `dumpbin /dependents`:**
   - Добавлен в `installer/src-tauri/src/main.rs` для защиты от DLL-hijacking из текущей директории. В `build-installer.yml` добавлена проверка `dumpbin /dependents`, которая падает, если у `sutemi-setup.exe` обнаруживается внешняя зависимость от `WebView2Loader.dll`.
8. **Автоматический аудит зависимостей Rust (`cargo audit`):**
   - Шаг добавлен в `build-installer.yml` как неблокирующий, пока в репозитории не зафиксирован `installer/src-tauri/Cargo.lock`. Артефакт `build-installer.yml` теперь также выгружает сгенерированный `Cargo.lock`, чтобы его можно было закоммитить.

---

## 4. Рекомендации пользователю

- Включите **Основной пароль (Primary Password)** для защиты `logins.json`.
- Для незнакомых или подозрительных сайтов временно включайте **Режим «Щит»** (без JIT/WASM/WebGL).
- Не используйте профиль `ultra-light` для чувствительных сайтов (интернет-банк, почта) — выбирайте `memory-saver` или `hardened`.
- Для приватных запросов, которые не должны оставлять следов на диске, используйте эфемерные комнаты (`Alt+СКМ` / `Alt+Enter`) или режим `tracelessMode`.
