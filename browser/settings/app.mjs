import {
  AI_CHATBOT_PROVIDERS,
  AI_FEATURES,
  AI_MODE_SOURCES,
  DEFAULT_SETTINGS,
  DOH_PROVIDERS,
  GOOGLE_LANG_OPTIONS,
  HISTORY_LIMITS,
  MEMORY_MODES,
  RECALL_MODES,
  SETTINGS_SECTIONS,
  SITE_THEME_MODES,
  SLEEP_IDLE_OPTIONS,
  WEBRTC_MODES,
  addDomainToList,
  buildUserJsOverrides,
  filterContentPresets,
  getAiPrivacyContract,
  getMemoryProfile,
  removeDomainFromList,
  sanitizeDomain,
  validateLocalAiEndpoint,
} from './model.mjs';
import {
  ART_SLOTS,
  buildArtPreviewStyles,
  optimizeLocalImageFile,
  rotateSlot90,
  sanitizeArtConfig,
} from './art-editor.mjs';
import {
  DEFAULT_STAGE3_PREFS,
  STORAGE_KEYS,
  THEMES,
  mergeStage3Prefs,
} from '../shared/state.mjs';

const DEFAULT_BANNER_SRC = './assets/banner-eye-slice-placeholder.svg';

const ICON_PATHS = {
  sliders: ['M4 7h10', 'M18 7h2', 'M16 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4z', 'M4 17h4', 'M12 17h8', 'M10 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4z'],
  palette: ['M12 3a9 9 0 1 0 0 18c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.3-.3-.3-.5-.8-.5-1.2 0-1.1.9-2 2-2h2.3A4.7 4.7 0 0 0 21 9.8C21 6 17 3 12 3z'],
  home: ['M3 10.5 12 3l9 7.5', 'M5 9.5V21h14V9.5'],
  layers: ['M12 3 2 8l10 5 10-5-10-5z', 'M2 13l10 5 10-5', 'M2 18l10 5 10-5'],
  filter: ['M3 5h18l-7 8v6l-4-2v-4L3 5z'],
  shield: ['M12 3l8 4v5c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V7l8-4z'],
  sparkle: ['M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4L12 3z'],
  zap: ['M13 2L4 14h7l-1 8 9-12h-7l1-8z'],
  search: ['M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z', 'M21 21l-4.3-4.3'],
  puzzle: ['M14 3h-4v3H7v4H4v4h3v4h3v3h4v-3h3v-4h3v-4h-3V6h-3V3z'],
  download: ['M12 3v12', 'M7 10l5 5 5-5', 'M5 21h14'],
  refresh: ['M21 12a9 9 0 1 1-2.6-6.4L21 8', 'M21 3v5h-5'],
};

function createIcon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.5');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of ICON_PATHS[name] ?? ICON_PATHS.sliders) {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', d);
    svg.appendChild(p);
  }
  return svg;
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.settings);
    if (!raw) return structuredClone(DEFAULT_SETTINGS);
    const parsed = JSON.parse(raw);
    return {
      ...structuredClone(DEFAULT_SETTINGS),
      ...parsed,
      aiFeatures: { ...DEFAULT_SETTINGS.aiFeatures, ...(parsed.aiFeatures || {}) },
    };
  } catch {
    return structuredClone(DEFAULT_SETTINGS);
  }
}

function loadStage3() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.stage3Prefs);
    return raw ? mergeStage3Prefs(JSON.parse(raw)) : { ...DEFAULT_STAGE3_PREFS };
  } catch {
    return { ...DEFAULT_STAGE3_PREFS };
  }
}

let state = loadState();
let stage3 = loadStage3();
let activeSection = 'ai';
let activeArtSlot = 'settings-banner';
let filterQuery = '';
let uboCatalog = [];
let containersCatalog = [];
let customFiltersSnippet = '';

const navEl = document.getElementById('sidebar-nav');
const bannerEl = document.getElementById('section-banner');
const bannerImg = document.getElementById('section-banner-img');
const bannerVig = document.getElementById('section-banner-vignette');
const bannerTitle = document.getElementById('section-banner-title');
const plainHeader = document.getElementById('section-plain-header');
const plainTitle = document.getElementById('section-plain-title');
const bodyEl = document.getElementById('section-body');
const toastEl = document.getElementById('st-toast');
const exportBtn = document.getElementById('btn-export-userjs');

let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2600);
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(state));
  } catch {
    showToast('Недостаточно места в localStorage.');
  }
}

function persistStage3(patch) {
  stage3 = mergeStage3Prefs({ ...stage3, ...patch });
  document.documentElement.dataset.theme = stage3.theme;
  try {
    localStorage.setItem(STORAGE_KEYS.stage3Prefs, JSON.stringify(stage3));
  } catch {
    showToast('Недостаточно места в localStorage.');
  }
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function makeCard(title, desc) {
  const card = el('section', 'st-card');
  const header = el('div', 'st-card-header');
  const textBox = el('div');
  textBox.appendChild(el('h2', 'st-card-title', title));
  if (desc) textBox.appendChild(el('p', 'st-card-desc', desc));
  header.appendChild(textBox);
  card.appendChild(header);
  const rows = el('div', 'st-rows');
  card.appendChild(rows);
  return { card, header, rows };
}

function makeToggleRow({ label, hint, pref, tag, checked, disabled = false, onChange }) {
  const row = el('div', `st-row${disabled ? ' is-disabled' : ''}`);
  const text = el('div', 'st-row-text');
  const lblLine = el('div', 'st-row-label');
  lblLine.appendChild(el('span', '', label));
  if (tag) lblLine.appendChild(el('span', 'st-status-tag', tag));
  if (pref) lblLine.appendChild(el('span', 'st-code', pref));
  text.appendChild(lblLine);
  if (hint) text.appendChild(el('p', 'st-row-hint', hint));

  const toggle = document.createElement('input');
  toggle.type = 'checkbox';
  toggle.className = 'st-switch';
  toggle.checked = Boolean(checked);
  toggle.disabled = Boolean(disabled);
  toggle.setAttribute('aria-label', label);
  toggle.addEventListener('change', () => onChange(toggle.checked));

  row.appendChild(text);
  row.appendChild(toggle);
  return row;
}

function makeSelectRow({ label, hint, pref, tag, options, value, disabled = false, onChange }) {
  const row = el('div', `st-row${disabled ? ' is-disabled' : ''}`);
  const text = el('div', 'st-row-text');
  const lblLine = el('div', 'st-row-label');
  lblLine.appendChild(el('span', '', label));
  if (tag) lblLine.appendChild(el('span', 'st-status-tag', tag));
  if (pref) lblLine.appendChild(el('span', 'st-code', pref));
  text.appendChild(lblLine);
  if (hint) text.appendChild(el('p', 'st-row-hint', hint));

  const select = document.createElement('select');
  select.className = 'st-select';
  select.disabled = Boolean(disabled);
  select.setAttribute('aria-label', label);
  for (const opt of options) {
    const o = document.createElement('option');
    o.value = String(opt.id);
    o.textContent = opt.label;
    o.selected = String(opt.id) === String(value);
    select.appendChild(o);
  }
  select.addEventListener('change', () => onChange(select.value));

  row.appendChild(text);
  row.appendChild(select);
  return row;
}

function applyBanner(section) {
  const showBanner = Boolean(section.banner);
  bannerEl.hidden = !showBanner;
  plainHeader.hidden = showBanner;
  if (showBanner) {
    bannerTitle.textContent = section.label;
    const slotKey = section.id === 'privacy' ? 'privacy-banner' : 'settings-banner';
    const cfg = sanitizeArtConfig(state.artSlots?.[slotKey]);
    const styles = buildArtPreviewStyles(cfg);
    bannerImg.src = cfg.dataUrl || DEFAULT_BANNER_SRC;
    bannerImg.dataset.defaultArt = String(!cfg.dataUrl);
    bannerImg.style.objectPosition = styles.objectPosition;
    bannerImg.style.transform = styles.transform;
    bannerImg.style.setProperty('--sutemi-user-filter', styles.filter === 'none' ? '' : styles.filter);
    bannerVig.style.opacity = styles.vignetteOpacity;
  } else {
    plainTitle.textContent = section.label;
  }
}

function renderSidebar() {
  navEl.textContent = '';
  for (const section of SETTINGS_SECTIONS) {
    const btn = el('button', 'st-nav-item');
    btn.type = 'button';
    btn.dataset.section = section.id;
    if (section.id === activeSection) btn.setAttribute('aria-current', 'page');
    btn.appendChild(createIcon(section.icon));
    btn.appendChild(el('span', '', section.label));
    btn.addEventListener('click', () => { activeSection = section.id; renderAll(); });
    navEl.appendChild(btn);
  }
}

function renderThemePicker() {
  const { card, rows } = makeCard(
    'Тема оформления (5 тем на CSS-переменных)',
    'Мгновенно синхронизируется с главной страницей SUTEMI New Tab, включая Midnight Lavender (#b4a0f5).',
  );
  const grid = el('div', 'st-theme-grid');
  for (const t of THEMES) {
    const btn = el('button', 'st-theme-card');
    btn.type = 'button';
    btn.setAttribute('aria-pressed', String(stage3.theme === t.id));
    const swatch = el('div', 'st-theme-swatch');
    swatch.style.background = t.swatchBg;
    const bar1 = el('span', 'st-theme-bar');
    bar1.style.background = t.swatchSurface;
    bar1.style.width = '48%';
    const bar2 = el('span', 'st-theme-bar');
    bar2.style.background = t.swatchAccent;
    bar2.style.width = '28%';
    swatch.append(bar1, bar2);
    btn.append(swatch, el('div', 'st-theme-name', t.label), el('div', 'st-theme-desc', t.description));
    btn.addEventListener('click', () => {
      persistStage3({ theme: t.id });
      showToast(`Применена тема: ${t.label}`);
      renderAll();
    });
    grid.appendChild(btn);
  }
  rows.appendChild(grid);
  rows.appendChild(
    makeSelectRow({
      label: 'Цветовая схема сайтов (prefers-color-scheme)',
      tag: 'Native pref',
      pref: 'layout.css.prefers-color-scheme.content-override',
      hint: 'Определяет, открываются ли Google Поиск, Картинки и другие сайты в тёмной (0) или светлой (1) теме.',
      options: SITE_THEME_MODES,
      value: state.siteThemeMode,
      onChange: (val) => { state.siteThemeMode = val; persist(); showToast('Режим темы сайтов сохранён. Нажмите «Экспорт user.js».'); },
    }),
  );
  return card;
}

function renderArtEditor() {
  const { card, rows } = makeCard(
    'Редактор кастомного арта',
    'Локальные изображения оптимизируются в WebP под лимиты VRAM/RAM и никогда не попадают в репозиторий.',
  );
  const editor = el('div', 'st-art-editor');
  const slotSelectRow = el('div', 'st-art-actions');
  const slotSelect = document.createElement('select');
  slotSelect.className = 'st-select';
  slotSelect.setAttribute('aria-label', 'Слот изображения');
  for (const slot of ART_SLOTS) {
    const opt = document.createElement('option');
    opt.value = slot.id;
    opt.textContent = `${slot.label} (макс. ${slot.maxWidth}×${slot.maxHeight} WebP)`;
    opt.selected = slot.id === activeArtSlot;
    slotSelect.appendChild(opt);
  }
  slotSelect.addEventListener('change', () => { activeArtSlot = slotSelect.value; renderAll(); });

  const cfg = sanitizeArtConfig(state.artSlots?.[activeArtSlot]);
  const updateCfg = (patch) => {
    state.artSlots = { ...state.artSlots, [activeArtSlot]: sanitizeArtConfig({ ...cfg, ...patch }) };
    persist();
    renderAll();
  };

  const fileLabel = el('label', 'st-btn', 'Загрузить файл');
  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.className = 'st-file-input';
  fileInput.accept = 'image/avif,image/webp,image/png,image/jpeg';
  fileInput.setAttribute('aria-label', 'Загрузить локальный арт');
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    try {
      const optimized = await optimizeLocalImageFile(file, activeArtSlot);
      updateCfg({ dataUrl: optimized.dataUrl });
      showToast(`Сохранено в WebP: ${optimized.width}×${optimized.height} (~${Math.round(optimized.approxBytes / 1024)} КБ)`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Ошибка обработки файла.');
    }
  });
  fileLabel.appendChild(fileInput);

  const rotateBtn = el('button', 'st-btn', `Повернуть 90° (${cfg.rotation}°)`);
  rotateBtn.type = 'button';
  rotateBtn.addEventListener('click', () => updateCfg(rotateSlot90(cfg)));

  const resetBtn = el('button', 'st-btn', 'Сбросить слот');
  resetBtn.type = 'button';
  resetBtn.addEventListener('click', () => {
    const next = { ...state.artSlots };
    delete next[activeArtSlot];
    state.artSlots = next;
    persist();
    renderAll();
    showToast('Слот возвращён к оригинальному SVG-плейсхолдеру.');
  });

  slotSelectRow.append(slotSelect, fileLabel, rotateBtn, resetBtn);

  const preview = el('div', 'st-art-preview');
  const previewImg = document.createElement('img');
  previewImg.src = cfg.dataUrl || DEFAULT_BANNER_SRC;
  previewImg.dataset.defaultArt = String(!cfg.dataUrl);
  previewImg.alt = 'Предпросмотр кастомного арта';
  const pStyles = buildArtPreviewStyles(cfg);
  previewImg.style.objectPosition = pStyles.objectPosition;
  previewImg.style.transform = pStyles.transform;
  previewImg.style.setProperty('--sutemi-user-filter', pStyles.filter === 'none' ? '' : pStyles.filter);
  const previewVig = el('div', 'st-art-preview-vig');
  previewVig.style.opacity = pStyles.vignetteOpacity;
  preview.append(previewImg, previewVig);

  const sliders = el('div', 'st-art-controls');
  for (const spec of [
    { key: 'focusX', label: `Фокус X (${cfg.focusX}%)`, min: 0, max: 100, step: 1 },
    { key: 'focusY', label: `Фокус Y (${cfg.focusY}%)`, min: 0, max: 100, step: 1 },
    { key: 'zoom', label: `Масштаб (${cfg.zoom.toFixed(2)}×)`, min: 1, max: 2.5, step: 0.05 },
    { key: 'dim', label: `Затемнение (${cfg.dim}%)`, min: 0, max: 80, step: 1 },
    { key: 'blur', label: `Размытие (${cfg.blur}px)`, min: 0, max: 16, step: 1 },
    { key: 'vignette', label: `Виньетка (${cfg.vignette}%)`, min: 0, max: 100, step: 1 },
  ]) {
    const field = el('label', 'st-slider-field', spec.label);
    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(spec.min);
    input.max = String(spec.max);
    input.step = String(spec.step);
    input.value = String(cfg[spec.key]);
    input.addEventListener('change', () => updateCfg({ [spec.key]: Number(input.value) }));
    field.appendChild(input);
    sliders.appendChild(field);
  }

  const monoRow = makeToggleRow({
    label: 'Ч/Б-фильтр (Monochrome)',
    hint: 'Приглушает яркие цвета в единую тёмную эстетику SUTEMI.',
    checked: cfg.monochrome,
    onChange: (val) => updateCfg({ monochrome: val }),
  });

  editor.append(slotSelectRow, preview, sliders);
  rows.append(editor, monoRow);
  return card;
}

function renderAiSection() {
  const frag = document.createDocumentFragment();
  const master = Boolean(state.aiMasterEnabled);
  const contract = getAiPrivacyContract(state.aiModeSource);

  const aiModeCard = makeCard(
    '«Режим ИИ» (Google udm=50 без локальной истории / локальный Ollama)',
    'Выделенный режим с эфемерным контейнером «ИИ (Без истории)» и честной моделью приватности.',
  );
  const wipeBtn = el('button', 'st-btn st-btn--danger', 'Стереть ИИ-сессию');
  wipeBtn.type = 'button';
  wipeBtn.addEventListener('click', () => {
    const bridge = window.SutemiBridge;
    if (bridge && typeof bridge.wipeAiSession === 'function') {
      bridge.wipeAiSession();
      showToast('ИИ-сессия, cookies, кэш и хранилища контейнера очищены.');
    } else {
      showToast('Очистка контейнера «ИИ (Без истории)» доступна внутри привилегированной сборки SUTEMI (SutemiSearchAi.sys.mjs).');
    }
  });
  aiModeCard.header.appendChild(wipeBtn);

  aiModeCard.rows.append(
    makeSelectRow({
      label: 'Источник «Режима ИИ»',
      pref: 'sutemi.aiMode.source',
      options: AI_MODE_SOURCES,
      value: state.aiModeSource,
      onChange: (val) => { state.aiModeSource = val; persist(); renderAll(); },
    }),
    makeToggleRow({
      label: 'Не сохранять историю и формы в Режиме ИИ',
      tag: 'Module cleanup',
      pref: 'sutemi.aiMode.noHistory',
      hint: 'Не нативное свойство contextualIdentities: очистку истории/cookies выполняет запущенный SutemiSearchAi.sys.mjs (иначе — fallback в приватное окно).',
      checked: state.aiNoHistory,
      onChange: (val) => { state.aiNoHistory = val; persist(); },
    }),
    makeToggleRow({
      label: 'Изолировать от основного Google-аккаунта',
      tag: 'Container',
      pref: 'sutemi.aiMode.isolateGoogleAccount',
      hint: 'Использует отдельный userContextId («ИИ (Без истории)»), без ваших обычных Google cookies.',
      checked: state.aiIsolateGoogleAccount,
      onChange: (val) => { state.aiIsolateGoogleAccount = val; persist(); },
    }),
    makeToggleRow({
      label: 'Автоматически очищать cookies/кэш при закрытии вкладки',
      tag: 'TabClose wipe',
      pref: 'sutemi.aiMode.clearOnTabClose',
      checked: state.aiClearOnTabClose,
      onChange: (val) => { state.aiClearOnTabClose = val; persist(); },
    }),
    makeToggleRow({
      label: 'Скрывать AI Overviews в обычной выдаче Google',
      tag: 'uBO optional',
      pref: 'sutemi.google.search.hideAiOverviews',
      hint: 'Не скрывает отдельную вкладку Режима ИИ (udm=50).',
      checked: state.hideGoogleAiOverviews,
      onChange: (val) => { state.hideGoogleAiOverviews = val; persist(); },
    }),
    makeToggleRow({
      label: 'Разрешить удалённый HTTPS-сервер для локального ИИ',
      pref: 'sutemi.aiMode.allowRemoteHttps',
      hint: 'По умолчанию разрешены только 127.0.0.1 / localhost (Ollama, LM Studio).',
      checked: state.aiAllowRemoteHttps,
      onChange: (val) => { state.aiAllowRemoteHttps = val; persist(); renderAll(); },
    }),
  );

  const localEndpointRow = el('div', 'st-inline-form');
  const localInput = el('input', 'st-input st-input--wide');
  localInput.type = 'text';
  localInput.placeholder = 'http://127.0.0.1:11434';
  localInput.value = state.aiCustomServerUrl;
  localInput.setAttribute('aria-label', 'URL локального сервера Ollama или LM Studio');
  localInput.addEventListener('change', () => {
    const check = validateLocalAiEndpoint(localInput.value, { allowRemoteHttps: Boolean(state.aiAllowRemoteHttps) });
    if (!check.ok) {
      showToast(check.error);
      return;
    }
    state.aiCustomServerUrl = check.url;
    persist();
    renderAll();
    showToast(`Адрес ИИ-сервера сохранён: ${check.url}`);
  });
  localEndpointRow.appendChild(localInput);
  aiModeCard.rows.appendChild(localEndpointRow);

  const localCheck = validateLocalAiEndpoint(state.aiCustomServerUrl, {
    allowRemoteHttps: Boolean(state.aiAllowRemoteHttps),
  });
  if (!localCheck.ok) {
    aiModeCard.card.appendChild(el('p', 'st-warn', localCheck.error));
  }
  aiModeCard.card.appendChild(
    el('p', contract.serverSeesQuery ? 'st-warn' : 'st-note-box', `${contract.title}: ${contract.summary}`),
  );
  frag.appendChild(aiModeCard.card);

  const masterCard = makeCard(
    'ИИ-функции Firefox 162.0.2 (AIControls · Locked: false)',
    'По умолчанию все функции выключены ("blocked"), но НЕ заблокированы намертво — вы можете включить любую обратно.',
  );
  masterCard.rows.appendChild(
    makeToggleRow({
      label: 'Разрешить ИИ-функции (главный тумблер)',
      tag: master ? 'available' : 'blocked',
      pref: 'browser.ai.control.default',
      hint: 'Переключает политику между "blocked" (выкл по умолчанию) и "available" (доступно пользователю).',
      checked: master,
      onChange: (val) => { state.aiMasterEnabled = val; persist(); renderAll(); },
    }),
  );
  masterCard.card.appendChild(
    el(
      'p',
      'st-note-box',
      'Честное примечание: при переключении ИИ-функций в «Выкл» ("blocked") Firefox сам удаляет скачанные локальные модели с диска. При включении чат-бота в сайдбаре ваши запросы уходят только выбранному вами провайдеру (или на локальный сервер, например Ollama).',
    ),
  );
  frag.appendChild(masterCard.card);

  const listCard = makeCard(
    'Отдельные переключатели ИИ-функций',
    master ? 'Выберите нужные функции и нажмите «Экспорт user.js», чтобы применить в профиле.' : 'Включите главный тумблер выше, чтобы разблокировать индивидуальные переключатели.',
  );
  for (const feat of AI_FEATURES) {
    const enabled = Boolean(state.aiFeatures?.[feat.id]);
    listCard.rows.appendChild(
      makeToggleRow({
        label: feat.label,
        tag: master && enabled ? 'available' : 'blocked',
        pref: feat.prefKey,
        hint: feat.hint,
        checked: master && enabled,
        disabled: !master,
        onChange: (val) => {
          state.aiFeatures = { ...state.aiFeatures, [feat.id]: val };
          persist();
          renderAll();
        },
      }),
    );
  }
  frag.appendChild(listCard.card);

  const chatCard = makeCard('Провайдер чат-бота в сайдбаре', 'Используется только когда включены главный тумблер и «Чат-бот в сайдбаре».');
  const chatbotEnabled = master && Boolean(state.aiFeatures?.sidebarChatbot);
  chatCard.rows.appendChild(
    makeSelectRow({
      label: 'Провайдер или локальный сервер',
      pref: 'browser.ml.chat.provider',
      options: AI_CHATBOT_PROVIDERS,
      value: state.aiChatbotProvider,
      disabled: !chatbotEnabled,
      onChange: (val) => { state.aiChatbotProvider = val; persist(); renderAll(); },
    }),
  );
  if (state.aiChatbotProvider === 'custom-local') {
    const customRow = el('div', 'st-inline-form');
    const urlInput = el('input', 'st-input st-input--wide');
    urlInput.type = 'text';
    urlInput.placeholder = 'http://127.0.0.1:11434';
    urlInput.value = state.aiCustomServerUrl;
    urlInput.disabled = !chatbotEnabled;
    urlInput.addEventListener('change', () => {
      const check = validateLocalAiEndpoint(urlInput.value, { allowRemoteHttps: Boolean(state.aiAllowRemoteHttps) });
      if (!check.ok) {
        showToast(check.error);
        return;
      }
      state.aiCustomServerUrl = check.url;
      persist();
    });
    customRow.appendChild(urlInput);
    chatCard.rows.appendChild(customRow);
  }
  frag.appendChild(chatCard.card);
  return frag;
}

function renderNewTabSection() {
  const frag = document.createDocumentFragment();
  const fx = makeCard(
    'Атмосфера и анимации главной страницы (Stage 3)',
    'Все эффекты работают на CSS transform/opacity, автоматически ставятся на паузу в фоне и уважают Reduce Motion.',
  );
  fx.rows.append(
    makeToggleRow({
      label: 'Звёзды на фоне',
      checked: stage3.showStars,
      onChange: (v) => { persistStage3({ showStars: v }); },
    }),
    makeToggleRow({
      label: 'Мягкий звездопад',
      checked: stage3.meteorShower,
      onChange: (v) => { persistStage3({ meteorShower: v }); },
    }),
    makeToggleRow({
      label: 'Лёгкий след за курсором',
      hint: 'Опциональные затухающие точки без тяжёлых canvas-циклов.',
      checked: stage3.cursorTrail,
      onChange: (v) => { persistStage3({ cursorTrail: v }); },
    }),
    makeToggleRow({
      label: 'Моргание маскота',
      hint: 'Плавный blink-эффект на левой панели (кнопка предпросмотра есть в New Tab → «Настроить»).',
      checked: stage3.mascotBlink,
      onChange: (v) => { persistStage3({ mascotBlink: v }); },
    }),
    makeToggleRow({
      label: 'Короткая заставка запуска',
      hint: 'Мгновенно затухает без искусственной задержки старта браузера.',
      checked: stage3.showSplash,
      onChange: (v) => { persistStage3({ showSplash: v }); },
    }),
    makeToggleRow({
      label: 'Глобальная пауза анимаций',
      checked: stage3.animationsPaused,
      onChange: (v) => { persistStage3({ animationsPaused: v }); },
    }),
  );
  frag.appendChild(fx.card);

  const tools = makeCard('Модули главной страницы', 'Работают локально в профиле без облака и внешних CDN.');
  tools.rows.appendChild(
    el('p', 'st-row-hint st-row-hint--pad', 'На главной странице доступны: Быстрые команды (>_ / Ctrl+K), Заметки и «Читать позже» с экспортом и импортом в JSON.'),
  );
  frag.appendChild(tools.card);
  return frag;
}

function renderFiltersSection() {
  const frag = document.createDocumentFragment();
  const stats = makeCard(
    'Статистика блокировок (реальный источник)',
    'Счётчики не симулируются: реальная статистика доступна напрямую в панели uBlock Origin.',
  );
  const grid = el('div', 'st-stats-grid');
  for (const item of [
    { label: 'Заблокировано uBlock Origin', value: 'недоступно в preview (откройте uBO)' },
    { label: 'Режим установки uBO', value: 'normal_installed · navbar · incognito' },
    { label: 'Активных пресетов фильтров', value: String(state.enabledFilterPresets.length) },
  ]) {
    const box = el('div', 'st-stat-box');
    box.append(el('div', 'st-stat-label', item.label), el('div', 'st-stat-value', item.value));
    grid.appendChild(box);
  }
  stats.rows.appendChild(grid);
  frag.appendChild(stats.card);

  const filtersCard = makeCard(
    'Пресеты фильтров контента (на базе uBlock Origin)',
    'Собственный блокировщик не создаётся. Защищённые хосты Google (gstatic.com, googleusercontent.com, encrypted-tbn0..3.gstatic.com) никогда не блокируются; AI Overviews вынесен в отдельный опциональный пресет.',
  );
  const copyBtn = el('button', 'st-btn', 'Скопировать фильтры uBO');
  copyBtn.type = 'button';
  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(customFiltersSnippet || '');
      showToast('Скопированы правила configs/ublock/sutemi-custom-filters.txt');
    } catch {
      showToast('Не удалось скопировать — откройте configs/ublock/sutemi-custom-filters.txt.');
    }
  });
  filtersCard.header.appendChild(copyBtn);

  const searchWrap = el('div', 'st-inline-form');
  const searchInput = el('input', 'st-input st-input--wide');
  searchInput.type = 'search';
  searchInput.placeholder = 'Поиск по фильтрам (YouTube, cookie, ИИ...)';
  searchInput.value = filterQuery;
  searchInput.addEventListener('input', () => {
    filterQuery = searchInput.value;
    renderAll();
    const restored = bodyEl.querySelector('input[type="search"]');
    if (restored) {
      restored.focus();
      restored.setSelectionRange(filterQuery.length, filterQuery.length);
    }
  });
  searchWrap.appendChild(searchInput);
  filtersCard.rows.appendChild(searchWrap);

  const visiblePresets = filterContentPresets(uboCatalog, filterQuery);
  if (visiblePresets.length === 0) {
    filtersCard.rows.appendChild(el('p', 'st-row-hint st-row-hint--pad', 'Фильтры по запросу не найдены.'));
  } else {
    for (const preset of visiblePresets) {
      const enabled = state.enabledFilterPresets.includes(preset.id);
      filtersCard.rows.appendChild(
        makeToggleRow({
          label: preset.title,
          tag: `uBO · ${preset.category}`,
          hint: preset.description,
          checked: enabled,
          onChange: (val) => {
            const set = new Set(state.enabledFilterPresets);
            if (val) set.add(preset.id);
            else set.delete(preset.id);
            state.enabledFilterPresets = [...set];
            persist();
            renderAll();
          },
        }),
      );
    }
  }
  frag.appendChild(filtersCard.card);

  const exc = makeCard('Исключения по доменам', 'Домены, на которых вы хотите отключить агрессивную фильтрацию в uBO.');
  const excForm = el('form', 'st-inline-form');
  const excInput = el('input', 'st-input st-input--wide');
  excInput.placeholder = 'example.com';
  const excAdd = el('button', 'st-btn st-btn--primary', 'Добавить');
  excAdd.type = 'submit';
  excForm.append(excInput, excAdd);
  excForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const res = addDomainToList(state.filterExceptions, excInput.value);
    if (!res.ok) return showToast(res.error);
    state.filterExceptions = res.list;
    persist();
    renderAll();
  });
  exc.rows.appendChild(excForm);
  const chipList = el('div', 'st-chip-list');
  if (state.filterExceptions.length === 0) {
    chipList.appendChild(el('span', 'st-row-hint', 'Исключений пока нет.'));
  } else {
    for (const dom of state.filterExceptions) {
      const chip = el('span', 'st-chip', dom);
      const del = el('button', 'st-chip-del', '×');
      del.type = 'button';
      del.setAttribute('aria-label', `Удалить исключение ${dom}`);
      del.addEventListener('click', () => {
        state.filterExceptions = removeDomainFromList(state.filterExceptions, dom);
        persist();
        renderAll();
      });
      chip.appendChild(del);
      chipList.appendChild(chip);
    }
  }
  exc.rows.appendChild(chipList);
  frag.appendChild(exc.card);
  return frag;
}

function renderPrivacySection() {
  const frag = document.createDocumentFragment();

  const tracking = makeCard('Трекинг и URL', 'Проверено под Firefox 162.0.2. Мёртвый Do Not Track (удалён в Firefox 135) намеренно исключён.');
  tracking.rows.append(
    makeToggleRow({
      label: 'Global Privacy Control (GPC)',
      tag: 'Native pref',
      pref: 'privacy.globalprivacycontrol.enabled',
      hint: 'Запрашивает у сайтов не продавать и не передавать ваши данные (замена устаревшему DNT).',
      checked: state.gpcEnabled,
      onChange: (v) => { state.gpcEnabled = v; persist(); },
    }),
    makeToggleRow({
      label: 'Очистка tracking-параметров в URL',
      tag: 'Native pref',
      pref: 'privacy.query_stripping.enabled',
      hint: 'Удаляет utm_*, fbclid, gclid и похожие метки из переходов.',
      checked: state.queryStripping,
      onChange: (v) => { state.queryStripping = v; persist(); },
    }),
    makeToggleRow({
      label: 'Bounce Tracking Protection',
      tag: 'Native pref',
      pref: 'privacy.bounceTrackingProtection.mode',
      hint: 'Автоматически чистит cookies и данные сайтов-посредников при редирект-трекинге.',
      checked: state.bounceTracking,
      onChange: (v) => { state.bounceTracking = v; persist(); },
    }),
    makeToggleRow({
      label: 'Сокращение Referer между доменами',
      tag: 'Native pref',
      pref: 'network.http.referer.XOriginTrimmingPolicy',
      hint: 'Отправляет только origin (scheme+host) при переходах на сторонние сайты.',
      checked: state.refererTrimming,
      onChange: (v) => { state.refererTrimming = v; persist(); },
    }),
    makeToggleRow({
      label: 'Редирект с AMP-страниц (спецификация)',
      tag: 'Needs patch / extension',
      hint: 'Планируется лёгким встроенным модулем без тяжёлых сторонних расширений (docs/STAGE2_SPEC.md).',
      checked: state.ampRedirectNote,
      onChange: (v) => { state.ampRedirectNote = v; persist(); },
    }),
  );
  const aiLinkRow = el('div', 'st-row');
  const aiText = el('div', 'st-row-text');
  aiText.append(
    el('div', 'st-row-label', 'Управление ИИ-функциями Firefox 162'),
    el('p', 'st-row-hint', `Сейчас: ${state.aiMasterEnabled ? 'разрешены (available)' : 'выключены по умолчанию (blocked, Locked: false)'}.`),
  );
  const openAiBtn = el('button', 'st-btn', 'Открыть «ИИ-функции»');
  openAiBtn.type = 'button';
  openAiBtn.addEventListener('click', () => { activeSection = 'ai'; renderAll(); });
  aiLinkRow.append(aiText, openAiBtn);
  tracking.rows.appendChild(aiLinkRow);
  frag.appendChild(tracking.card);

  const leak = makeCard('Утечки IP, DNS, Recall и Push');
  leak.rows.append(
    makeSelectRow({
      label: 'WebRTC IP leak protection',
      tag: 'Native pref',
      pref: 'media.peerconnection.ice.*',
      options: WEBRTC_MODES,
      value: state.webrtcMode,
      onChange: (v) => { state.webrtcMode = v; persist(); },
    }),
    makeToggleRow({
      label: 'Анти-фингерпринтинг языка (spoof en-US)',
      tag: 'Native pref',
      pref: 'privacy.spoof_english',
      hint: 'Выключено по умолчанию, чтобы не ломать русскую локаль; при включении отдаёт сайтам en-US.',
      checked: state.spoofEnglish,
      onChange: (v) => { state.spoofEnglish = v; persist(); },
    }),
    makeToggleRow({
      label: 'Максимальный resistFingerprinting (RFP)',
      tag: 'Opt-in · может ломать dark mode',
      pref: 'privacy.resistFingerprinting',
      hint: 'По умолчанию выключен (вместо него работает мягкий FPP без переопределения темы и часового пояса).',
      checked: state.rfpEnabled,
      onChange: (v) => { state.rfpEnabled = v; persist(); renderAll(); },
    }),
    makeSelectRow({
      label: 'Блокировка Microsoft Recall (Windows 11)',
      tag: 'Needs patch 0007',
      pref: 'SetWindowDisplayAffinity',
      options: RECALL_MODES,
      value: state.recallMode,
      onChange: (v) => { state.recallMode = v; persist(); renderAll(); },
    }),
    makeSelectRow({
      label: 'DNS over HTTPS (DoH)',
      tag: 'Native pref',
      pref: 'network.trr.mode',
      hint: 'По умолчанию системный DNS — без скрытого перенаправления трафика.',
      options: DOH_PROVIDERS,
      value: state.dohProvider,
      onChange: (v) => { state.dohProvider = v; persist(); renderAll(); },
    }),
  );
  if (state.rfpEnabled) {
    leak.card.appendChild(
      el('p', 'st-warn', 'Внимание: активный resistFingerprinting (RFP) принудительно переводит часть сайтов (включая Google) в светлую тему, меняет таймзону на UTC и может ухудшать рендер/капчи.'),
    );
  }
  if (state.recallMode !== 'off') {
    leak.card.appendChild(
      el('p', 'st-warn', 'Внимание: при активной защите WDA_EXCLUDEFROMCAPTURE окно браузера станет чёрным на скриншотах, в Discord и OBS.'),
    );
  }
  if (state.dohProvider === 'custom') {
    const customRow = el('div', 'st-inline-form');
    const uriInput = el('input', 'st-input st-input--wide');
    uriInput.placeholder = 'https://your-doh.example/dns-query';
    uriInput.value = state.dohCustomUri;
    uriInput.addEventListener('change', () => { state.dohCustomUri = uriInput.value.trim(); persist(); });
    customRow.appendChild(uriInput);
    leak.rows.appendChild(customRow);
  }
  leak.rows.append(
    makeToggleRow({
      label: 'Push-уведомления сайтов',
      tag: 'Native pref',
      pref: 'dom.push.enabled',
      hint: 'В Firefox используется Mozilla Autopush — Google FCM отсутствует вообще.',
      checked: state.pushEnabled,
      onChange: (v) => { state.pushEnabled = v; persist(); },
    }),
    makeToggleRow({
      label: 'Safe Browsing (защита от фишинга)',
      tag: 'Native pref',
      pref: 'browser.safebrowsing.*',
      hint: 'Честный компромисс: использует локальные префиксы; можно выключить для полной тишины.',
      checked: state.safeBrowsingEnabled,
      onChange: (v) => { state.safeBrowsingEnabled = v; persist(); },
    }),
  );
  leak.card.appendChild(
    el(
      'p',
      'st-warn',
      'Совместимость TLS (security.cert_pinning.enforcement_level = 2): строгий pinning сертификатов может конфликтовать с антивирусами и фильтрами, выполняющими перехват SSL (Kaspersky, Avast, AdGuard). При ошибках SEC_ERROR_UNKNOWN_ISSUER или MOZILLA_PKIX_ERROR_KEY_PINNING_FAILURE отключите HTTPS-сканирование в антивирусе или переведите параметр в 1 через about:config.',
    ),
  );
  frag.appendChild(leak.card);

  const killer = makeCard('Сильные стороны Firefox сверх Brave');
  killer.rows.append(
    makeToggleRow({
      label: 'Контейнеры вкладок (Containers)',
      tag: 'Native pref',
      pref: 'privacy.userContext.enabled',
      hint: containersCatalog.map((c) => c.name).join(' · ') || 'Google · Работа · Игры · Аниме · Покупки',
      checked: state.containersEnabled,
      onChange: (v) => { state.containersEnabled = v; persist(); },
    }),
    makeSelectRow({
      label: 'Лимит хранения истории',
      tag: 'max_pages + JS plan',
      pref: 'places.history.expiration.max_pages',
      options: HISTORY_LIMITS,
      value: state.historyRetention,
      onChange: (v) => { state.historyRetention = v; persist(); },
    }),
    makeToggleRow({
      label: 'Очистка данных при закрытии браузера',
      tag: 'Native pref',
      pref: 'privacy.sanitize.sanitizeOnShutdown',
      checked: state.clearOnShutdown,
      onChange: (v) => { state.clearOnShutdown = v; persist(); },
    }),
    makeToggleRow({
      label: 'Блокировать автовоспроизведение аудио/видео',
      pref: 'media.autoplay.default',
      checked: state.blockAutoplay,
      onChange: (v) => { state.blockAutoplay = v; persist(); },
    }),
    makeToggleRow({
      label: 'Блокировать геолокацию по умолчанию',
      pref: 'permissions.default.geo',
      checked: state.blockGeo,
      onChange: (v) => { state.blockGeo = v; persist(); },
    }),
    makeToggleRow({
      label: 'Блокировать камеру и микрофон по умолчанию',
      pref: 'permissions.default.camera/microphone',
      checked: state.blockCameraMic,
      onChange: (v) => { state.blockCameraMic = v; persist(); },
    }),
    makeToggleRow({
      label: 'Чтение буфера обмена (встроено в Firefox: запрос «Вставить»)',
      pref: 'Встроенная защита Firefox 162.0.2 (pref readText удалён)',
      checked: state.blockClipboard,
      onChange: (v) => { state.blockClipboard = v; persist(); },
    }),
  );

  const shredForm = el('form', 'st-inline-form');
  const shredInput = el('input', 'st-input st-input--wide');
  shredInput.placeholder = 'Домен для Шредера сайта (например, tracker-site.com)';
  const shredBtn = el('button', 'st-btn st-btn--danger', 'Шредер сайта');
  shredBtn.type = 'submit';
  shredForm.append(shredInput, shredBtn);
  shredForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const dom = sanitizeDomain(shredInput.value);
    if (!dom) return showToast('Введите корректный домен.');
    showToast(`Команда очистки для ${dom} требует привилегированного API (Services.clearData.deleteDataFromHost).`);
  });
  killer.rows.appendChild(shredForm);
  frag.appendChild(killer.card);
  return frag;
}

function renderPerformanceSection() {
  const frag = document.createDocumentFragment();
  const activeProfile = getMemoryProfile(state.memoryMode);

  const game = makeCard(
    'Реальная экономия ОЗУ и Игровой режим (13,9 ГБ RAM · AMD Radeon iGPU)',
    'Реальные лимиты процессов/кэшей Firefox 162.0.2, Sleeping Tabs и ручная очистка памяти. Никаких фейковых счётчиков.',
  );
  const gmBtn = el(
    'button',
    `st-btn ${state.gameModeActive ? 'st-btn--danger' : 'st-btn--primary'}`,
    state.gameModeActive ? 'Выйти из игрового режима' : 'Включить игровой режим',
  );
  gmBtn.type = 'button';
  gmBtn.addEventListener('click', () => {
    state.gameModeActive = !state.gameModeActive;
    state.memoryMode = state.gameModeActive ? 'ultra-light' : 'memory-saver';
    state.sleepIdleMinutes = state.gameModeActive ? 2 : 5;
    persistStage3({ animationsPaused: state.gameModeActive });
    showToast(state.gameModeActive ? 'Игровой режим включён (ultra-light, анимации UI на паузе).' : 'Игровой режим выключен (memory-saver).');
    persist();
    renderAll();
  });
  game.header.appendChild(gmBtn);

  const actionsRow = el('div', 'st-inline-form');
  const unloadBtn = el('button', 'st-btn', 'Выгрузить все фоновые вкладки');
  unloadBtn.type = 'button';
  unloadBtn.addEventListener('click', () => {
    const bridge = window.SutemiBridge;
    if (bridge && typeof bridge.unloadAllBackgroundTabs === 'function') {
      bridge.unloadAllBackgroundTabs();
      showToast('Фоновые вкладки выгружены через gBrowser.discardBrowser.');
    } else {
      showToast('Недоступно в HTML-превью. Внутри SUTEMI откройте about:unloads.');
    }
  });
  const minMemBtn = el('button', 'st-btn', 'Освободить память сейчас');
  minMemBtn.type = 'button';
  minMemBtn.addEventListener('click', () => {
    const bridge = window.SutemiBridge;
    if (bridge && typeof bridge.minimizeMemoryNow === 'function') {
      bridge.minimizeMemoryNow();
      showToast('Выполнена реальная очистка памяти (nsIMemoryReporterManager).');
    } else {
      showToast('Недоступно в HTML-превью. Внутри SUTEMI откройте about:memory.');
    }
  });
  actionsRow.append(unloadBtn, minMemBtn);
  game.rows.appendChild(actionsRow);

  const monitor = el('div', 'st-stats-grid');
  for (const item of [
    { label: 'Активные / спящие вкладки', value: 'откройте about:processes', href: 'about:processes' },
    { label: 'Выгрузка вкладок вручную', value: 'откройте about:unloads', href: 'about:unloads' },
    { label: 'Детальная память (RAM)', value: 'откройте about:memory', href: 'about:memory' },
  ]) {
    const box = el('a', 'st-stat-box');
    box.href = item.href;
    box.style.textDecoration = 'none';
    box.append(el('div', 'st-stat-label', item.label), el('div', 'st-stat-value', item.value));
    monitor.appendChild(box);
  }
  game.rows.appendChild(monitor);
  frag.appendChild(game.card);

  const mem = makeCard(
    'Профиль памяти (3 уровня) и AMD Radeon iGPU',
    'Все параметры проверены на существование в Firefox 162.0.2 (browser.tabs.remote.warmup.enabled и legacy JS high_water_mark исключены).',
  );
  mem.rows.append(
    makeSelectRow({
      label: 'Профиль экономии ОЗУ',
      tag: activeProfile.id,
      pref: 'sutemi.memory.profile',
      hint: activeProfile.description,
      options: MEMORY_MODES,
      value: state.memoryMode,
      onChange: (v) => {
        const nextProfile = getMemoryProfile(v);
        state.memoryMode = nextProfile.id;
        state.sleepIdleMinutes = nextProfile.idleMinutes;
        state.bfcacheViewers = nextProfile.prefs['browser.sessionhistory.max_total_viewers'] ?? 0;
        persist();
        renderAll();
      },
    }),
    makeSelectRow({
      label: 'Таймер Sleeping Tabs (простой)',
      tag: 'Module 0006',
      pref: 'browser.tabs.min_inactive_duration_before_unload',
      options: SLEEP_IDLE_OPTIONS,
      value: String(state.sleepIdleMinutes),
      onChange: (v) => { state.sleepIdleMinutes = Number(v); persist(); },
    }),
    makeToggleRow({
      label: 'Разрешить выгрузку закреплённых вкладок',
      pref: 'sutemi.sleepingTabs.allowPinnedUnload',
      hint: 'По умолчанию выключено, чтобы закреплённые вкладки всегда оставались под рукой.',
      checked: state.allowPinnedUnload,
      onChange: (v) => { state.allowPinnedUnload = v; persist(); },
    }),
    makeSelectRow({
      label: 'Размер BFcache (мгновенный «Назад»)',
      pref: 'browser.sessionhistory.max_total_viewers',
      options: [
        { id: '0', label: '0 (мин. ОЗУ — по умолчанию)' },
        { id: '1', label: '1 страница (balanced)' },
        { id: '2', label: '2 страницы' },
        { id: '4', label: '4 страницы' },
      ],
      value: String(state.bfcacheViewers),
      onChange: (v) => { state.bfcacheViewers = Number(v); persist(); },
    }),
    makeToggleRow({
      label: 'Отключить предзагрузку DNS/страниц',
      pref: 'network.dns.disablePrefetch / predictor',
      checked: state.disablePrefetch,
      onChange: (v) => { state.disablePrefetch = v; persist(); },
    }),
    makeToggleRow({
      label: 'Аппаратное декодирование видео (AMD iGPU)',
      pref: 'media.hardware-video-decoding.enabled',
      checked: state.hwVideoDecode,
      onChange: (v) => { state.hwVideoDecode = v; persist(); },
    }),
    makeToggleRow({
      label: 'Аппаратное ускорение интерфейса',
      pref: 'layers.acceleration.disabled',
      checked: state.hwAccelEnabled,
      onChange: (v) => { state.hwAccelEnabled = v; persist(); },
    }),
    makeToggleRow({
      label: 'Отключить слой доступности (accessibility.force_disabled)',
      tag: 'Opt-in · экономия RAM',
      pref: 'accessibility.force_disabled',
      hint: 'Включайте только если НЕ пользуетесь экранными дикторами (NVDA/Narrator) и инструментами доступности.',
      checked: state.disableAccessibility,
      onChange: (v) => { state.disableAccessibility = v; persist(); renderAll(); },
    }),
  );
  if (activeProfile.warning) {
    mem.card.appendChild(el('p', 'st-warn', activeProfile.warning));
  }
  if (state.disableAccessibility) {
    mem.card.appendChild(el('p', 'st-warn', 'Внимание: при accessibility.force_disabled = 1 экранные дикторы (NVDA, Экранный диктор Windows) перестанут работать в браузере.'));
  }
  frag.appendChild(mem.card);

  const wl = makeCard('Белый список вкладок (никогда не выгружать)');
  const wlForm = el('form', 'st-inline-form');
  const wlInput = el('input', 'st-input st-input--wide');
  wlInput.placeholder = 'discord.com';
  const wlAdd = el('button', 'st-btn st-btn--primary', 'Добавить');
  wlAdd.type = 'submit';
  wlForm.append(wlInput, wlAdd);
  wlForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const res = addDomainToList(state.sleepWhitelist, wlInput.value);
    if (!res.ok) return showToast(res.error);
    state.sleepWhitelist = res.list;
    persist();
    renderAll();
  });
  wl.rows.appendChild(wlForm);
  const wlChips = el('div', 'st-chip-list');
  for (const dom of state.sleepWhitelist) {
    const chip = el('span', 'st-chip', dom);
    const del = el('button', 'st-chip-del', '×');
    del.type = 'button';
    del.setAttribute('aria-label', `Убрать ${dom} из белого списка`);
    del.addEventListener('click', () => {
      state.sleepWhitelist = removeDomainFromList(state.sleepWhitelist, dom);
      persist();
      renderAll();
    });
    chip.appendChild(del);
    wlChips.appendChild(chip);
  }
  wl.rows.appendChild(wlChips);
  frag.appendChild(wl.card);
  return frag;
}

function renderSearchSection() {
  const frag = document.createDocumentFragment();
  const google = makeCard(
    'Гигиена Google Поиска и Картинок',
    'Убирает партнёрские метки Firefox (client=firefox-b-d, channel=entpr), обновляет tbm=isch → udm=2 и фиксирует язык без влияния IP Германии.',
  );
  google.rows.append(
    makeSelectRow({
      label: 'Язык выдачи Google и Accept-Language',
      tag: 'hl=ru',
      pref: 'intl.accept_languages',
      hint: 'Предотвращает немецкий интерфейс Google при IP в Германии (EU).',
      options: GOOGLE_LANG_OPTIONS,
      value: state.googleSearchLang,
      onChange: (v) => { state.googleSearchLang = v; persist(); },
    }),
    makeToggleRow({
      label: 'Удалять партнёрские параметры Firefox (client/channel)',
      tag: 'Module 0010',
      pref: 'sutemi.google.search.stripPartnerParams',
      checked: state.googleStripPartnerParams,
      onChange: (v) => { state.googleStripPartnerParams = v; persist(); },
    }),
    makeToggleRow({
      label: 'Обновлять устаревший tbm=isch → современный udm=2',
      tag: 'Module 0010',
      pref: 'sutemi.google.search.upgradeTbmIschToUdm2',
      checked: state.googleUpgradeImagesUdm2,
      onChange: (v) => { state.googleUpgradeImagesUdm2 = v; persist(); },
    }),
    makeToggleRow({
      label: 'WebCompat UA только для *.google.*/search*',
      tag: 'Opt-in · по умолчанию выкл',
      pref: 'sutemi.google.search.webcompatUa',
      hint: 'Глобальная подмена User-Agent запрещена. Включайте только если Google отдаёт устаревшую мобильную/legacy-разметку.',
      checked: state.googleWebcompatUa,
      onChange: (v) => { state.googleWebcompatUa = v; persist(); renderAll(); },
    }),
  );
  if (state.googleWebcompatUa) {
    google.card.appendChild(
      el('p', 'st-warn', 'Внимание: при активном WebCompat UA для google.*/search* возможны более частые проверки reCAPTCHA и предупреждения безопасности в аккаунте Google.'),
    );
  }
  frag.appendChild(google.card);

  const engines = makeCard(
    'Движки поиска (policies.json → SearchEngines)',
    'По умолчанию в SUTEMI установлены: Google SUTEMI (чистый), Картинки (udm=2), Видео (udm=7), Режим ИИ (udm=50, @ai), DuckDuckGo, Brave, Startpage и Яндекс.',
  );
  engines.rows.appendChild(
    el('p', 'st-row-hint st-row-hint--pad', 'Собственный шаблон поисковика с {query} можно также указать на главной странице → «Настроить».'),
  );
  frag.appendChild(engines.card);
  return frag;
}

function renderSimpleSection(sectionId) {
  const { card, rows } = makeCard('Параметры раздела');
  if (sectionId === 'tabs') {
    rows.append(
      makeToggleRow({
        label: 'Вертикальные вкладки',
        tag: 'Native pref',
        pref: 'sidebar.verticalTabs',
        hint: 'Использует нативный механизм вертикальных вкладок Firefox 162.',
        checked: state.verticalTabs,
        onChange: (v) => { state.verticalTabs = v; persist(); },
      }),
    );
  } else if (sectionId === 'updates') {
    rows.append(
      el('p', 'st-row-hint st-row-hint--pad', 'Проверка обновлений через GitHub Releases (подписанные MAR-пакеты). Текущая цель сборки: Firefox 162.0.2 / SUTEMI v0.5.'),
    );
    const wrap = el('div', 'st-row');
    wrap.append(el('span', 'st-row-label', 'Статус DRM (Widevine) и SmartScreen'), el('span', 'st-status-tag', 'Документировано в ARCHITECTURE.md'));
    rows.appendChild(wrap);
  } else {
    rows.append(
      el('p', 'st-row-hint st-row-hint--pad', 'Раздел использует нативные механизмы Firefox 162.0.2. Нажмите «Экспорт user.js», чтобы сохранить все настройки приватности, ИИ-контролов и производительности.'),
    );
  }
  return card;
}

function renderAll() {
  document.documentElement.dataset.theme = stage3.theme;
  const section = SETTINGS_SECTIONS.find((s) => s.id === activeSection) ?? SETTINGS_SECTIONS[0];
  renderSidebar();
  applyBanner(section);
  bodyEl.textContent = '';

  if (section.id === 'appearance') {
    bodyEl.appendChild(renderThemePicker());
    bodyEl.appendChild(renderArtEditor());
  } else if (section.id === 'newtab') {
    bodyEl.appendChild(renderNewTabSection());
  } else if (section.id === 'filters') {
    bodyEl.appendChild(renderFiltersSection());
  } else if (section.id === 'privacy') {
    bodyEl.appendChild(renderPrivacySection());
  } else if (section.id === 'ai') {
    bodyEl.appendChild(renderAiSection());
  } else if (section.id === 'performance') {
    bodyEl.appendChild(renderPerformanceSection());
  } else if (section.id === 'search') {
    bodyEl.appendChild(renderSearchSection());
  } else {
    bodyEl.appendChild(renderSimpleSection(section.id));
  }
}

exportBtn.addEventListener('click', () => {
  const text = buildUserJsOverrides(state, stage3.theme);
  const blob = new Blob([text], { type: 'application/javascript;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'user.js';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast('Файл user.js экспортирован (проверьте и поместите в папку профиля).');
});

window.addEventListener('storage', (e) => {
  if (e.key === STORAGE_KEYS.stage3Prefs && e.newValue) {
    try { stage3 = mergeStage3Prefs(JSON.parse(e.newValue)); renderAll(); } catch { /* ignore */ }
  }
});

async function bootstrapCatalogs() {
  try {
    const [uboRes, cntRes, rawRes] = await Promise.all([
      fetch('../../configs/ublock/sutemi-presets.json'),
      fetch('../../configs/containers/presets.json'),
      fetch('../../configs/ublock/sutemi-custom-filters.txt'),
    ]);
    if (uboRes.ok) uboCatalog = (await uboRes.json()).presets ?? [];
    if (cntRes.ok) containersCatalog = (await cntRes.json()).containers ?? [];
    if (rawRes.ok) customFiltersSnippet = await rawRes.text();
  } catch {
    // Graceful fallback when opened directly via file:// without server
  }
  renderAll();
}

renderAll();
bootstrapCatalogs();
