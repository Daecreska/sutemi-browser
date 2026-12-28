/**
 * Workaround for upstream Windows bug in @zen-browser/surfer:
 * `dist/constants/index.js` calls `execa.sync('where.exe git.exe')` (a single string
 * with a space), which execa executes as `"where.exe git.exe"` on Windows and crashes
 * immediately on every command including `surfer --version`.
 *
 * Usage:
 *   node scripts/patch-surfer-win.mjs [optional-surfer-dist-dir]
 */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

function resolveSurferDist() {
  const custom = process.argv[2];
  if (custom) return path.resolve(custom);
  const globalRoot = execSync('npm root -g', { encoding: 'utf8' }).trim();
  return path.join(globalRoot, '@zen-browser', 'surfer', 'dist');
}

function walkJsFiles(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkJsFiles(full));
    else if (entry.name.endsWith('.js')) out.push(full);
  }
  return out;
}

export function patchWhereExeCalls(source) {
  // 1. Replace sync('where.exe git.exe') / execaSync("where.exe git.exe", {...}) -> ('where.exe', ['git.exe']...)
  let updated = source.replace(
    /(\b(?:sync|execaSync)\)\s*|\b(?:sync|execaSync))\(\s*(['"`])where\.exe\s+([^'"`$\r\n]+)\2/g,
    (_match, fnPart, _quote, rawArgs) => {
      const argsList = rawArgs
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map((arg) => JSON.stringify(arg))
        .join(', ');
      return `${fnPart}('where.exe', [${argsList}]`;
    },
  );

  // 2. Replace commandSync('where.exe git.exe') -> ensure shell execution if present
  updated = updated.replace(
    /(\bcommandSync)\(\s*(['"`])where\.exe\s+([^'"`$\r\n]+)\2\s*\)/g,
    (_match, fnPart, _quote, rawArgs) =>
      `${fnPart}(${JSON.stringify(`where.exe ${rawArgs.trim()}`)}, { shell: true })`,
  );

  return updated;
}

// Run as CLI when executed directly
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('patch-surfer-win.mjs')) {
  const distDir = resolveSurferDist();
  if (!fs.existsSync(distDir)) {
    console.error(`surfer dist directory not found: ${distDir}`);
    process.exit(1);
  }

  let patchedCount = 0;
  for (const file of walkJsFiles(distDir)) {
    const src = fs.readFileSync(file, 'utf8');
    const next = patchWhereExeCalls(src);
    if (next !== src) {
      fs.writeFileSync(file, next, 'utf8');
      console.log(`Patched where.exe call in: ${file}`);
      patchedCount += 1;
    }
  }

  if (patchedCount === 0) {
    const constFile = path.join(distDir, 'constants', 'index.js');
    console.warn('Warning: no where.exe execa call matched the patch pattern.');
    if (fs.existsSync(constFile)) {
      const lines = fs.readFileSync(constFile, 'utf8').split(/\r?\n/);
      console.warn('constants/index.js lines 88-102:');
      for (let i = 87; i < Math.min(102, lines.length); i += 1) {
        console.warn(`${i + 1}: ${lines[i]}`);
      }
    }
  } else {
    console.log(`Successfully patched ${patchedCount} file(s) in @zen-browser/surfer.`);
  }
}
