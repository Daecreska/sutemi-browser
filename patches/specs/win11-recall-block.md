# Спецификация патча `0007-win11-recall-block` (Windows 11 Recall)

**Статус:** `spec-ready` (реальный `.patch` генерируется против `engine/widget/windows/nsWindow.cpp` после распаковки Firefox `162.0.2` в CI или на Windows).

## Цель
Защитить окна браузера **SUTEMI** от захвата **Microsoft Recall** (и аналогичных системных скриншот-сервисов Windows 11) с помощью штатного Win32 API:

```cpp
// Requires Windows 10 v2004+ / Windows 11 (SDK defines WDA_EXCLUDEFROMCAPTURE = 0x00000011)
SetWindowDisplayAffinity(hwnd, WDA_EXCLUDEFROMCAPTURE);
```

## Режимы (pref `sutemi.privacy.recall_protection`)
| Значение | Поведение |
| --- | --- |
| `0` (`off`) | `SetWindowDisplayAffinity(hwnd, WDA_NONE)` — стандартный захват экрана |
| `1` (`private`, **по умолчанию**) | `WDA_EXCLUDEFROMCAPTURE` только для приватных окон (`IsPrivateBrowsing()`) |
| `2` (`always`) | `WDA_EXCLUDEFROMCAPTURE` для всех верхнеуровневых окон браузера |

## Место врезки в Firefox
- `widget/windows/nsWindow.cpp` — при создании/инициализации `HWND` окна (`nsWindow::Create`) и при изменении pref (слушатель `Preferences::RegisterCallback` на `sutemi.privacy.recall_protection`).
- Проверять возвращаемое значение `BOOL ok = ::SetWindowDisplayAffinity(...)`; на старых сборках Windows (до 2004) безопасно логировать предупреждение и **не** падать.
- **Не** ломать рендеринг внутри самого окна и не трогать системный реестр/службы ОС.

## Честное предупреждение пользователю (UI уже отображает!)
При включении `WDA_EXCLUDEFROMCAPTURE` окно браузера будет отображаться **чёрным прямоугольником** на скриншотах Windows, при демонстрации экрана в **Discord**, записи в **OBS** и инструментах удалённого рабочего стола.
