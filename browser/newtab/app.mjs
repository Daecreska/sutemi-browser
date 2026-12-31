import {
  DEFAULT_PREFS,
  DEFAULT_QUICK_LINKS,
  SEARCH_ENGINES,
  SEARCH_MODES,
  addQuickLink,
  formatClock,
  mergePrefs,
  removeQuickLink,
  reorderQuickLinks,
  resolveOmniboxTarget,
  sanitizeQuickLinks,
  updateQuickLink,
} from './core.mjs';
import {
  DEFAULT_NOTES,
  DEFAULT_STAGE3_PREFS,
  STORAGE_KEYS,
  THEMES,
  addReadLaterItem,
  buildWorkspaceExport,
  createNote,
  deleteNote,
  filterCommands,
  mergeStage3Prefs,
  parseWorkspaceImport,
  removeReadLaterItem,
  sanitizeNotes,
  sanitizeReadLater,
  toggleReadLaterDone,
  updateNote,
} from '../shared/state.mjs';

const MAX_MASCOT_BYTES = 5 * 1024 * 1024;
const MAX_MASCOT_EDGE = 1280;
const DEFAULT_MASCOT_SRC = './assets/mascot-placeholder.svg';

function compressMascotToWebP(file) {
  return new Promise((resolve, reject) => {
    if (file.type === 'image/svg+xml') {
      const reader = new FileReader();
      reader.onload = () => {
        const res = typeof reader.result === 'string' ? reader.result : '';
        if (res.startsWith('data:image/')) resolve(res);
        else reject(new Error('Не удалось прочитать SVG-файл.'));
      };
      reader.onerror = () => reject(new Error('Ошибка чтения SVG-файла.'));
      reader.readAsDataURL(file);
      return;
    }
    const objUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const longest = Math.max(img.naturalWidth || 1, img.naturalHeight || 1);
        const scale = longest > MAX_MASCOT_EDGE ? MAX_MASCOT_EDGE / longest : 1;
        const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
        const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D недоступен.');
        ctx.drawImage(img, 0, 0, w, h);
        const webpUrl = canvas.toDataURL('image/webp', 0.86);
        resolve(webpUrl);
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Ошибка сжатия изображения.'));
      } finally {
        URL.revokeObjectURL(objUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      reject(new Error('Не удалось декодировать изображение.'));
    };
    img.src = objUrl;
  });
}

const GLYPH_PATHS = {
  play: ['M6 4l14 8-14 8V4z'],
  send: ['M22 2L11 13', 'M22 2l-7 20-4-9-9-4 20-7z'],
  code: ['M8 9l-4 3 4 3', 'M16 9l4 3-4 3', 'M14 5l-4 14'],
  message: ['M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z'],
  book: ['M4 19.5A2.5 2.5 0 0 1 6.5 17H20', 'M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z'],
  globe: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', 'M2 12h20', 'M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20z'],
  plus: ['M12 5v14', 'M5 12h14'],
};

function createSvgIcon(glyphKey) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.5');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of GLYPH_PATHS[glyphKey] ?? GLYPH_PATHS.globe) {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', d);
    svg.appendChild(p);
  }
  return svg;
}

function loadJson(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

let links = sanitizeQuickLinks(loadJson(STORAGE_KEYS.newtabLinks) ?? DEFAULT_QUICK_LINKS);
let prefs = mergePrefs(loadJson(STORAGE_KEYS.newtabPrefs) ?? DEFAULT_PREFS);
let stage3 = mergeStage3Prefs(loadJson(STORAGE_KEYS.stage3Prefs) ?? {
  ...DEFAULT_STAGE3_PREFS,
  showStars: prefs.showStars,
  animationsPaused: prefs.animationsPaused,
});
let notes = sanitizeNotes(loadJson(STORAGE_KEYS.notes) ?? DEFAULT_NOTES);
let readLater = sanitizeReadLater(loadJson(STORAGE_KEYS.readLater) ?? []);

let editingLinkId = null;
let dragSourceId = null;
let selectedNoteId = notes[0]?.id ?? null;
let paletteIndex = 0;
let lastTrailAt = 0;
let blinkTimer = null;
let toastTimer = null;

// Core elements
const splashEl = document.getElementById('nt-splash');
const cursorLayer = document.getElementById('nt-cursor-layer');
const blinkLayer = document.getElementById('mascot-blink-layer');
const clockTimeEl = document.getElementById('clock-time');
const clockDateEl = document.getElementById('clock-date');
const engineSelect = document.getElementById('engine-select');
const searchForm = document.getElementById('search-form');
const searchInput = document.getElementById('search-input');
const searchModesEl = document.getElementById('search-modes');
const searchModeNoteEl = document.getElementById('search-mode-note');
const btnAiMode = document.getElementById('btn-ai-mode');
const linksNav = document.getElementById('quick-links');
const mascotImage = document.getElementById('mascot-image');
const pauseBtn = document.getElementById('btn-pause');
const pauseIcon = document.getElementById('pause-icon');
const toastEl = document.getElementById('nt-toast');

// Link modal
const linkDialog = document.getElementById('link-dialog');
const linkForm = document.getElementById('link-form');
const linkDialogTitle = document.getElementById('link-dialog-title');
const linkTitleInput = document.getElementById('link-title-input');
const linkUrlInput = document.getElementById('link-url-input');
const linkGlyphInput = document.getElementById('link-glyph-input');
const linkError = document.getElementById('link-error');
const linkDeleteBtn = document.getElementById('link-delete-btn');
const linkCancelBtn = document.getElementById('link-cancel-btn');

// Settings modal
const settingsDialog = document.getElementById('settings-dialog');
const customizeBtn = document.getElementById('btn-customize');
const optTheme = document.getElementById('opt-theme');
const optGoogleLang = document.getElementById('opt-google-lang');
const optCustomEngine = document.getElementById('opt-custom-engine');
const optShowMascot = document.getElementById('opt-show-mascot');
const optShowStars = document.getElementById('opt-show-stars');
const optMeteorShower = document.getElementById('opt-meteor-shower');
const optCursorTrail = document.getElementById('opt-cursor-trail');
const optMascotBlink = document.getElementById('opt-mascot-blink');
const optShowSplash = document.getElementById('opt-show-splash');
const optPreviewBlink = document.getElementById('opt-preview-blink');
const optPreviewSplash = document.getElementById('opt-preview-splash');
const optMascotFile = document.getElementById('opt-mascot-file');
const optResetMascot = document.getElementById('opt-reset-mascot');
const settingsCloseBtn = document.getElementById('settings-close-btn');
const settingsError = document.getElementById('settings-error');

// Palette modal
const btnPalette = document.getElementById('btn-palette');
const paletteDialog = document.getElementById('palette-dialog');
const paletteInput = document.getElementById('palette-input');
const paletteList = document.getElementById('palette-list');

// Notes modal
const btnNotes = document.getElementById('btn-notes');
const notesDialog = document.getElementById('notes-dialog');
const notesListEl = document.getElementById('notes-list');
const noteForm = document.getElementById('note-form');
const noteNewBtn = document.getElementById('note-new-btn');
const noteTitleInput = document.getElementById('note-title-input');
const noteBodyInput = document.getElementById('note-body-input');
const noteDeleteBtn = document.getElementById('note-delete-btn');
const noteError = document.getElementById('note-error');
const notesExportBtn = document.getElementById('notes-export-btn');
const notesImportInput = document.getElementById('notes-import-input');
const notesCloseBtn = document.getElementById('notes-close-btn');

// Read Later modal
const btnReadLater = document.getElementById('btn-readlater');
const rlDialog = document.getElementById('readlater-dialog');
const rlForm = document.getElementById('rl-form');
const rlTitleInput = document.getElementById('rl-title-input');
const rlUrlInput = document.getElementById('rl-url-input');
const rlError = document.getElementById('rl-error');
const rlListEl = document.getElementById('rl-list');
const rlExportBtn = document.getElementById('rl-export-btn');
const rlImportInput = document.getElementById('rl-import-input');
const rlCloseBtn = document.getElementById('rl-close-btn');

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2600);
}

function saveStage3(patch) {
  stage3 = mergeStage3Prefs({ ...stage3, ...patch });
  saveJson(STORAGE_KEYS.stage3Prefs, stage3);
  prefs = mergePrefs({
    ...prefs,
    showStars: stage3.showStars,
    animationsPaused: stage3.animationsPaused,
  });
  saveJson(STORAGE_KEYS.newtabPrefs, prefs);
  applyPrefs();
}

function reducedMotionActive() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function playSplash(force = false) {
  const skipQuery = new URLSearchParams(window.location.search).get('nosplash') === '1';
  if (!force && (skipQuery || !stage3.showSplash || reducedMotionActive())) {
    splashEl.hidden = true;
    return;
  }
  splashEl.classList.remove('is-leaving');
  splashEl.hidden = false;
  window.requestAnimationFrame(() => {
    window.setTimeout(() => {
      splashEl.classList.add('is-leaving');
      window.setTimeout(() => {
        splashEl.hidden = true;
        splashEl.classList.remove('is-leaving');
      }, 440);
    }, 220);
  });
}

function triggerBlinkPreview(force = false) {
  if (!force && (stage3.animationsPaused || document.hidden || reducedMotionActive() || !stage3.mascotBlink)) {
    return;
  }
  blinkLayer.classList.remove('is-blinking');
  void blinkLayer.offsetWidth;
  blinkLayer.classList.add('is-blinking');
  window.setTimeout(() => blinkLayer.classList.remove('is-blinking'), 380);
}

function scheduleBlinkLoop() {
  clearInterval(blinkTimer);
  if (!stage3.mascotBlink || stage3.animationsPaused || document.hidden || reducedMotionActive()) return;
  blinkTimer = window.setInterval(() => triggerBlinkPreview(false), 7200);
}

function renderClock() {
  const { time, date } = formatClock(new Date(), 'ru-RU');
  clockTimeEl.textContent = time;
  clockDateEl.textContent = date;
}

function populateEngines() {
  engineSelect.textContent = '';
  for (const engine of SEARCH_ENGINES) {
    const opt = document.createElement('option');
    opt.value = engine.id;
    opt.textContent = engine.name;
    opt.selected = engine.id === prefs.engineId;
    engineSelect.appendChild(opt);
  }
}

function renderSearchModes() {
  if (!searchModesEl) return;
  searchModesEl.textContent = '';
  for (const mode of SEARCH_MODES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'nt-mode-btn';
    btn.setAttribute('role', 'tab');
    const selected = prefs.searchMode === mode.id;
    btn.setAttribute('aria-selected', String(selected));
    btn.textContent = mode.label;
    btn.addEventListener('click', () => {
      prefs = mergePrefs({ ...prefs, searchMode: mode.id });
      saveJson(STORAGE_KEYS.newtabPrefs, prefs);
      renderSearchModes();
      searchInput.focus();
    });
    searchModesEl.appendChild(btn);
  }
  const isAi = prefs.searchMode === 'ai';
  if (searchModeNoteEl) {
    searchModeNoteEl.hidden = !isAi;
  }
  searchInput.placeholder = isAi
    ? 'Запрос для Режима ИИ (udm=50 · без локальной истории)'
    : prefs.searchMode === 'images'
      ? 'Поиск картинок (Google udm=2)'
      : prefs.searchMode === 'videos'
        ? 'Поиск видео (Google udm=7)'
        : 'Введите запрос или адрес сайта';
}

function dispatchSutemiCommand(command, payload = {}) {
  const bridge = window.SutemiBridge;
  if (bridge && typeof bridge[command] === 'function') {
    bridge[command](payload);
    return true;
  }
  return false;
}

function launchAiMode(queryText = '') {
  const trimmed = String(queryText || '').trim();
  const target = trimmed
    ? resolveOmniboxTarget(trimmed, 'google', { mode: 'ai', lang: prefs.googleLang })
    : `https://www.google.com/search?udm=50&hl=${prefs.googleLang === 'system' ? 'ru' : prefs.googleLang}`;
  const bridge = window.SutemiBridge;
  if (bridge && typeof bridge.openAiMode === 'function') {
    const res = bridge.openAiMode({ url: target, query: trimmed });
    if (res?.mode === 'private_browsing_fallback') {
      showToast('Модуль SutemiSearchAi недоступен — открыто в нативном приватном окне.');
    } else {
      showToast('Открыто в изолированном контейнере «ИИ (Без истории)» (очистка модулем SutemiSearchAi).');
    }
    return;
  }
  prefs = mergePrefs({ ...prefs, searchMode: 'ai' });
  saveJson(STORAGE_KEYS.newtabPrefs, prefs);
  renderSearchModes();
  if (trimmed) {
    showToast('Модуль SutemiSearchAi не загружен: в обычной вкладке защиты истории нет. Используйте приватное окно (Ctrl+Shift+P).');
  } else {
    searchInput.focus();
    showToast('Режим ИИ (udm=50). Без модуля SutemiSearchAi открывайте запрос в приватном окне (Ctrl+Shift+P).');
  }
}

function applyPrefs() {
  const effectivePaused = stage3.animationsPaused || document.hidden || reducedMotionActive();
  document.documentElement.dataset.theme = stage3.theme;
  document.body.dataset.paused = String(effectivePaused);
  document.body.dataset.mascot = String(prefs.showMascot);
  document.body.dataset.stars = String(stage3.showStars);
  document.body.dataset.meteors = String(stage3.meteorShower);
  document.body.dataset.cursorTrail = String(stage3.cursorTrail);
  document.body.dataset.blink = String(stage3.mascotBlink);

  mascotImage.src = prefs.customMascotDataUrl || DEFAULT_MASCOT_SRC;
  mascotImage.dataset.defaultArt = String(!prefs.customMascotDataUrl);
  pauseBtn.setAttribute('aria-pressed', String(stage3.animationsPaused));
  pauseBtn.setAttribute('aria-label', stage3.animationsPaused ? 'Возобновить анимации' : 'Приостановить анимации');

  pauseIcon.textContent = '';
  const ns = 'http://www.w3.org/2000/svg';
  if (stage3.animationsPaused) {
    const play = document.createElementNS(ns, 'path');
    play.setAttribute('d', 'M8 5l11 7-11 7V5z');
    pauseIcon.appendChild(play);
  } else {
    const a = document.createElementNS(ns, 'path');
    a.setAttribute('d', 'M9 6v12');
    const b = document.createElementNS(ns, 'path');
    b.setAttribute('d', 'M15 6v12');
    pauseIcon.appendChild(a);
    pauseIcon.appendChild(b);
  }

  optTheme.value = stage3.theme;
  if (optGoogleLang) optGoogleLang.value = prefs.googleLang;
  if (optCustomEngine) optCustomEngine.value = prefs.customEngineUrl || '';
  optShowMascot.checked = prefs.showMascot;
  optShowStars.checked = stage3.showStars;
  optMeteorShower.checked = stage3.meteorShower;
  optCursorTrail.checked = stage3.cursorTrail;
  optMascotBlink.checked = stage3.mascotBlink;
  optShowSplash.checked = stage3.showSplash;
  renderSearchModes();
  scheduleBlinkLoop();
}

/* Quick links */
function openLinkDialog(existing = null) {
  editingLinkId = existing ? existing.id : null;
  linkDialogTitle.textContent = existing ? 'Изменить ссылку' : 'Добавить ссылку';
  linkTitleInput.value = existing ? existing.title : '';
  linkUrlInput.value = existing ? existing.url : '';
  linkGlyphInput.value = existing ? existing.glyph : 'globe';
  linkDeleteBtn.hidden = !existing;
  linkError.hidden = true;
  linkDialog.showModal();
  linkTitleInput.focus();
}

function renderLinks() {
  linksNav.textContent = '';
  for (const item of links) {
    const wrap = document.createElement('div');
    wrap.className = 'nt-tile-wrap';
    wrap.draggable = true;
    wrap.dataset.linkId = item.id;

    wrap.addEventListener('dragstart', (event) => {
      dragSourceId = item.id;
      wrap.classList.add('is-dragging');
      event.dataTransfer?.setData('text/plain', item.id);
    });
    wrap.addEventListener('dragend', () => {
      dragSourceId = null;
      wrap.classList.remove('is-dragging');
      linksNav.querySelectorAll('.is-drop-target').forEach((el) => el.classList.remove('is-drop-target'));
    });
    wrap.addEventListener('dragover', (event) => {
      if (!dragSourceId || dragSourceId === item.id) return;
      event.preventDefault();
      wrap.classList.add('is-drop-target');
    });
    wrap.addEventListener('dragleave', () => wrap.classList.remove('is-drop-target'));
    wrap.addEventListener('drop', (event) => {
      event.preventDefault();
      wrap.classList.remove('is-drop-target');
      const source = dragSourceId || event.dataTransfer?.getData('text/plain');
      if (!source || source === item.id) return;
      links = reorderQuickLinks(links, source, item.id);
      saveJson(STORAGE_KEYS.newtabLinks, links);
      renderLinks();
    });

    const anchor = document.createElement('a');
    anchor.className = 'nt-tile';
    anchor.href = item.url;
    anchor.setAttribute('aria-label', item.title);
    anchor.appendChild(createSvgIcon(item.glyph));

    const label = document.createElement('span');
    label.className = 'nt-tile-label';
    label.textContent = item.title;

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'nt-tile-edit';
    editBtn.textContent = '⋯';
    editBtn.setAttribute('aria-label', `Редактировать «${item.title}»`);
    editBtn.addEventListener('click', () => openLinkDialog(item));

    wrap.append(anchor, label, editBtn);
    linksNav.appendChild(wrap);
  }

  const addWrap = document.createElement('div');
  addWrap.className = 'nt-tile-wrap';
  const addBtn = document.createElement('button');
  addBtn.type = 'button';
  addBtn.className = 'nt-tile';
  addBtn.id = 'btn-add-link';
  addBtn.setAttribute('aria-label', 'Добавить быструю ссылку');
  addBtn.appendChild(createSvgIcon('plus'));
  addBtn.addEventListener('click', () => openLinkDialog(null));
  const addLabel = document.createElement('span');
  addLabel.className = 'nt-tile-label';
  addLabel.textContent = 'Добавить';
  addWrap.append(addBtn, addLabel);
  linksNav.appendChild(addWrap);
}

/* Workspace Export / Import */
function exportWorkspace() {
  const json = buildWorkspaceExport({ notes, readLater, stage3Prefs: stage3 });
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'sutemi-workspace.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast('Экспортировано: sutemi-workspace.json');
}

function handleImportFile(inputEl) {
  const file = inputEl.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const parsed = parseWorkspaceImport(typeof reader.result === 'string' ? reader.result : '');
    if (!parsed.ok) {
      showToast(parsed.error);
      inputEl.value = '';
      return;
    }
    stage3 = parsed.data.stage3Prefs;
    notes = parsed.data.notes;
    readLater = parsed.data.readLater;
    selectedNoteId = notes[0]?.id ?? null;
    saveJson(STORAGE_KEYS.stage3Prefs, stage3);
    saveJson(STORAGE_KEYS.notes, notes);
    saveJson(STORAGE_KEYS.readLater, readLater);
    applyPrefs();
    renderNotes();
    renderReadLater();
    showToast('Данные SUTEMI импортированы.');
    inputEl.value = '';
  };
  reader.readAsText(file);
}

/* Notes */
function renderNotes() {
  notesListEl.textContent = '';
  if (notes.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'nt-empty-hint';
    empty.textContent = 'Пока нет заметок.';
    notesListEl.appendChild(empty);
  } else {
    for (const note of notes) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `nt-note-item${note.id === selectedNoteId ? ' is-selected' : ''}`;
      btn.textContent = note.title;
      btn.addEventListener('click', () => {
        selectedNoteId = note.id;
        noteError.hidden = true;
        renderNotes();
      });
      notesListEl.appendChild(btn);
    }
  }
  const active = notes.find((n) => n.id === selectedNoteId) ?? null;
  noteTitleInput.value = active ? active.title : '';
  noteBodyInput.value = active ? active.body : '';
  noteDeleteBtn.hidden = !active;
}

/* Read Later */
function renderReadLater() {
  rlListEl.textContent = '';
  if (readLater.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'nt-empty-hint';
    empty.textContent = 'Список пуст — добавьте ссылку выше.';
    rlListEl.appendChild(empty);
    return;
  }
  for (const item of readLater) {
    const row = document.createElement('div');
    row.className = `nt-rl-row${item.done ? ' is-done' : ''}`;

    const main = document.createElement('div');
    main.className = 'nt-rl-main';

    const check = document.createElement('input');
    check.type = 'checkbox';
    check.checked = item.done;
    check.setAttribute('aria-label', `Отметить «${item.title}» прочитанным`);
    check.addEventListener('change', () => {
      readLater = toggleReadLaterDone(readLater, item.id);
      saveJson(STORAGE_KEYS.readLater, readLater);
      renderReadLater();
    });

    const link = document.createElement('a');
    link.className = 'nt-rl-link';
    link.href = item.url;
    link.textContent = item.title;

    main.append(check, link);

    let host = '';
    try { host = new URL(item.url).hostname; } catch { host = ''; }
    const hostEl = document.createElement('span');
    hostEl.className = 'nt-rl-host';
    hostEl.textContent = host;

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'nt-btn nt-btn--ghost';
    del.textContent = 'Удалить';
    del.setAttribute('aria-label', `Удалить «${item.title}»`);
    del.addEventListener('click', () => {
      readLater = removeReadLaterItem(readLater, item.id);
      saveJson(STORAGE_KEYS.readLater, readLater);
      renderReadLater();
    });

    row.append(main, hostEl, del);
    rlListEl.appendChild(row);
  }
}

/* Command Palette */
function buildCommands() {
  const cmds = [
    { id: 'ai-mode', title: 'Открыть Режим ИИ (без истории)', hint: 'Google udm=50 / Ollama', keywords: 'ai mode режим ии udm=50 ollama без истории', run: () => launchAiMode(searchInput.value) },
    { id: 'ai-wipe', title: 'Стереть ИИ-сессию', hint: 'Очистить контейнер ИИ', keywords: 'wipe clear ai стереть очистить ии сессию', run: () => {
      if (dispatchSutemiCommand('wipeAiSession')) showToast('ИИ-сессия и временные данные очищены.');
      else showToast('Доступно внутри привилегированной сборки SUTEMI (SutemiSearchAi.sys.mjs).');
    } },
    { id: 'unload-tabs', title: 'Выгрузить все фоновые вкладки', hint: 'Sleeping Tabs', keywords: 'unload sleep выгрузить спящие вкладки озу ram', run: () => {
      if (dispatchSutemiCommand('unloadAllBackgroundTabs')) showToast('Фоновые вкладки выгружены из ОЗУ.');
      else showToast('Недоступно в HTML-превью — откройте about:unloads в SUTEMI.');
    } },
    { id: 'minimize-mem', title: 'Освободить память', hint: 'GC + heap-minimize', keywords: 'minimize memory free ram очистить освободить память озу', run: () => {
      if (dispatchSutemiCommand('minimizeMemoryNow')) showToast('Запущена реальная очистка памяти (nsIMemoryReporterManager).');
      else showToast('Недоступно в HTML-превью — используйте about:memory в SUTEMI.');
    } },
    { id: 'about-processes', title: 'Открыть about:processes', hint: 'Монитор ОЗУ вкладок', keywords: 'about:processes ram memory задачи процессы', run: () => window.location.assign('about:processes') },
    { id: 'about-unloads', title: 'Открыть about:unloads', hint: 'Ручная выгрузка вкладок', keywords: 'about:unloads sleep выгрузка вкладки', run: () => window.location.assign('about:unloads') },
    { id: 'about-memory', title: 'Открыть about:memory', hint: 'Детальный отчёт ОЗУ', keywords: 'about:memory gc minimize память', run: () => window.location.assign('about:memory') },
    { id: 'notes', title: 'Открыть Заметки', hint: `Локально · ${notes.length}`, keywords: 'notes заметки', run: () => { renderNotes(); notesDialog.showModal(); } },
    { id: 'readlater', title: 'Открыть «Читать позже»', hint: `Список · ${readLater.length}`, keywords: 'read later читать позже закладки', run: () => { renderReadLater(); rlDialog.showModal(); } },
    { id: 'settings', title: 'Открыть Настройки и ИИ-функции', hint: 'SUTEMI Settings', keywords: 'settings privacy ai настройки приватность', run: () => { window.location.assign('../settings/index.html'); } },
    { id: 'blink', title: 'Предпросмотр моргания маскота', hint: 'CSS-анимация', keywords: 'blink моргание mascot', run: () => triggerBlinkPreview(true) },
    { id: 'splash', title: 'Показать заставку запуска', hint: 'SUTEMI logo', keywords: 'splash заставка', run: () => playSplash(true) },
    { id: 'pause', title: stage3.animationsPaused ? 'Возобновить анимации' : 'Поставить анимации на паузу', hint: 'Экономия ресурсов', keywords: 'pause пауза анимации', run: () => saveStage3({ animationsPaused: !stage3.animationsPaused }) },
    { id: 'trail', title: `${stage3.cursorTrail ? 'Выключить' : 'Включить'} след за курсором`, hint: 'Эффект New Tab', keywords: 'cursor trail курсор след', run: () => saveStage3({ cursorTrail: !stage3.cursorTrail }) },
    { id: 'meteors', title: `${stage3.meteorShower ? 'Выключить' : 'Включить'} звездопад`, hint: 'Эффект New Tab', keywords: 'meteor stars звездопад', run: () => saveStage3({ meteorShower: !stage3.meteorShower }) },
    { id: 'export', title: 'Экспортировать заметки и «Читать позже»', hint: 'JSON', keywords: 'export json экспорт', run: exportWorkspace },
  ];
  for (const t of THEMES) {
    cmds.push({
      id: `theme-${t.id}`,
      title: `Тема: ${t.label}`,
      hint: stage3.theme === t.id ? 'Активна' : t.description,
      keywords: `theme тема ${t.id} ${t.label}`,
      run: () => { saveStage3({ theme: t.id }); showToast(`Тема переключена: ${t.label}`); },
    });
  }
  for (const l of links) {
    cmds.push({
      id: `link-${l.id}`,
      title: `Перейти: ${l.title}`,
      hint: l.url,
      keywords: `open link перейти ${l.title}`,
      run: () => window.location.assign(l.url),
    });
  }
  return cmds;
}

function renderPalette() {
  const filtered = filterCommands(buildCommands(), paletteInput.value);
  if (paletteIndex >= filtered.length) paletteIndex = 0;
  paletteList.textContent = '';
  if (filtered.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'nt-empty-hint';
    empty.textContent = 'Команды не найдены.';
    paletteList.appendChild(empty);
    return filtered;
  }
  filtered.forEach((cmd, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `nt-palette-item${idx === paletteIndex ? ' is-active' : ''}`;
    btn.setAttribute('role', 'option');
    btn.setAttribute('aria-selected', String(idx === paletteIndex));
    const title = document.createElement('span');
    title.textContent = cmd.title;
    const hint = document.createElement('span');
    hint.className = 'nt-palette-hint';
    hint.textContent = cmd.hint;
    btn.append(title, hint);
    btn.addEventListener('click', () => {
      paletteDialog.close();
      cmd.run();
    });
    paletteList.appendChild(btn);
  });
  return filtered;
}

function openPalette() {
  paletteInput.value = '';
  paletteIndex = 0;
  renderPalette();
  paletteDialog.showModal();
  paletteInput.focus();
}

/* Events */
engineSelect.addEventListener('change', () => {
  prefs = mergePrefs({ ...prefs, engineId: engineSelect.value });
  saveJson(STORAGE_KEYS.newtabPrefs, prefs);
});
searchForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const target = resolveOmniboxTarget(searchInput.value, prefs.engineId, {
    mode: prefs.searchMode,
    lang: prefs.googleLang,
    customTemplate: prefs.customEngineUrl,
  });
  if (!target) return;
  if (prefs.searchMode === 'ai') {
    const bridge = window.SutemiBridge;
    if (bridge && typeof bridge.openAiMode === 'function') {
      const res = bridge.openAiMode({ url: target, query: searchInput.value.trim() });
      showToast(
        res?.mode === 'private_browsing_fallback'
          ? 'Модуль SutemiSearchAi недоступен — открыто в нативном приватном окне.'
          : 'Открыто в изолированном контейнере «ИИ (Без истории)».',
      );
      return;
    }
    showToast('Модуль SutemiSearchAi не загружен: открывая udm=50 здесь, браузер сохранит историю. Для приватности используйте Ctrl+Shift+P.');
  }
  window.location.assign(target);
});
if (btnAiMode) {
  btnAiMode.addEventListener('click', () => launchAiMode(searchInput.value));
}
pauseBtn.addEventListener('click', () => saveStage3({ animationsPaused: !stage3.animationsPaused }));

linkForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const draft = { title: linkTitleInput.value, url: linkUrlInput.value, glyph: linkGlyphInput.value };
  const result = editingLinkId ? updateQuickLink(links, editingLinkId, draft) : addQuickLink(links, draft);
  if (!result.ok) { linkError.textContent = result.error; linkError.hidden = false; return; }
  links = result.links;
  saveJson(STORAGE_KEYS.newtabLinks, links);
  renderLinks();
  linkDialog.close();
});
linkDeleteBtn.addEventListener('click', () => {
  if (!editingLinkId) return;
  links = removeQuickLink(links, editingLinkId);
  saveJson(STORAGE_KEYS.newtabLinks, links);
  renderLinks();
  linkDialog.close();
});
linkCancelBtn.addEventListener('click', () => linkDialog.close());

customizeBtn.addEventListener('click', () => { settingsError.hidden = true; settingsDialog.showModal(); });
settingsCloseBtn.addEventListener('click', () => settingsDialog.close());
optTheme.addEventListener('change', () => saveStage3({ theme: optTheme.value }));
if (optGoogleLang) {
  optGoogleLang.addEventListener('change', () => {
    prefs = mergePrefs({ ...prefs, googleLang: optGoogleLang.value });
    saveJson(STORAGE_KEYS.newtabPrefs, prefs);
  });
}
if (optCustomEngine) {
  optCustomEngine.addEventListener('change', () => {
    const val = optCustomEngine.value.trim();
    if (val && !(/^https?:\/\//i.test(val) && (val.includes('{query}') || val.includes('{searchTerms}')))) {
      settingsError.textContent = 'Шаблон должен начинаться с http(s):// и содержать {query}.';
      settingsError.hidden = false;
      return;
    }
    settingsError.hidden = true;
    prefs = mergePrefs({ ...prefs, customEngineUrl: val });
    saveJson(STORAGE_KEYS.newtabPrefs, prefs);
  });
}
optShowMascot.addEventListener('change', () => {
  prefs = mergePrefs({ ...prefs, showMascot: optShowMascot.checked });
  saveJson(STORAGE_KEYS.newtabPrefs, prefs);
  applyPrefs();
});
optShowStars.addEventListener('change', () => saveStage3({ showStars: optShowStars.checked }));
optMeteorShower.addEventListener('change', () => saveStage3({ meteorShower: optMeteorShower.checked }));
optCursorTrail.addEventListener('change', () => saveStage3({ cursorTrail: optCursorTrail.checked }));
optMascotBlink.addEventListener('change', () => saveStage3({ mascotBlink: optMascotBlink.checked }));
optShowSplash.addEventListener('change', () => saveStage3({ showSplash: optShowSplash.checked }));
optPreviewBlink.addEventListener('click', () => { settingsDialog.close(); triggerBlinkPreview(true); });
optPreviewSplash.addEventListener('click', () => { settingsDialog.close(); playSplash(true); });

optMascotFile.addEventListener('change', async () => {
  const file = optMascotFile.files?.[0];
  if (!file) return;
  if (file.size > MAX_MASCOT_BYTES) {
    settingsError.textContent = 'Файл слишком большой (максимум 5 МБ).';
    settingsError.hidden = false;
    optMascotFile.value = '';
    return;
  }
  try {
    const dataUrl = await compressMascotToWebP(file);
    const nextPrefs = mergePrefs({ ...prefs, customMascotDataUrl: dataUrl, showMascot: true });
    if (!saveJson(STORAGE_KEYS.newtabPrefs, nextPrefs)) {
      settingsError.textContent = 'Недостаточно места в локальном хранилище.';
      settingsError.hidden = false;
      return;
    }
    prefs = nextPrefs;
    settingsError.hidden = true;
    applyPrefs();
    showToast('Иллюстрация оптимизирована в WebP (≤1280px).');
  } catch (err) {
    settingsError.textContent = err instanceof Error ? err.message : 'Поддерживаются только изображения.';
    settingsError.hidden = false;
  }
});
optResetMascot.addEventListener('click', () => {
  prefs = mergePrefs({ ...prefs, customMascotDataUrl: null });
  saveJson(STORAGE_KEYS.newtabPrefs, prefs);
  optMascotFile.value = '';
  settingsError.hidden = true;
  applyPrefs();
});

// Palette events
btnPalette.addEventListener('click', openPalette);
paletteInput.addEventListener('input', () => { paletteIndex = 0; renderPalette(); });
paletteInput.addEventListener('keydown', (e) => {
  const filtered = filterCommands(buildCommands(), paletteInput.value);
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    if (filtered.length) paletteIndex = (paletteIndex + 1) % filtered.length;
    renderPalette();
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    if (filtered.length) paletteIndex = (paletteIndex - 1 + filtered.length) % filtered.length;
    renderPalette();
  } else if (e.key === 'Enter' && filtered[paletteIndex]) {
    e.preventDefault();
    paletteDialog.close();
    filtered[paletteIndex].run();
  }
});
window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    if (paletteDialog.open) paletteDialog.close();
    else openPalette();
  }
});

// Notes events
btnNotes.addEventListener('click', () => { noteError.hidden = true; renderNotes(); notesDialog.showModal(); });
notesCloseBtn.addEventListener('click', () => notesDialog.close());
noteNewBtn.addEventListener('click', () => {
  selectedNoteId = null;
  noteTitleInput.value = '';
  noteBodyInput.value = '';
  noteDeleteBtn.hidden = true;
  noteError.hidden = true;
  noteTitleInput.focus();
});
noteForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const draft = { title: noteTitleInput.value, body: noteBodyInput.value };
  const result = selectedNoteId ? updateNote(notes, selectedNoteId, draft) : createNote(notes, draft);
  if (!result.ok) { noteError.textContent = result.error; noteError.hidden = false; return; }
  notes = result.notes;
  if (!selectedNoteId && result.note) selectedNoteId = result.note.id;
  saveJson(STORAGE_KEYS.notes, notes);
  noteError.hidden = true;
  renderNotes();
  showToast('Заметка сохранена.');
});
noteDeleteBtn.addEventListener('click', () => {
  if (!selectedNoteId) return;
  notes = deleteNote(notes, selectedNoteId);
  selectedNoteId = notes[0]?.id ?? null;
  saveJson(STORAGE_KEYS.notes, notes);
  renderNotes();
});
notesExportBtn.addEventListener('click', exportWorkspace);
notesImportInput.addEventListener('change', () => handleImportFile(notesImportInput));

// Read Later events
btnReadLater.addEventListener('click', () => { rlError.hidden = true; renderReadLater(); rlDialog.showModal(); });
rlCloseBtn.addEventListener('click', () => rlDialog.close());
rlForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const result = addReadLaterItem(readLater, { title: rlTitleInput.value, url: rlUrlInput.value });
  if (!result.ok) { rlError.textContent = result.error; rlError.hidden = false; return; }
  readLater = result.items;
  saveJson(STORAGE_KEYS.readLater, readLater);
  rlTitleInput.value = '';
  rlUrlInput.value = '';
  rlError.hidden = true;
  renderReadLater();
});
rlExportBtn.addEventListener('click', exportWorkspace);
rlImportInput.addEventListener('change', () => handleImportFile(rlImportInput));

// Cursor star trail (throttled, CSS transform/opacity only, zero rAF loop)
document.addEventListener('pointermove', (e) => {
  if (!stage3.cursorTrail || stage3.animationsPaused || document.hidden || reducedMotionActive()) return;
  const now = performance.now();
  if (now - lastTrailAt < 38) return;
  lastTrailAt = now;
  const dot = document.createElement('span');
  dot.className = 'nt-trail-dot';
  dot.style.left = `${e.clientX}px`;
  dot.style.top = `${e.clientY}px`;
  cursorLayer.appendChild(dot);
  window.setTimeout(() => dot.remove(), 600);
}, { passive: true });

// Live sync with browser/settings/
window.addEventListener('storage', (e) => {
  if (e.key === STORAGE_KEYS.stage3Prefs && e.newValue) {
    try { stage3 = mergeStage3Prefs(JSON.parse(e.newValue)); applyPrefs(); } catch { /* ignore */ }
  }
});
document.addEventListener('visibilitychange', applyPrefs);
window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', applyPrefs);

populateEngines();
renderLinks();
applyPrefs();
renderClock();
playSplash(false);
window.setInterval(renderClock, 15000);
