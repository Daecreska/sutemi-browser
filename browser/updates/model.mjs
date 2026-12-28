/**
 * SUTEMI Stage 4 (v0.4) — Pure update model, changelog & honest feed checker.
 * Zero DOM dependencies; tested via `node --test browser/updates/model.test.mjs`.
 */

export const CURRENT_VERSION = '0.4.0';
export const FIREFOX_BASE_VERSION = '162.0.2';

export const DEFAULT_UPDATE_CONFIG = {
  product: 'SUTEMI',
  channel: 'release',
  currentVersion: CURRENT_VERSION,
  firefoxVersion: FIREFOX_BASE_VERSION,
  platform: 'WINNT_x86_64-msvc-x64',
  feedUrl: '',
  releasesPageUrl: '',
  signatureRequired: true,
  signatureFormat: 'mar-rsa-sha384',
  marHashAlgorithm: 'sha512',
  allowUnsignedInstall: false,
};

export const CHANGELOG_ENTRIES = [
  {
    version: '0.4.0',
    title: 'Установщик Windows и система обновлений',
    date: 'Этап 4',
    highlights: [
      'Отдельный лёгкий установщик на Rust + Tauri 2 (per-user, без прав администратора) в %LOCALAPPDATA%\\Programs\\Sutemi.',
      'Атомарная замена файлов через sibling .staging без вложенных дубликатов папок и с сохранением профиля %APPDATA%\\Sutemi.',
      'Экран sutemi://updates с историей изменений, переключателями эффектов и честным статусом канала обновлений.',
      'Шаблоны RSA-подписанных .mar / update.xml для GitHub Releases и уточнённая политика AIControls (PDFAltText, CustomWidgets / generatedWidgets).',
    ],
  },
  {
    version: '0.3.0',
    title: 'Переключаемый ИИ, 4 темы и атмосфера главной',
    date: 'Этап 3',
    highlights: [
      'Отдельный раздел «ИИ-функции» в настройках с главным тумблером и 8 переключателями (по умолчанию выключено, без жёсткой блокировки).',
      'Четыре синхронизируемые темы на CSS-переменных: Dark, Anime Night, Monochrome и Light.',
      'Отключаемый звездопад, след за курсором, заставка запуска и моргание маскота с автопаузой при скрытии вкладки.',
      'Рабочие локальные модули: быстрые команды (Ctrl+K), заметки, «Читать позже» и экспорт/импорт JSON.',
    ],
  },
  {
    version: '0.2.0',
    title: 'Приватность, фильтры и Anime-настройки',
    date: 'Этап 2',
    highlights: [
      'Единая левая навигация настроек в тёмной монохромной эстетике с панорамными баннерами (eye-slice).',
      'Защита GPC, удаление tracking-параметров, строгий WebRTC, контейнеры и профили uBlock Origin (включая инкогнито).',
      'Тюнинг памяти и аппаратного декодирования для систем с ~14 ГБ ОЗУ и встроенной графикой AMD Radeon.',
      'Встроенный редактор позиционирования, кадрирования и виньетки для собственного локального арта.',
    ],
  },
  {
    version: '0.1.0',
    title: 'Базовая сборка SUTEMI на Firefox 162.0.2',
    date: 'Этап 1',
    highlights: [
      'Закреплена стабильная база Mozilla Firefox 162.0.2 (Gecko, MPL-2.0) через zen-browser/surfer.',
      'Отключение телеметрии, Pocket и экспериментов в configs/policies/policies.json и sutemi-defaults.js.',
      'Стартовый New Tab, тема userChrome.css, скрипты локального dev-профиля и GitHub Actions CI для Windows x64.',
    ],
  },
];

export function sanitizeUpdateConfig(raw) {
  const base = { ...DEFAULT_UPDATE_CONFIG };
  if (!raw || typeof raw !== 'object') return base;
  if (typeof raw.currentVersion === 'string' && raw.currentVersion.trim()) {
    base.currentVersion = raw.currentVersion.trim();
  }
  if (typeof raw.firefoxVersion === 'string' && raw.firefoxVersion.trim()) {
    base.firefoxVersion = raw.firefoxVersion.trim();
  }
  if (typeof raw.channel === 'string' && raw.channel.trim()) {
    base.channel = raw.channel.trim();
  }
  if (typeof raw.feedUrl === 'string') {
    base.feedUrl = raw.feedUrl.trim();
  }
  if (typeof raw.releasesPageUrl === 'string') {
    base.releasesPageUrl = raw.releasesPageUrl.trim();
  }
  base.signatureRequired = raw.signatureRequired !== false;
  base.allowUnsignedInstall = false;
  return base;
}

export function isValidHttpsFeedUrl(raw) {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

export function compareSemver(a, b) {
  const parse = (v) =>
    String(v ?? '0.0.0')
      .replace(/^v/i, '')
      .split('.')
      .slice(0, 3)
      .map((part) => {
        const n = Number.parseInt(part, 10);
        return Number.isFinite(n) && n >= 0 ? n : 0;
      });
  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < 3; i += 1) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

/**
 * Evaluates update availability honestly.
 * When `feedUrl` is empty or unconfigured, it NEVER claims the browser is up to date.
 */
export function evaluateUpdateCheck(config, remotePayload = null) {
  const cfg = sanitizeUpdateConfig(config);
  if (!cfg.feedUrl) {
    return {
      status: 'unconfigured',
      availableVersion: null,
      detail:
        'Проверка обновлений пока не настроена: в configs/updates/update-config.json не указан HTTPS-адрес подписанного канала (GitHub Releases update.xml / JSON).',
      hint: 'До публикации канала используйте подписанный установщик новых версий или локальную сборку.',
    };
  }
  if (!isValidHttpsFeedUrl(cfg.feedUrl)) {
    return {
      status: 'invalid-url',
      availableVersion: null,
      detail: 'Указан небезопасный или некорректный адрес канала обновлений (допускается только https://).',
      hint: 'Исправьте поле feedUrl в configs/updates/update-config.json.',
    };
  }
  if (!remotePayload || typeof remotePayload !== 'object' || !remotePayload.version) {
    return {
      status: 'network-unavailable',
      availableVersion: null,
      detail: 'Канал настроен, но ответ с метаданными подписанного обновления сейчас недоступен.',
      hint: 'Проверьте подключение к сети или откройте страницу выпусков вручную.',
    };
  }
  const cmp = compareSemver(remotePayload.version, cfg.currentVersion);
  if (cmp > 0) {
    return {
      status: 'update-available',
      availableVersion: String(remotePayload.version),
      detail: `Доступна новая версия SUTEMI ${remotePayload.version} (текущая: ${cfg.currentVersion}).`,
      hint: 'Установка выполняется только после проверки RSA-подписи .mar и контрольной суммы SHA-512.',
    };
  }
  return {
    status: 'up-to-date',
    availableVersion: cfg.currentVersion,
    detail: `Сверена подпись канала: установлена актуальная версия SUTEMI ${cfg.currentVersion}.`,
    hint: `База Mozilla Firefox ${cfg.firefoxVersion}.`,
  };
}
