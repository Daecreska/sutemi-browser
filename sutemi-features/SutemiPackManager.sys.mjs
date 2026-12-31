/**
 * SUTEMI — Canonical privileged module: `.sutemi-pack` v1 Manager.
 * Layer 1 (`sutemi-features/` — zero upstream Gecko edits).
 * Specification: `docs/SUTEMI_PACK_SPEC.md`.
 *
 * Strictly validates static-only ZIP archives (no JS/HTML/SVG/CSS/EXE/GIF/MP4/Live2D,
 * strict Zip-Slip protection, 16 MiB archive / 8 MiB per-image caps).
 */

import {
  validatePackEntryPath,
  validateSutemiPackArchive,
} from '../shared/sutemi-pack.mjs';

export class SutemiPackManagerClass {
  constructor() {
    this._initialized = false;
    this._packsDir = null;
  }

  init() {
    if (this._initialized) return;
    this._initialized = true;
    try {
      const dir = Services.dirsvc.get('ProfD', Ci.nsIFile);
      dir.append('sutemi-packs');
      if (!dir.exists()) {
        dir.create(Ci.nsIFile.DIRECTORY_TYPE, 0o700);
      }
      this._packsDir = dir;
    } catch (err) {
      this._packsDir = null;
      try {
        Cu.reportError(`SUTEMI PackManager: failed to prepare profile dir — ${err}`);
      } catch {}
    }
  }

  /**
   * Validates a `.sutemi-pack` file on disk using Gecko's native `nsIZipReader`
   * BEFORE extracting a single byte (prevents Zip-Slip and script/video injection).
   */
  inspectPackArchive(nsiFile) {
    if (!nsiFile || !nsiFile.exists()) {
      return { ok: false, error: 'Файл .sutemi-pack не найден.', manifest: null };
    }
    const zipReader = Cc['@mozilla.org/libjar/zip-reader;1'].createInstance(Ci.nsIZipReader);
    try {
      zipReader.open(nsiFile);
      const entries = [];
      const iter = zipReader.findEntries('*');
      while (iter.hasMore()) {
        const name = iter.getNext();
        const item = zipReader.getEntry(name);
        const pathCheck = validatePackEntryPath(name, item.realSize);
        if (!pathCheck.ok) {
          return { ok: false, error: pathCheck.error, manifest: null };
        }
        entries.push({ name, size: item.realSize });
      }

      if (!zipReader.hasEntry('manifest.json')) {
        return { ok: false, error: 'В архиве отсутствует обязательный manifest.json.', manifest: null };
      }

      const stream = zipReader.getInputStream('manifest.json');
      const conv = Cc['@mozilla.org/intl/converter-input-stream;1'].createInstance(
        Ci.nsIConverterInputStream,
      );
      conv.init(stream, 'UTF-8', 0, 0);
      let rawText = '';
      const out = {};
      while (conv.readString(4096, out) !== 0) {
        rawText += out.value;
      }
      conv.close();

      let parsedManifest;
      try {
        parsedManifest = JSON.parse(rawText);
      } catch {
        return { ok: false, error: 'manifest.json содержит некорректный JSON.', manifest: null };
      }

      return validateSutemiPackArchive({
        totalArchiveBytes: nsiFile.fileSize,
        entries,
        manifest: parsedManifest,
      });
    } catch (err) {
      return { ok: false, error: `Ошибка чтения .sutemi-pack: ${err}`, manifest: null };
    } finally {
      try {
        zipReader.close();
      } catch {}
    }
  }

  /**
   * Lists installed pack ids inside `<profile>/sutemi-packs/`.
   */
  listInstalledPacks() {
    this.init();
    if (!this._packsDir || !this._packsDir.exists()) return [];
    const results = [];
    try {
      const iter = this._packsDir.directoryEntries;
      while (iter.hasMoreElements()) {
        const child = iter.getNext().QueryInterface(Ci.nsIFile);
        if (child.isDirectory()) {
          results.push(child.leafName);
        }
      }
    } catch {}
    return results.sort();
  }
}

export const SutemiPackManager = new SutemiPackManagerClass();
