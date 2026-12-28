# Обновления и подпись SUTEMI (MAR + RSA + SmartScreen)

SUTEMI использует **только официальный механизм обновлений Mozilla Firefox / Gecko** — подписанные архивы `.mar` и манифест `update.xml` (шаблон: `configs/updates/update.xml.template`). Самописная криптография и тихие неподписанные установки запрещены.

## 1. Почему проверка сейчас «не настроена»

В `configs/updates/update-config.json` поле `feedUrl` намеренно оставлено пустым (`""`), пока не создан публичный канал GitHub Releases с подписанными `.mar`-пакетами. Страница `sutemi://updates` честно сообщает об этом и **никогда** не показывает ложный статус «У вас последняя версия».

## 2. Генерация RSA-ключей для `.mar` (один раз)

Используйте официальную утилиту `signmar` / NSS (`certutil`) из MozillaBuild или Linux-окружения сборки Gecko:

```bash
# 1. Создать новую NSS-базу для ключей подписи MAR
mkdir -p .mar-signing-nss
certutil -N -d sql:.mar-signing-nss

# 2. Сгенерировать RSA-4096 пару и самоподписанный сертификат подписи MAR
certutil -S -d sql:.mar-signing-nss \
  -n "sutemi-mar-primary" \
  -s "CN=SUTEMI Release Signing" \
  -k rsa -g 4096 -Z SHA384 \
  -t ",,u" -x -v 120 -m 1

# 3. Экспортировать публичный ключ в DER для встраивания в сборку Firefox
#    (engine/modules/libmar/verify/release_primary.der)
certutil -L -d sql:.mar-signing-nss -n "sutemi-mar-primary" -r -o release_primary.der

# 4. Упаковать NSS-базу для безопасного хранения в GitHub Secrets (не коммитить!)
tar -czf mar-nss.tar.gz -C .mar-signing-nss .
base64 -w0 mar-nss.tar.gz > mar-nss.b64
```

> **Важно:** приватный ключ `.mar-signing-nss` **никогда** не попадает в Git. Храните зашифрованную резервную копию офлайн.

## 3. GitHub Secrets для релизного пайплайна

Добавьте в **Settings → Secrets and variables → Actions**:

| Секрет | Назначение |
| --- | --- |
| `MAR_NSS_DB_B64` | Base64-архив NSS-базы с ключом `sutemi-mar-primary` |
| `MAR_NSS_PASSWORD` | Пароль от NSS-базы (если задан при `certutil -N`) |
| `MAR_KEY_NICKNAME` | Имя ключа (например, `sutemi-mar-primary`) |
| `WIN_CODESIGN_CERT_B64` | *(будущее)* PFX-сертификат Windows Authenticode |
| `WIN_CODESIGN_PASSWORD` | *(будущее)* Пароль от PFX-сертификата |

## 4. Подпись `.mar` и публикация `update.xml` на GitHub Releases

1. Соберите полный `.mar` из готовой директории `dist/bin`:
   `mar -C <binDir> -c sutemi-<ver>.unsigned.mar .`
2. Подпишите архив штатным `signmar`:
   `signmar -d sql:.mar-signing-nss -n sutemi-mar-primary -s sutemi-<ver>.unsigned.mar sutemi-<ver>.mar`
3. Посчитайте SHA-512 и размер файла (в байтах):
   - `sha512sum sutemi-<ver>.mar`
   - `stat -c%s sutemi-<ver>.mar` (или `(Get-Item sutemi-<ver>.mar).Length` в PowerShell)
4. Заполните `configs/updates/update.xml.template` → `update.xml`.
5. Опубликуйте `sutemi-<ver>.mar`, `update.xml` и `SHA256SUMS.txt` в GitHub Releases.
6. Пропишите HTTPS-URL на опубликованный `update.xml` (или JSON-обёртку) в `configs/updates/update-config.json` (`feedUrl`).

## 5. Проверка SHA-256 в установщике Windows

При запуске `.github/workflows/build-installer.yml` с параметрами `payload_url` и `payload_sha256` CI скачивает `sutemi-win64-portable.zip` и сверяет контрольную сумму до упаковки. В самом установщике (`installer/src-tauri/src/main.rs`) реализована проверка SHA-256 перед распаковкой и защита от Zip-Slip (`entry.enclosed_name()`).

## 6. Windows Code Signing и SmartScreen (план на публичный релиз)

Без Authenticode-подписи Windows SmartScreen показывает предупреждение «Неизвестный издатель» при первом запуске `sutemi-setup.exe` и `sutemi.exe`. Когда проект выйдет в публичный релиз:

- Оформите сертификат Code Signing (EV или OV) либо облачный сервис подписи (например, **Azure Trusted Signing** для открытых проектов).
- Подписывайте `sutemi.exe`, `sutemi-setup.exe` и ключевые `.dll` через `signtool.exe` с timestamp-сервером (RFC 3161) в GitHub Actions.
- В документации к релизу всегда публикуйте `SHA256SUMS.txt`, чтобы пользователи могли проверить подлинность архива вручную (`Get-FileHash`).
