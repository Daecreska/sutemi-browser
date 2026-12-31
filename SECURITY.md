# Security Policy — SUTEMI Browser

## Поддерживаемые версии

| Компонент | Версия | Статус поддержки |
| --- | --- | --- |
| SUTEMI (база Mozilla Firefox) | `162.0.2` (ветка `main`) | Активные обновления hardening |
| Установщик Windows (Rust + Tauri 2) | `0.5.x` | Активные обновления hardening |
| Формат паков `.sutemi-pack` | `schemaVersion: 1` | Активные обновления |

## Как сообщить об уязвимости

**Не публикуйте рабочие эксплойты, PoC или уязвимости в публичных Issues.**

1. Используйте **GitHub Security Advisories** в репозитории `Daecreska/sutemi-browser` (вкладка **Security → Report a vulnerability**).
2. Приложите минимальное описание: версия SUTEMI / Windows, шаги воспроизведения, ожидаемый и фактический результат, предполагаемый риск.
3. Ожидаемая реакция: первичное подтверждение — в пределах 7 дней (проект поддерживается как open-source fork); публичное раскрытие согласуется после исправления.

## Область ответственности (Scope)

- **В области:** `configs/`, `browser/`, `sutemi-features/`, `installer/src-tauri/`, `.github/workflows/`, `scripts/`.
- **Уязвимости движка Gecko / SpiderMonkey / NSS:** мы отслеживаем upstream-исправления Mozilla Firefox и обновляем базу через `surfer.json` (`archive.mozilla.org` + SHA-256). Критические проблемы самого Gecko рекомендуется дополнительно сообщать в Mozilla Bugzilla (security).

## Подробная модель угроз

См. [`docs/SECURITY.md`](docs/SECURITY.md) — честный разбор того, от каких угроз SUTEMI защищает, а от каких нет.
