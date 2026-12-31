/**
 * SUTEMI — Pure decoupled Character Packs logic (no DOM, zero background loops).
 * Supports single image, random per New Tab, and day-night switching, optional
 * 2-frame blink (`eyes-open` / `eyes-closed`), muted accent color extraction helper,
 * and strict rejection of heavy animated formats (GIF/MP4/WebM/Live2D).
 */

export const PACK_MAX_EDGE = 1600;
export const PACK_MAX_FILE_BYTES = 8 * 1024 * 1024;
export const PACK_MAX_PACKS = 12;
export const PACK_MAX_FRAMES_PER_PACK = 24;

export const PACK_MODES = [
  { id: 'single', label: 'Одна картинка' },
  { id: 'random', label: 'Случайная на каждую вкладку' },
  { id: 'day-night', label: 'День / Ночь по времени' },
];

const ALLOWED_EXT_RE = /\.(avif|webp|png|jpe?g)$/i;
const ALLOWED_MIME_SET = new Set(['image/avif', 'image/webp', 'image/png', 'image/jpeg']);
const BANNED_EXT_RE = /\.(gif|mp4|webm|mov|mkv|avi|m4v|moc3|live2d)$/i;

export const DEFAULT_PACK_STORE = {
  version: 1,
  mode: 'single',
  activePackId: null,
  activeFrameId: null,
  useExtractedAccent: false,
  packs: [],
};

export function isAllowedPackImage(fileName = '', mimeType = '') {
  const name = String(fileName || '').trim();
  const mime = String(mimeType || '').trim().toLowerCase();
  if (BANNED_EXT_RE.test(name)) return false;
  if (mime === 'image/gif' || mime.startsWith('video/')) return false;
  if (mime && ALLOWED_MIME_SET.has(mime)) return true;
  if (!mime && ALLOWED_EXT_RE.test(name)) return true;
  return ALLOWED_EXT_RE.test(name) && (!mime || mime === 'application/octet-stream');
}

export function stripExtension(fileName = '') {
  return String(fileName || '').replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '');
}

export function detectSlotFromFilename(fileName = '') {
  const base = stripExtension(fileName).toLowerCase();
  if (/(?:^|[\s._-])(night|dark|evening|midnight|moon|ночь|вечер)(?:$|[\s._-])/.test(base)) {
    return 'night';
  }
  if (/(?:^|[\s._-])(day|light|morning|sun|день|утро)(?:$|[\s._-])/.test(base)) {
    return 'day';
  }
  return 'any';
}

function getBlinkBaseAndRole(fileName = '') {
  const stem = stripExtension(fileName).toLowerCase();
  if (/(?:[\s._-])(eyes[\s._-]?closed|closed|blink)$/.test(stem)) {
    return {
      key: stem.replace(/(?:[\s._-])(eyes[\s._-]?closed|closed|blink)$/, '').trim() || stem,
      role: 'closed',
    };
  }
  if (/(?:[\s._-])(eyes[\s._-]?open|open)$/.test(stem)) {
    return {
      key: stem.replace(/(?:[\s._-])(eyes[\s._-]?open|open)$/, '').trim() || stem,
      role: 'open',
    };
  }
  return { key: stem, role: 'single' };
}

/**
 * Groups uploaded files into logical frames, pairing optional `eyes-open` / `eyes-closed`
 * (or `-blink`) variants sharing the same base filename.
 */
export function pairBlinkFrames(fileEntries) {
  if (!Array.isArray(fileEntries)) return [];
  const buckets = new Map();

  for (const entry of fileEntries) {
    if (!entry || !entry.name) continue;
    const { key, role } = getBlinkBaseAndRole(entry.name);
    if (!buckets.has(key)) {
      buckets.set(key, {
        baseName: stripExtension(entry.name).replace(/(?:[\s._-])(eyes[\s._-]?(?:open|closed)|open|closed|blink)$/i, '').trim() || stripExtension(entry.name),
        slot: detectSlotFromFilename(entry.name),
        open: null,
        closed: null,
      });
    }
    const bucket = buckets.get(key);
    if (role === 'closed') {
      bucket.closed = entry;
    } else if (!bucket.open || role === 'open') {
      bucket.open = entry;
    }
    if (bucket.slot === 'any') {
      bucket.slot = detectSlotFromFilename(entry.name);
    }
  }

  const pairs = [];
  for (const [key, bucket] of buckets.entries()) {
    if (bucket.open) {
      pairs.push({
        key,
        label: bucket.baseName.slice(0, 48),
        slot: bucket.slot,
        open: bucket.open,
        closed: bucket.closed,
      });
    } else if (bucket.closed) {
      // Standalone closed image falls back to single open slot so user doesn't lose the file
      pairs.push({
        key,
        label: bucket.baseName.slice(0, 48),
        slot: bucket.slot,
        open: bucket.closed,
        closed: null,
      });
    }
  }
  return pairs;
}

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function rgbToHsl(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h /= 6;
  }
  return { h, s, l };
}

function hslToHex(h, s, l) {
  const hue2rgb = (p, q, t) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  let r;
  let g;
  let b;
  if (s === 0) {
    r = l;
    g = l;
    b = l;
  } else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1 / 3);
  }
  const toHex = (v) => clamp(Math.round(v * 255), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Converts an average RGB sample from a 32x32 canvas into a restrained,
 * dark-UI-readable muted accent hex (never neon, never washed-out pure white).
 */
export function muteExtractedRgb(r, g, b) {
  const { h, s, l } = rgbToHsl(clamp(r, 0, 255), clamp(g, 0, 255), clamp(b, 0, 255));
  const mutedS = s < 0.08 ? 0.06 : clamp(s * 0.62, 0.22, 0.52);
  const readableL = clamp(l < 0.45 ? 0.72 : l, 0.66, 0.8);
  return hslToHex(h, mutedS, readableL);
}

/**
 * Picks average color from RGBA pixel buffer (e.g. 32x32 ImageData.data)
 * ignoring transparent and near-black/near-white pixels.
 */
export function extractMutedAccentFromPixels(rgbaData) {
  if (!rgbaData || rgbaData.length < 4) return null;
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let weightSum = 0;

  for (let i = 0; i + 3 < rgbaData.length; i += 4) {
    const a = rgbaData[i + 3];
    if (a < 128) continue;
    const r = rgbaData[i];
    const g = rgbaData[i + 1];
    const b = rgbaData[i + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const lum = (max + min) / 2;
    if (lum < 22 || lum > 240) continue;
    const chroma = max - min;
    const w = 1 + chroma / 64;
    rSum += r * w;
    gSum += g * w;
    bSum += b * w;
    weightSum += w;
  }

  if (weightSum === 0) return null;
  return muteExtractedRgb(rSum / weightSum, gSum / weightSum, bSum / weightSum);
}

export function sanitizeHexColor(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed.toLowerCase() : null;
}

export function sanitizePackFrame(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 64) : null;
  const open = typeof raw.eyesOpenDataUrl === 'string' && raw.eyesOpenDataUrl.startsWith('data:image/')
    ? raw.eyesOpenDataUrl
    : null;
  if (!id || !open) return null;
  const closed = typeof raw.eyesClosedDataUrl === 'string' && raw.eyesClosedDataUrl.startsWith('data:image/')
    ? raw.eyesClosedDataUrl
    : null;
  const slot = raw.slot === 'day' || raw.slot === 'night' ? raw.slot : 'any';
  const label = typeof raw.label === 'string' && raw.label.trim() ? raw.label.trim().slice(0, 48) : 'Кадр';
  return {
    id,
    label,
    slot,
    eyesOpenDataUrl: open,
    eyesClosedDataUrl: closed,
    accentHex: sanitizeHexColor(raw.accentHex),
    hasAlpha: Boolean(raw.hasAlpha),
  };
}

export function sanitizePackStore(raw) {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PACK_STORE, packs: [] };
  const mode = PACK_MODES.some((m) => m.id === raw.mode) ? raw.mode : 'single';
  const packs = [];
  if (Array.isArray(raw.packs)) {
    for (const p of raw.packs.slice(0, PACK_MAX_PACKS)) {
      if (!p || typeof p !== 'object') continue;
      const id = typeof p.id === 'string' && p.id.trim() ? p.id.trim().slice(0, 64) : null;
      const name = typeof p.name === 'string' && p.name.trim() ? p.name.trim().slice(0, 48) : 'Мой пак';
      const frames = Array.isArray(p.frames)
        ? p.frames.map(sanitizePackFrame).filter(Boolean).slice(0, PACK_MAX_FRAMES_PER_PACK)
        : [];
      if (!id || frames.length === 0) continue;
      packs.push({ id, name, frames });
    }
  }
  const activePackId = packs.some((p) => p.id === raw.activePackId)
    ? raw.activePackId
    : (packs[0]?.id ?? null);
  const activePack = packs.find((p) => p.id === activePackId) ?? null;
  const activeFrameId = activePack && activePack.frames.some((f) => f.id === raw.activeFrameId)
    ? raw.activeFrameId
    : (activePack?.frames[0]?.id ?? null);

  return {
    version: 1,
    mode,
    activePackId,
    activeFrameId,
    useExtractedAccent: Boolean(raw.useExtractedAccent),
    packs,
  };
}

/**
 * Selects the frame to display according to the active pack mode:
 *  - `single`: activeFrameId (or first frame)
 *  - `random`: random frame from active pack (avoids repeating lastFrameId if >= 2 frames)
 *  - `day-night`: `day` for 07:00..19:59, `night` for 20:00..06:59 (with graceful fallback)
 */
export function selectActiveFrame(store, { hour = new Date().getHours(), rng = Math.random, lastFrameId = null } = {}) {
  const safe = sanitizePackStore(store);
  const pack = safe.packs.find((p) => p.id === safe.activePackId) ?? null;
  if (!pack || pack.frames.length === 0) return { pack: null, frame: null };

  if (safe.mode === 'random' && pack.frames.length > 1) {
    const pool = lastFrameId
      ? pack.frames.filter((f) => f.id !== lastFrameId)
      : pack.frames;
    const list = pool.length > 0 ? pool : pack.frames;
    const idx = Math.floor(clamp(rng(), 0, 0.999999) * list.length);
    return { pack, frame: list[idx] };
  }

  if (safe.mode === 'day-night') {
    const isDay = hour >= 7 && hour < 20;
    const preferred = isDay ? 'day' : 'night';
    const match = pack.frames.find((f) => f.slot === preferred);
    if (match) return { pack, frame: match };
    // Fallback: index 0 for day, index 1 (or 0) for night
    return { pack, frame: isDay ? pack.frames[0] : (pack.frames[1] ?? pack.frames[0]) };
  }

  const single = pack.frames.find((f) => f.id === safe.activeFrameId) ?? pack.frames[0];
  return { pack, frame: single };
}

/**
 * Advances to the next frame inside the active pack, or wraps to the next pack.
 */
export function cycleNextPackOrFrame(store) {
  const safe = sanitizePackStore(store);
  if (safe.packs.length === 0) return { store: safe, pack: null, frame: null };

  const pIdx = safe.packs.findIndex((p) => p.id === safe.activePackId);
  const pack = safe.packs[pIdx] ?? safe.packs[0];
  const fIdx = pack.frames.findIndex((f) => f.id === safe.activeFrameId);

  if (fIdx >= 0 && fIdx + 1 < pack.frames.length) {
    const nextFrame = pack.frames[fIdx + 1];
    return {
      store: { ...safe, activePackId: pack.id, activeFrameId: nextFrame.id },
      pack,
      frame: nextFrame,
    };
  }

  const nextPack = safe.packs[(pIdx + 1) % safe.packs.length];
  const nextFrame = nextPack.frames[0];
  return {
    store: { ...safe, activePackId: nextPack.id, activeFrameId: nextFrame.id },
    pack: nextPack,
    frame: nextFrame,
  };
}

export function deletePackById(store, packId) {
  const safe = sanitizePackStore(store);
  const packs = safe.packs.filter((p) => p.id !== packId);
  return sanitizePackStore({ ...safe, packs });
}
