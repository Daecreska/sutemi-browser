/**
 * SUTEMI — Pure decoupled custom art slot configuration & optimization math.
 * Automatically resizes/compresses user-loaded local images to WebP via canvas
 * in the browser runtime so VRAM/RAM stays lean (especially on 2 GB shared AMD iGPU).
 */

export const ART_SLOTS = [
  { id: 'newtab', label: 'New Tab', maxWidth: 1280, maxHeight: 1080, quality: 0.82 },
  { id: 'settings-banner', label: 'Шапка настроек', maxWidth: 1200, maxHeight: 320, quality: 0.8 },
  { id: 'privacy-banner', label: 'Панель приватности', maxWidth: 1200, maxHeight: 320, quality: 0.8 },
  { id: 'splash', label: 'Заставка при запуске', maxWidth: 960, maxHeight: 540, quality: 0.82 },
];

export const DEFAULT_ART_CONFIG = {
  dataUrl: null,
  rotation: 0, // 0, 90, 180, 270
  focusX: 50, // 0..100 %
  focusY: 50, // 0..100 %
  zoom: 1, // 1..2.5
  monochrome: true,
  dim: 25, // 0..80 %
  blur: 0, // 0..16 px
  vignette: 72, // 0..100 %
};

export function clampNumber(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

export function normalizeRotation(deg) {
  const n = Math.round(Number(deg) || 0) % 360;
  const positive = (n + 360) % 360;
  return Math.round(positive / 90) * 90 % 360;
}

export function rotateSlot90(config) {
  return {
    ...sanitizeArtConfig(config),
    rotation: normalizeRotation((config?.rotation ?? 0) + 90),
  };
}

export function sanitizeArtConfig(raw) {
  const base = { ...DEFAULT_ART_CONFIG };
  if (!raw || typeof raw !== 'object') return base;

  if (typeof raw.dataUrl === 'string' && raw.dataUrl.startsWith('data:image/')) {
    base.dataUrl = raw.dataUrl;
  }
  base.rotation = normalizeRotation(raw.rotation);
  base.focusX = clampNumber(raw.focusX, 0, 100, DEFAULT_ART_CONFIG.focusX);
  base.focusY = clampNumber(raw.focusY, 0, 100, DEFAULT_ART_CONFIG.focusY);
  base.zoom = clampNumber(raw.zoom, 1, 2.5, DEFAULT_ART_CONFIG.zoom);
  base.monochrome = typeof raw.monochrome === 'boolean' ? raw.monochrome : true;
  base.dim = clampNumber(raw.dim, 0, 80, DEFAULT_ART_CONFIG.dim);
  base.blur = clampNumber(raw.blur, 0, 16, DEFAULT_ART_CONFIG.blur);
  base.vignette = clampNumber(raw.vignette, 0, 100, DEFAULT_ART_CONFIG.vignette);
  return base;
}

/**
 * Computes scaled output dimensions preserving aspect ratio within slot budget.
 */
export function computeTargetDimensions(srcWidth, srcHeight, maxWidth, maxHeight) {
  const w = Math.max(1, Number(srcWidth) || 1);
  const h = Math.max(1, Number(srcHeight) || 1);
  const mw = Math.max(1, Number(maxWidth) || w);
  const mh = Math.max(1, Number(maxHeight) || h);
  const ratio = Math.min(1, mw / w, mh / h);
  return {
    width: Math.max(1, Math.round(w * ratio)),
    height: Math.max(1, Math.round(h * ratio)),
  };
}

/**
 * Produces CSS style strings for live preview of an art slot.
 */
export function buildArtPreviewStyles(config) {
  const cfg = sanitizeArtConfig(config);
  const filterParts = [];
  if (cfg.monochrome) filterParts.push('grayscale(1)');
  if (cfg.blur > 0) filterParts.push(`blur(${cfg.blur}px)`);
  if (cfg.dim > 0) filterParts.push(`brightness(${Math.max(0.2, 1 - cfg.dim / 100).toFixed(2)})`);

  return {
    objectPosition: `${cfg.focusX}% ${cfg.focusY}%`,
    transform: `rotate(${cfg.rotation}deg) scale(${cfg.zoom.toFixed(2)})`,
    filter: filterParts.length > 0 ? filterParts.join(' ') : 'none',
    vignetteOpacity: (cfg.vignette / 100).toFixed(2),
  };
}

/**
 * Browser-only helper: decodes a local image file, rotates/scales within slot budget,
 * and encodes as WebP data URL to minimize RAM/VRAM footprint.
 */
export async function optimizeLocalImageFile(file, slotId) {
  const slot = ART_SLOTS.find((item) => item.id === slotId) ?? ART_SLOTS[0];
  if (!file || !file.type?.startsWith('image/')) {
    throw new Error('Выберите файл изображения (PNG, JPG, WebP или SVG).');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Исходный файл превышает 15 МБ.');
  }

  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Не удалось декодировать изображение.'));
      el.src = bitmapUrl;
    });

    const target = computeTargetDimensions(
      img.naturalWidth || img.width,
      img.naturalHeight || img.height,
      slot.maxWidth,
      slot.maxHeight,
    );

    const canvas = document.createElement('canvas');
    canvas.width = target.width;
    canvas.height = target.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D недоступен.');
    ctx.drawImage(img, 0, 0, target.width, target.height);

    const dataUrl = canvas.toDataURL('image/webp', slot.quality);
    return {
      dataUrl,
      width: target.width,
      height: target.height,
      approxBytes: Math.round((dataUrl.length * 3) / 4),
    };
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}
