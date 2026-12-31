/**
 * SUTEMI — Pure decoupled logic for Floating Web Panels & Split View.
 * Zero DOM dependencies; tested directly via `node --test browser/shared/web-panels.test.mjs`.
 *
 * Design goal: replace RAM-heavy Electron desktop apps (Telegram/Discord 500–800 MB each)
 * with lazy-created, auto-suspended Gecko panels sharing one browser engine.
 */

export const PANEL_MIN_WIDTH = 280;
export const PANEL_MAX_WIDTH = 680;
export const PANEL_DEFAULT_WIDTH = 380;

export const DEFAULT_WEB_PANEL_PRESETS = [
  {
    id: 'telegram',
    title: 'Telegram Web',
    url: 'https://web.telegram.org',
    containerName: 'Мессенджеры',
    icon: 'message',
    uaMode: 'mobile',
    width: 380,
    builtin: true,
    lazyCreate: true,
  },
  {
    id: 'discord',
    title: 'Discord Web',
    url: 'https://discord.com/app',
    containerName: 'Игры/Discord',
    icon: 'gamepad',
    uaMode: 'desktop',
    width: 460,
    builtin: true,
    lazyCreate: true,
  },
  {
    id: 'local-ai',
    title: 'Локальный ИИ (Ollama / LM Studio)',
    url: 'http://127.0.0.1:11434',
    containerName: 'Локальный ИИ',
    icon: 'terminal',
    uaMode: 'desktop',
    width: 420,
    builtin: true,
    lazyCreate: true,
    localOnly: true,
  },
  {
    id: 'notes',
    title: 'Заметки / Читать позже',
    url: 'resource://sutemi/newtab/index.html#notes',
    containerName: null,
    icon: 'note',
    uaMode: 'desktop',
    width: 360,
    builtin: true,
    lazyCreate: true,
    internal: true,
  },
];

const INTERNAL_ALLOWED_URLS = new Set([
  'resource://sutemi/newtab/index.html#notes',
  'resource://sutemi/newtab/index.html#readlater',
  'resource://sutemi/settings/index.html',
]);

export function clampPanelWidth(width) {
  const num = Number(width);
  if (!Number.isFinite(num)) return PANEL_DEFAULT_WIDTH;
  return Math.min(PANEL_MAX_WIDTH, Math.max(PANEL_MIN_WIDTH, Math.round(num)));
}

/**
 * Validates Web Panel URLs:
 *  - allows `https://...`
 *  - allows `http://127.0.0.1:...`, `http://localhost:...`, `http://[::1]:...`
 *  - allows explicit internal `resource://sutemi/...` views
 *  - strictly blocks `javascript:`, `data:`, `file:`, `vbscript:`, and remote plain `http://`
 */
export function validateWebPanelUrl(rawUrl, { localOnly = false } = {}) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return { ok: false, error: 'Укажите URL панели.', url: null, isLocal: false };
  }
  const trimmed = rawUrl.trim();
  const lower = trimmed.toLowerCase();

  if (INTERNAL_ALLOWED_URLS.has(trimmed)) {
    return { ok: true, error: null, url: trimmed, isLocal: true, isInternal: true };
  }

  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('file:') ||
    lower.startsWith('vbscript:')
  ) {
    return { ok: false, error: 'Запрещённая схема URL для Web-панели.', url: null, isLocal: false };
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Некорректный формат URL.', url: null, isLocal: false };
  }

  const host = parsed.hostname.toLowerCase();
  const isLoopback = host === '127.0.0.1' || host === 'localhost' || host === '::1' || host === '[::1]';

  if (localOnly && !isLoopback) {
    return {
      ok: false,
      error: 'Панель локального ИИ принимает только http://127.0.0.1 или http://localhost.',
      url: null,
      isLocal: false,
    };
  }

  if (parsed.protocol === 'http:') {
    if (!isLoopback) {
      return {
        ok: false,
        error: 'Для внешних сайтов требуется https://. HTTP разрешён только для 127.0.0.1 / localhost.',
        url: null,
        isLocal: false,
      };
    }
    return { ok: true, error: null, url: parsed.toString(), isLocal: true, isInternal: false };
  }

  if (parsed.protocol === 'https:') {
    return { ok: true, error: null, url: parsed.toString(), isLocal: isLoopback, isInternal: false };
  }

  return { ok: false, error: 'Поддерживаются только https:// или локальный http://.', url: null, isLocal: false };
}

/**
 * Resolves auto-suspend idle minutes for a closed Web Panel.
 * Defaults: 10 min (`balanced`), 3 min (`memory-saver`), 2 min (`ultra-light`), 0 min (`gameMode`).
 */
export function resolvePanelSuspendMinutes({ memoryProfile = 'memory-saver', gameMode = false, userMinutes = null } = {}) {
  if (gameMode) return 0; // Immediate unload (except active WebRTC/audio)
  if (userMinutes !== null && userMinutes !== undefined) {
    const parsed = Number(userMinutes);
    if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 120) {
      return Math.round(parsed);
    }
  }
  if (memoryProfile === 'ultra-light') return 2;
  if (memoryProfile === 'memory-saver') return 3;
  return 10;
}

/**
 * Pure safety check before suspending/unloading a Web Panel browser element.
 * Never kills an active call (WebRTC) or playing audio/media.
 */
export function shouldSuspendPanel(panelState, nowMs, suspendMinutes) {
  if (!panelState || !panelState.created || panelState.open) return false;
  if (panelState.audioPlaying || panelState.webrtcActive) return false;
  if (suspendMinutes <= 0) return true; // Immediate in Game Mode / explicit 0
  const lastClosedAt = Number(panelState.lastClosedAt || 0);
  if (!lastClosedAt) return false;
  return nowMs - lastClosedAt >= suspendMinutes * 60000;
}

export function addCustomWebPanel(panels, { title, url, uaMode = 'desktop', containerName = null } = {}) {
  const safeTitle = String(title || '').trim().slice(0, 48);
  if (!safeTitle) return { ok: false, error: 'Введите название панели.', panels };

  const validation = validateWebPanelUrl(url);
  if (!validation.ok) return { ok: false, error: validation.error, panels };

  const slug = safeTitle
    .toLowerCase()
    .replace(/[^a-z0-9а-яё]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  const id = `custom-${slug || 'panel'}-${panels.length + 1}`;
  const next = [
    ...panels,
    {
      id,
      title: safeTitle,
      url: validation.url,
      containerName: containerName ? String(containerName).trim().slice(0, 32) : null,
      icon: 'globe',
      uaMode: uaMode === 'mobile' ? 'mobile' : 'desktop',
      width: PANEL_DEFAULT_WIDTH,
      builtin: false,
      lazyCreate: true,
    },
  ];
  return { ok: true, error: null, panels: next, createdId: id };
}

/**
 * Split View pure state transitions (ensures second tab is never lost on close).
 */
export function createSplitState({ primaryTabId, secondaryTabId, orientation = 'horizontal', ratio = 0.5 } = {}) {
  if (!primaryTabId || !secondaryTabId || primaryTabId === secondaryTabId) {
    return { active: false, primaryTabId: null, secondaryTabId: null, orientation: 'horizontal', ratio: 0.5 };
  }
  return {
    active: true,
    primaryTabId,
    secondaryTabId,
    orientation: orientation === 'vertical' ? 'vertical' : 'horizontal',
    ratio: clampSplitRatio(ratio),
  };
}

export function clampSplitRatio(ratio) {
  const num = Number(ratio);
  if (!Number.isFinite(num)) return 0.5;
  return Math.min(0.8, Math.max(0.2, Math.round(num * 100) / 100));
}

export function swapSplitTabs(state) {
  if (!state?.active) return state;
  return {
    ...state,
    primaryTabId: state.secondaryTabId,
    secondaryTabId: state.primaryTabId,
  };
}

export function toggleSplitOrientation(state) {
  if (!state?.active) return state;
  return {
    ...state,
    orientation: state.orientation === 'horizontal' ? 'vertical' : 'horizontal',
  };
}

export function closeSplitState(state) {
  if (!state?.active) {
    return {
      state: { active: false, primaryTabId: null, secondaryTabId: null, orientation: 'horizontal', ratio: 0.5 },
      restoredTabIds: [],
    };
  }
  return {
    state: { active: false, primaryTabId: null, secondaryTabId: null, orientation: state.orientation, ratio: state.ratio },
    restoredTabIds: [state.primaryTabId, state.secondaryTabId].filter(Boolean),
  };
}
