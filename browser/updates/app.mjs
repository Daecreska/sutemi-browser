import { STORAGE_KEYS, mergeStage3Prefs } from '../shared/state.mjs';
import {
  CHANGELOG_ENTRIES,
  DEFAULT_UPDATE_CONFIG,
  evaluateUpdateCheck,
  sanitizeUpdateConfig,
} from './model.mjs';

function readStage3Prefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.stage3Prefs);
    return mergeStage3Prefs(raw ? JSON.parse(raw) : null);
  } catch {
    return mergeStage3Prefs(null);
  }
}

function writeStage3Prefs(prefs) {
  try {
    localStorage.setItem(STORAGE_KEYS.stage3Prefs, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota / private-mode restrictions
  }
}

function applyTheme(themeId) {
  document.documentElement.setAttribute('data-theme', themeId || 'dark');
}

async function loadUpdateConfig() {
  try {
    const res = await fetch('../../configs/updates/update-config.json', { cache: 'no-store' });
    if (!res.ok) return { ...DEFAULT_UPDATE_CONFIG };
    const json = await res.json();
    return sanitizeUpdateConfig(json);
  } catch {
    return { ...DEFAULT_UPDATE_CONFIG };
  }
}

function renderChangelog() {
  const container = document.getElementById('up-changelog-list');
  if (!container) return;
  container.replaceChildren();

  CHANGELOG_ENTRIES.forEach((entry, idx) => {
    const details = document.createElement('details');
    details.className = 'up-log-item';
    if (idx === 0) details.open = true;

    const summary = document.createElement('summary');
    const caret = document.createElement('span');
    caret.className = 'up-log-caret';
    caret.setAttribute('aria-hidden', 'true');
    caret.textContent = '▸';

    const ver = document.createElement('span');
    ver.className = 'up-log-ver';
    ver.textContent = `SUTEMI ${entry.version}`;

    const title = document.createElement('span');
    title.className = 'up-log-title';
    title.textContent = entry.title;

    const stage = document.createElement('span');
    stage.className = 'up-log-stage';
    stage.textContent = entry.date;

    summary.append(caret, ver, title, stage);

    const list = document.createElement('ul');
    list.className = 'up-log-body';
    for (const item of entry.highlights) {
      const li = document.createElement('li');
      li.textContent = item;
      list.appendChild(li);
    }

    details.append(summary, list);
    container.appendChild(details);
  });
}

function renderCheckStatus(result) {
  const box = document.getElementById('up-check-status');
  const title = document.getElementById('up-status-title');
  const detail = document.getElementById('up-status-detail');
  const hint = document.getElementById('up-status-hint');
  const availableEl = document.getElementById('up-available-ver');
  if (!box || !title || !detail || !hint || !availableEl) return;

  const titlesByStatus = {
    unconfigured: 'Проверка обновлений не настроена',
    'invalid-url': 'Некорректный адрес канала обновлений',
    'network-unavailable': 'Канал обновлений временно недоступен',
    'update-available': 'Найдено подписанное обновление',
    'up-to-date': 'Сверено с подписанным каналом',
  };

  title.textContent = titlesByStatus[result.status] || 'Статус неизвестен';
  detail.textContent = result.detail;
  hint.textContent = result.hint || '';
  availableEl.textContent =
    result.status === 'unconfigured'
      ? 'канал не настроен'
      : result.availableVersion || 'нет данных';
  box.hidden = false;
}

async function init() {
  let prefs = readStage3Prefs();
  applyTheme(prefs.theme);

  const cfg = await loadUpdateConfig();
  const verBadge = document.getElementById('up-version-badge');
  const curVer = document.getElementById('up-current-ver');
  const channelTag = document.getElementById('up-channel-tag');
  if (verBadge) verBadge.textContent = `v${cfg.currentVersion} · Firefox ${cfg.firefoxVersion}`;
  if (curVer) curVer.textContent = cfg.currentVersion;
  if (channelTag) channelTag.textContent = `Канал: ${cfg.channel}`;

  const toggleMeteor = document.getElementById('toggle-meteor');
  const toggleSplash = document.getElementById('toggle-splash');
  const toggleBlink = document.getElementById('toggle-blink');

  const syncToggleInputs = () => {
    if (toggleMeteor) toggleMeteor.checked = Boolean(prefs.meteorShower);
    if (toggleSplash) toggleSplash.checked = Boolean(prefs.showSplash);
    if (toggleBlink) toggleBlink.checked = Boolean(prefs.mascotBlink);
  };
  syncToggleInputs();

  const bindToggle = (el, key) => {
    if (!el) return;
    el.addEventListener('change', () => {
      prefs = mergeStage3Prefs({ ...prefs, [key]: el.checked });
      writeStage3Prefs(prefs);
    });
  };
  bindToggle(toggleMeteor, 'meteorShower');
  bindToggle(toggleSplash, 'showSplash');
  bindToggle(toggleBlink, 'mascotBlink');

  // Live sync with New Tab & Settings across tabs
  window.addEventListener('storage', (ev) => {
    if (ev.key === STORAGE_KEYS.stage3Prefs) {
      prefs = readStage3Prefs();
      applyTheme(prefs.theme);
      syncToggleInputs();
    }
  });

  // Blink preview
  const btnBlink = document.getElementById('btn-preview-blink');
  const lid = document.getElementById('up-blink-lid');
  if (btnBlink && lid) {
    btnBlink.addEventListener('click', () => {
      lid.classList.remove('is-blinking');
      void lid.offsetWidth;
      lid.classList.add('is-blinking');
    });
  }

  // Honest update check
  const btnCheck = document.getElementById('btn-check-updates');
  if (btnCheck) {
    btnCheck.addEventListener('click', async () => {
      btnCheck.disabled = true;
      try {
        if (!cfg.feedUrl) {
          renderCheckStatus(evaluateUpdateCheck(cfg));
          return;
        }
        let payload = null;
        try {
          const resp = await fetch(cfg.feedUrl, { cache: 'no-store' });
          if (resp.ok) payload = await resp.json();
        } catch {
          payload = null;
        }
        renderCheckStatus(evaluateUpdateCheck(cfg, payload));
      } finally {
        btnCheck.disabled = false;
      }
    });
  }

  renderChangelog();
}

init();
