/**
 * SUTEMI — Pure decoupled validator for the open `.sutemi-pack` v1 format.
 * Zero DOM dependencies; tested directly via `node --test browser/shared/sutemi-pack.test.mjs`.
 * Specification: `docs/SUTEMI_PACK_SPEC.md`.
 */

export const SUTEMI_PACK_MAX_ARCHIVE_BYTES = 16 * 1024 * 1024; // 16 MiB
export const SUTEMI_PACK_MAX_FILES = 12;
export const SUTEMI_PACK_MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MiB
export const SUTEMI_PACK_MAX_MANIFEST_BYTES = 64 * 1024; // 64 KiB
export const SUTEMI_PACK_MAX_PREVIEW_EDGE = 400;

export const ALLOWED_PACK_IMAGE_EXTS = new Set(['.avif', '.webp', '.png']);
export const FORBIDDEN_PACK_EXTS = new Set([
  '.js',
  '.mjs',
  '.cjs',
  '.ts',
  '.html',
  '.htm',
  '.xhtml',
  '.svg',
  '.css',
  '.exe',
  '.dll',
  '.bat',
  '.ps1',
  '.sh',
  '.wasm',
  '.gif',
  '.mp4',
  '.webm',
  '.mkv',
  '.avi',
  '.moc3',
  '.zip',
  '.7z',
  '.tar',
  '.rar',
]);

const ID_RE = /^[a-z0-9][a-z0-9_-]{1,63}$/;
const HEX_RE = /^#[0-9a-f]{6}$/i;
const VALID_MODES = new Set(['single', 'random', 'day-night']);

function getExt(name) {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx).toLowerCase() : '';
}

/**
 * Validates a single archive entry path against Zip-Slip, hidden files,
 * nested archives, executables, scripts, SVG, video, and Live2D models.
 */
export function validatePackEntryPath(entryPath, sizeBytes = 0) {
  if (typeof entryPath !== 'string' || !entryPath.trim()) {
    return { ok: false, error: 'Пустое имя файла внутри .sutemi-pack.' };
  }
  if (entryPath.includes('\0') || entryPath.includes('\\') || entryPath.startsWith('/')) {
    return { ok: false, error: `Небезопасный путь внутри архива: ${entryPath}` };
  }
  if (/^[a-z]:/i.test(entryPath)) {
    return { ok: false, error: `Абсолютный Windows-путь запрещён: ${entryPath}` };
  }
  const segments = entryPath.split('/');
  if (segments.some((s) => !s || s === '.' || s === '..')) {
    return { ok: false, error: `Обнаружен Zip-Slip путь: ${entryPath}` };
  }
  if (segments.length > 1) {
    return { ok: false, error: `Файлы должны лежать в корне .sutemi-pack: ${entryPath}` };
  }

  const lower = entryPath.toLowerCase();
  if (lower.endsWith('.sutemi-pack') || lower.endsWith('.model3.json')) {
    return { ok: false, error: `Запрещённый тип файла внутри .sutemi-pack: ${entryPath}` };
  }

  if (lower === 'manifest.json') {
    if (sizeBytes > SUTEMI_PACK_MAX_MANIFEST_BYTES) {
      return { ok: false, error: 'manifest.json превышает лимит 64 КиБ.' };
    }
    return { ok: true, kind: 'manifest', error: null };
  }

  const ext = getExt(lower);
  if (FORBIDDEN_PACK_EXTS.has(ext) || !ALLOWED_PACK_IMAGE_EXTS.has(ext)) {
    return { ok: false, error: `Недопустимое расширение в .sutemi-pack: ${entryPath}` };
  }

  if (sizeBytes > SUTEMI_PACK_MAX_IMAGE_BYTES) {
    return { ok: false, error: `Файл ${entryPath} превышает лимит 8 МиБ.` };
  }

  return { ok: true, kind: 'image', error: null };
}

/**
 * Validates the parsed `manifest.json` against schema v1.
 */
export function validateSutemiPackManifest(rawManifest, availableEntries = null) {
  if (!rawManifest || typeof rawManifest !== 'object' || Array.isArray(rawManifest)) {
    return { ok: false, error: 'manifest.json должен быть JSON-объектом.', manifest: null };
  }
  if (rawManifest.format !== 'sutemi-pack') {
    return { ok: false, error: 'Поле format должно быть строго "sutemi-pack".', manifest: null };
  }
  if (rawManifest.schemaVersion !== 1) {
    return { ok: false, error: 'Поддерживается только schemaVersion: 1.', manifest: null };
  }
  if (typeof rawManifest.id !== 'string' || !ID_RE.test(rawManifest.id)) {
    return { ok: false, error: 'Некорректный id пака (ожидается kebab-case 2..64 символа).', manifest: null };
  }
  const name = String(rawManifest.name || '').trim();
  if (!name || name.length > 80) {
    return { ok: false, error: 'Название пака должно содержать от 1 до 80 символов.', manifest: null };
  }

  const files = rawManifest.files;
  if (!files || typeof files !== 'object' || typeof files.open !== 'string') {
    return { ok: false, error: 'Обязательно поле files.open (например, open.avif или open.webp).', manifest: null };
  }

  const fileSlots = ['open', 'blink', 'foreground', 'preview', 'day', 'night'];
  const normalizedFiles = {};
  for (const slot of fileSlots) {
    if (files[slot] === undefined || files[slot] === null || files[slot] === '') continue;
    const entryName = String(files[slot]);
    const pathCheck = validatePackEntryPath(entryName, 0);
    if (!pathCheck.ok || pathCheck.kind !== 'image') {
      return { ok: false, error: `Некорректный файл в files.${slot}: ${pathCheck.error}`, manifest: null };
    }
    if (availableEntries && !availableEntries.has(entryName)) {
      return { ok: false, error: `Файл files.${slot} (${entryName}) отсутствует в архиве.`, manifest: null };
    }
    normalizedFiles[slot] = entryName;
  }

  const mode = VALID_MODES.has(rawManifest.mode) ? rawManifest.mode : 'single';
  const accentHex = typeof rawManifest.accentHex === 'string' && HEX_RE.test(rawManifest.accentHex)
    ? rawManifest.accentHex.toLowerCase()
    : null;

  const anim = rawManifest.animation && typeof rawManifest.animation === 'object' ? rawManifest.animation : {};
  const blinkRaw = Number(anim.blinkIntervalMs);
  const blinkIntervalMs = Number.isFinite(blinkRaw)
    ? Math.min(15000, Math.max(2500, Math.round(blinkRaw)))
    : 4800;

  return {
    ok: true,
    error: null,
    manifest: {
      format: 'sutemi-pack',
      schemaVersion: 1,
      id: rawManifest.id,
      name,
      author: String(rawManifest.author || '').trim().slice(0, 80),
      license: String(rawManifest.license || '').trim().slice(0, 64),
      createdAt: String(rawManifest.createdAt || '').trim().slice(0, 40),
      accentHex,
      mode,
      files: normalizedFiles,
      animation: {
        breathing: anim.breathing !== false,
        parallax: anim.parallax !== false,
        blinkIntervalMs,
      },
    },
  };
}

/**
 * Validates the complete list of archive entries + manifest before extracting.
 */
export function validateSutemiPackArchive({ totalArchiveBytes = 0, entries = [], manifest = null } = {}) {
  if (totalArchiveBytes > SUTEMI_PACK_MAX_ARCHIVE_BYTES) {
    return { ok: false, error: 'Архив .sutemi-pack превышает лимит 16 МиБ.', manifest: null };
  }
  if (!Array.isArray(entries) || entries.length === 0) {
    return { ok: false, error: 'Архив .sutemi-pack пуст.', manifest: null };
  }
  if (entries.length > SUTEMI_PACK_MAX_FILES) {
    return { ok: false, error: `Слишком много файлов в архиве (максимум ${SUTEMI_PACK_MAX_FILES}).`, manifest: null };
  }

  const entrySet = new Set();
  for (const item of entries) {
    const check = validatePackEntryPath(item.name, item.size || 0);
    if (!check.ok) return { ok: false, error: check.error, manifest: null };
    if (entrySet.has(item.name)) {
      return { ok: false, error: `Дубликат файла в архиве: ${item.name}`, manifest: null };
    }
    entrySet.add(item.name);
  }

  if (!entrySet.has('manifest.json')) {
    return { ok: false, error: 'В корне .sutemi-pack отсутствует обязательный manifest.json.', manifest: null };
  }

  return validateSutemiPackManifest(manifest, entrySet);
}
