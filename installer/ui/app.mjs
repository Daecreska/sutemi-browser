/**
 * SUTEMI Installer UI (Tauri 2 / WebView2).
 * Dynamically resolves Tauri IPC on every action so injection timing never forces
 * an accidental browser preview fallback inside sutemi-setup.exe.
 */

function resolveTauriIpc() {
  const tauri = window.__TAURI__ ?? null;
  const invoke = tauri?.core?.invoke ?? window.__TAURI_INTERNALS__?.invoke ?? null;
  const listen = tauri?.event?.listen ?? null;
  const getCurrentWindow = tauri?.window?.getCurrentWindow ?? null;
  return {
    tauri,
    invoke: typeof invoke === 'function' ? invoke : null,
    listen: typeof listen === 'function' ? listen : null,
    getCurrentWindow: typeof getCurrentWindow === 'function' ? getCurrentWindow : null,
    hasTauri: typeof invoke === 'function',
  };
}

let progressListenerBound = false;

function bindProgressListener() {
  if (progressListenerBound) return;
  const { listen } = resolveTauriIpc();
  if (!listen) return;
  progressListenerBound = true;
  listen('install-progress', (event) => {
    const p = event.payload;
    setProgress(p.percent, p.stage);
    if (p.error) {
      progressTitle.textContent = 'Ошибка установки';
      progressError.textContent = p.error;
      progressError.hidden = false;
      retryBtn.hidden = false;
      cancelBtn.hidden = true;
    } else if (p.cancelled) {
      progressTitle.textContent = 'Установка отменена';
      retryBtn.hidden = false;
      cancelBtn.hidden = true;
    } else if (p.done) {
      completePathEl.textContent = `Установлено в: ${installDirInput.value.trim()}`;
      showScreen('complete');
    }
  });
}

function closeWindow() {
  try {
    const { getCurrentWindow } = resolveTauriIpc();
    const win = getCurrentWindow?.();
    if (win && typeof win.close === 'function') {
      win.close();
      return;
    }
  } catch {
    // Fallback below
  }
  window.close();
}

const screens = [...document.querySelectorAll('.in-screen')];
const dots = [...document.querySelectorAll('[data-step-dot]')];

const installDirInput = document.getElementById('in-install-dir');
const spaceInfoEl = document.getElementById('in-space-info');
const optionsError = document.getElementById('in-options-error');
const progressTitle = document.getElementById('in-progress-title');
const progressStage = document.getElementById('in-progress-stage');
const progressBar = document.getElementById('in-progressbar');
const progressFill = document.getElementById('in-bar-fill');
const progressPct = document.getElementById('in-progress-pct');
const progressError = document.getElementById('in-progress-error');
const retryBtn = document.getElementById('btn-retry-options');
const cancelBtn = document.getElementById('btn-cancel-install');
const completePathEl = document.getElementById('in-complete-path');
const uninstallStatus = document.getElementById('in-uninstall-status');
const licenseDialog = document.getElementById('in-license-dialog');

const STEP_INDEX = { welcome: 0, options: 1, progress: 2, complete: 3, uninstall: 1 };

function formatMb(bytes) {
  return `${Math.round(bytes / (1024 * 1024))} МБ`;
}

function showScreen(name) {
  for (const el of screens) {
    el.hidden = el.dataset.screen !== name;
  }
  const activeIdx = STEP_INDEX[name] ?? 0;
  for (const dot of dots) {
    const idx = Number(dot.dataset.stepDot);
    dot.classList.toggle('is-active', idx === activeIdx);
    dot.classList.toggle('is-done', idx < activeIdx);
  }
}

function setProgress(pct, stage) {
  const safe = Math.max(0, Math.min(100, Math.round(pct)));
  progressBar.setAttribute('aria-valuenow', String(safe));
  progressFill.style.width = `${safe}%`;
  progressPct.textContent = `${safe}%`;
  if (stage) progressStage.textContent = stage;
}

async function initPaths() {
  bindProgressListener();
  const { hasTauri, invoke } = resolveTauriIpc();
  if (!hasTauri || !invoke) {
    installDirInput.value = 'C:\\Users\\User\\AppData\\Local\\Programs\\Sutemi';
    spaceInfoEl.textContent = 'Режим предпросмотра UI: реальная установка работает в сборке Tauri 2 на Windows 11 (~650 МБ).';
    return;
  }
  try {
    const info = await invoke('get_default_paths');
    installDirInput.value = info.install_dir;
    const freeText = info.free_bytes ? ` · свободно: ${formatMb(info.free_bytes)}` : '';
    spaceInfoEl.textContent = `Требуется: ~${formatMb(info.required_bytes)}${freeText}`;
    if (info.uninstall_mode) showScreen('uninstall');
  } catch (err) {
    optionsError.textContent = String(err);
    optionsError.hidden = false;
  }
}

// Custom local mascot upload (zero repo commits)
document.getElementById('in-art-file').addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file || file.size > 3 * 1024 * 1024) return;
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
      document.getElementById('in-mascot').src = reader.result;
    }
  };
  reader.readAsDataURL(file);
});

document.getElementById('btn-to-options').addEventListener('click', () => {
  initPaths();
  showScreen('options');
});
document.getElementById('btn-back-welcome').addEventListener('click', () => showScreen('welcome'));
document.getElementById('btn-open-uninstall').addEventListener('click', () => showScreen('uninstall'));
document.getElementById('btn-uninstall-back').addEventListener('click', () => showScreen('welcome'));
document.getElementById('btn-open-license').addEventListener('click', () => licenseDialog.showModal());
document.getElementById('btn-close-license').addEventListener('click', () => licenseDialog.close());
document.getElementById('btn-retry-options').addEventListener('click', () => showScreen('options'));

document.getElementById('btn-start-install').addEventListener('click', async () => {
  const targetDir = installDirInput.value.trim();
  if (!targetDir) {
    optionsError.textContent = 'Укажите папку установки.';
    optionsError.hidden = false;
    return;
  }
  optionsError.hidden = true;
  progressError.hidden = true;
  retryBtn.hidden = true;
  cancelBtn.hidden = false;
  progressTitle.textContent = 'Установка SUTEMI…';
  setProgress(0, 'Инициализация…');
  showScreen('progress');

  bindProgressListener();
  const { hasTauri, invoke } = resolveTauriIpc();
  if (!hasTauri || !invoke) {
    progressError.textContent = 'Установка недоступна в браузерном предпросмотре. Запустите sutemi-setup.exe на Windows 10/11.';
    progressError.hidden = false;
    retryBtn.hidden = false;
    cancelBtn.hidden = true;
    return;
  }

  try {
    await invoke('start_install', {
      options: {
        install_dir: targetDir,
        create_desktop_shortcut: document.getElementById('in-chk-desktop').checked,
        create_start_menu_shortcut: document.getElementById('in-chk-start').checked,
        expected_sha256: null,
      },
    });
  } catch (err) {
    progressError.textContent = String(err);
    progressError.hidden = false;
    retryBtn.hidden = false;
    cancelBtn.hidden = true;
  }
});

cancelBtn.addEventListener('click', async () => {
  const { hasTauri, invoke } = resolveTauriIpc();
  if (hasTauri && invoke) {
    await invoke('cancel_install');
  }
  progressStage.textContent = 'Отмена установки…';
});

document.getElementById('btn-launch-sutemi').addEventListener('click', async () => {
  const { hasTauri, invoke } = resolveTauriIpc();
  if (!hasTauri || !invoke) return;
  try {
    await invoke('launch_sutemi', { installDir: installDirInput.value.trim() });
    closeWindow();
  } catch (err) {
    completePathEl.textContent = String(err);
  }
});

document.getElementById('btn-close-installer').addEventListener('click', () => closeWindow());

document.getElementById('btn-confirm-uninstall').addEventListener('click', async () => {
  const { hasTauri, invoke } = resolveTauriIpc();
  if (!hasTauri || !invoke) {
    uninstallStatus.textContent = 'Удаление работает только внутри sutemi-setup.exe на Windows.';
    uninstallStatus.hidden = false;
    return;
  }
  try {
    await invoke('uninstall_sutemi', {
      installDir: installDirInput.value.trim(),
      removeProfile: document.getElementById('in-chk-remove-profile').checked,
    });
    uninstallStatus.textContent = 'SUTEMI удалён. Профиль сохранён (если галочка не была отмечена).';
    uninstallStatus.hidden = false;
  } catch (err) {
    uninstallStatus.textContent = String(err);
    uninstallStatus.hidden = false;
  }
});

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => initPaths(), { once: true });
} else {
  initPaths();
}
