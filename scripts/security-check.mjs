/**
 * SUTEMI — Automated CI security hardening gate (`scripts/security-check.mjs`).
 *
 * Checks the repository against regressions in P0–P3 security invariants:
 *   - RLBox WASM sandboxing not disabled in mozconfig
 *   - Firefox AutoConfig sandbox NOT disabled (`general.config.sandbox_enabled = false`)
 *   - `xpinstall.signatures.required`, `https_only_mode`, `security.tls.version.min`,
 *     and `security.pki.crlite_mode` not weakened
 *   - Zero `image/svg+xml` in user file-upload `accept` attributes / assignments
 *   - Zero DOM/code-injection sinks (`innerHTML`, `outerHTML`, `insertAdjacentHTML`,
 *     `document.write`, `eval(`, `new Function(`) in browser/installer/feature code
 *   - Strict `<meta http-equiv="Content-Security-Policy">` on internal HTML pages
 *     and no `'unsafe-eval'` / `'unsafe-inline'` in HTML CSP or Tauri CSP
 *   - All GitHub Actions `uses:` pinned to immutable 40-char commit SHAs (no `@v4`/`@main`)
 *   - No `.unwrap()` / `.expect(` outside `#[cfg(test)]` in installer Rust sources
 *   - No active `MOZ_LOG` in configs or release workflows
 *
 * Run: `node scripts/security-check.mjs`
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const INTERNAL_HTML_PAGES = [
  'browser/newtab/index.html',
  'browser/settings/index.html',
  'browser/updates/index.html',
  'browser/gallery/index.html',
  'installer/ui/index.html',
];

function stripLineComments(text, commentPrefix = '//') {
  return String(text)
    .split(/\r?\n/)
    .filter((line) => {
      const trimmed = line.trim();
      if (commentPrefix === '#') {
        return !trimmed.startsWith('#');
      }
      return !trimmed.startsWith('//') && !trimmed.startsWith('/*') && !trimmed.startsWith('*');
    })
    .join('\n');
}

/**
 * Pure rule helpers exported for unit testing in `browser/shared/security-hardening.test.mjs`.
 */
export function checkMozconfigSecurity(text, fileLabel = 'mozconfig') {
  const issues = [];
  const active = stripLineComments(text, '#');
  if (/--without-wasm-sandboxed-libraries\b/.test(active)) {
    issues.push(`${fileLabel}: RLBox must remain enabled (remove --without-wasm-sandboxed-libraries)`);
  }
  if (/\bMOZ_LOG\b/.test(active)) {
    issues.push(`${fileLabel}: active MOZ_LOG is forbidden in production builds`);
  }
  return issues;
}

export function checkPrefsSecurity(text, fileLabel = 'prefs.js') {
  const issues = [];
  const active = stripLineComments(text, '//');
  if (/general\.config\.sandbox_enabled["']?\s*,\s*false/.test(active)) {
    issues.push(`${fileLabel}: general.config.sandbox_enabled must NOT be false`);
  }
  if (/xpinstall\.signatures\.required["']?\s*,\s*false/.test(active)) {
    issues.push(`${fileLabel}: xpinstall.signatures.required must stay true`);
  }
  if (/dom\.security\.https_only_mode["']?\s*,\s*false/.test(active)) {
    issues.push(`${fileLabel}: dom.security.https_only_mode must stay true`);
  }
  if (/security\.tls\.version\.min["']?\s*,\s*[012]\b/.test(active)) {
    issues.push(`${fileLabel}: security.tls.version.min must be >= 3 (TLS 1.2+)`);
  }
  if (/security\.pki\.crlite_mode["']?\s*,\s*0\b/.test(active)) {
    issues.push(`${fileLabel}: security.pki.crlite_mode must not be 0 (disabled)`);
  }
  if (/\bMOZ_LOG\b/.test(active)) {
    issues.push(`${fileLabel}: active MOZ_LOG is forbidden`);
  }
  return issues;
}

export function checkHtmlCspSecurity(htmlText, fileLabel = 'index.html') {
  const issues = [];
  const cspMatch = htmlText.match(
    /<meta\b[^>]*http-equiv\s*=\s*["']Content-Security-Policy["'][^>]*content\s*=\s*(?:"([^"]+)"|'([^']+)')/is,
  );
  if (!cspMatch) {
    issues.push(`${fileLabel}: missing <meta http-equiv="Content-Security-Policy">`);
  } else {
    const policy = cspMatch[1] ?? cspMatch[2] ?? '';
    if (/'unsafe-inline'/i.test(policy)) {
      issues.push(`${fileLabel}: CSP must NOT allow 'unsafe-inline'`);
    }
    if (/'unsafe-eval'/i.test(policy)) {
      issues.push(`${fileLabel}: CSP must NOT allow 'unsafe-eval'`);
    }
    if (!/script-src\s+'self'/i.test(policy)) {
      issues.push(`${fileLabel}: CSP must restrict script-src to 'self'`);
    }
    if (!/object-src\s+'none'/i.test(policy)) {
      issues.push(`${fileLabel}: CSP must include object-src 'none'`);
    }
    if (!/default-src\s+'(none|self)'/i.test(policy)) {
      issues.push(`${fileLabel}: CSP must include default-src 'none' or 'self'`);
    }
    if (/connect-src\s+https:\s*(;|$)/i.test(policy)) {
      issues.push(`${fileLabel}: CSP must NOT use wildcard connect-src https: (use 'none' or explicit allowlist)`);
    }
  }
  const acceptMatches = htmlText.matchAll(/\baccept\s*=\s*["']([^"']*)["']/gi);
  for (const m of acceptMatches) {
    if (/image\/svg\+xml/i.test(m[1])) {
      issues.push(`${fileLabel}: user file upload accept="..." must NOT allow image/svg+xml`);
    }
  }
  return issues;
}

export function checkTauriCspSecurity(tauriJson, fileLabel = 'tauri.conf.json') {
  const issues = [];
  const csp = tauriJson?.app?.security?.csp;
  if (typeof csp !== 'string' || !csp.trim()) {
    issues.push(`${fileLabel}: missing app.security.csp string`);
    return issues;
  }
  if (/'unsafe-inline'/i.test(csp)) {
    issues.push(`${fileLabel}: Tauri CSP must NOT allow 'unsafe-inline'`);
  }
  if (/'unsafe-eval'/i.test(csp)) {
    issues.push(`${fileLabel}: Tauri CSP must NOT allow 'unsafe-eval'`);
  }
  if (!/default-src\s+'(none|self)'/i.test(csp)) {
    issues.push(`${fileLabel}: Tauri CSP must restrict default-src to 'none' or 'self'`);
  }
  if (!/script-src\s+'self'/i.test(csp)) {
    issues.push(`${fileLabel}: Tauri CSP must restrict script-src to 'self'`);
  }
  if (!/object-src\s+'none'/i.test(csp)) {
    issues.push(`${fileLabel}: Tauri CSP must include object-src 'none'`);
  }
  return issues;
}

export function checkScriptSinksSecurity(codeText, fileLabel = 'script.mjs') {
  const issues = [];
  const active = stripLineComments(codeText, '//');
  const banned = [
    { re: /\binnerHTML\b/, label: 'innerHTML' },
    { re: /\bouterHTML\b/, label: 'outerHTML' },
    { re: /\binsertAdjacentHTML\b/, label: 'insertAdjacentHTML' },
    { re: /\bdocument\.write\s*\(/, label: 'document.write(' },
    { re: /\beval\s*\(/, label: 'eval(' },
    { re: /\bnew\s+Function\s*\(/, label: 'new Function(' },
  ];
  for (const rule of banned) {
    if (rule.re.test(active)) {
      issues.push(`${fileLabel}: forbidden DOM/code-injection sink "${rule.label}"`);
    }
  }
  if (/\.accept\s*=\s*["'][^"']*image\/svg\+xml/i.test(active)) {
    issues.push(`${fileLabel}: JS .accept assignment must NOT allow image/svg+xml`);
  }
  return issues;
}

export function checkWorkflowSecurity(yamlText, fileLabel = 'workflow.yml') {
  const issues = [];
  const lines = String(yamlText).split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const trimmed = line.trim();
    if (trimmed.startsWith('#')) continue;

    if (/general\.config\.sandbox_enabled["']?\s*,\s*false/.test(trimmed)) {
      issues.push(`${fileLabel}:${i + 1}: workflow must NOT set general.config.sandbox_enabled to false`);
    }
    if (/\bMOZ_LOG\b\s*=/.test(trimmed)) {
      issues.push(`${fileLabel}:${i + 1}: active MOZ_LOG assignment is forbidden in release workflows`);
    }

    const usesMatch = trimmed.match(/^-?\s*uses:\s*([^\s#]+)/);
    if (usesMatch) {
      const ref = usesMatch[1];
      if (!ref.startsWith('./') && !ref.startsWith('docker://')) {
        if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_./-]+@[0-9a-f]{40}$/.test(ref)) {
          issues.push(`${fileLabel}:${i + 1}: GitHub Action "${ref}" must be pinned to a 40-char commit SHA`);
        }
      }
    }
  }
  return issues;
}

export function checkRustSecurity(rsText, fileLabel = 'main.rs') {
  const issues = [];
  const runtimePart = String(rsText).split('#[cfg(test)]')[0];
  const active = stripLineComments(runtimePart, '//');
  if (/\.(unwrap|expect)\s*\(/.test(active)) {
    issues.push(`${fileLabel}: runtime Rust code must NOT use .unwrap() or .expect()`);
  }
  return issues;
}

function walkByExt(dir, exts) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkByExt(full, exts));
    } else if (exts.some((ext) => entry.name.toLowerCase().endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

export function runSecurityAudit(rootDir = process.cwd()) {
  const issues = [];

  // 1. Mozconfigs
  for (const file of walkByExt(path.join(rootDir, 'configs'), ['mozconfig'])) {
    const rel = path.relative(rootDir, file);
    issues.push(...checkMozconfigSecurity(fs.readFileSync(file, 'utf8'), rel));
  }

  // 2. Pref files
  for (const rel of ['configs/prefs/sutemi-defaults.js', 'configs/prefs/user.js']) {
    const full = path.join(rootDir, rel);
    if (fs.existsSync(full)) {
      issues.push(...checkPrefsSecurity(fs.readFileSync(full, 'utf8'), rel));
    }
  }

  // 3. Internal HTML pages CSP + upload accept check
  for (const rel of INTERNAL_HTML_PAGES) {
    const full = path.join(rootDir, rel);
    if (!fs.existsSync(full)) {
      issues.push(`${rel}: required internal HTML page is missing`);
      continue;
    }
    issues.push(...checkHtmlCspSecurity(fs.readFileSync(full, 'utf8'), rel));
  }

  // 4. Tauri CSP
  const tauriConfPath = path.join(rootDir, 'installer/src-tauri/tauri.conf.json');
  if (fs.existsSync(tauriConfPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(tauriConfPath, 'utf8'));
      issues.push(...checkTauriCspSecurity(parsed, 'installer/src-tauri/tauri.conf.json'));
    } catch (err) {
      issues.push(`installer/src-tauri/tauri.conf.json: invalid JSON (${err.message})`);
    }
  }

  // 5. JS / MJS / sys.mjs DOM & code-injection sinks (exclude *.test.mjs fixtures)
  for (const folder of ['browser', 'installer/ui', 'sutemi-features']) {
    for (const file of walkByExt(path.join(rootDir, folder), ['.mjs', '.js'])) {
      if (file.endsWith('.test.mjs')) continue;
      const rel = path.relative(rootDir, file);
      issues.push(...checkScriptSinksSecurity(fs.readFileSync(file, 'utf8'), rel));
    }
  }

  // 6. GitHub Actions workflows (pinned SHAs, no sandbox_enabled=false, no MOZ_LOG)
  for (const file of walkByExt(path.join(rootDir, '.github/workflows'), ['.yml', '.yaml'])) {
    const rel = path.relative(rootDir, file);
    issues.push(...checkWorkflowSecurity(fs.readFileSync(file, 'utf8'), rel));
  }

  // 7. Rust installer sources
  for (const file of walkByExt(path.join(rootDir, 'installer/src-tauri/src'), ['.rs'])) {
    const rel = path.relative(rootDir, file);
    issues.push(...checkRustSecurity(fs.readFileSync(file, 'utf8'), rel));
  }

  return issues;
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  const issues = runSecurityAudit(process.cwd());
  if (issues.length > 0) {
    console.error('SUTEMI security check FAILED:');
    for (const item of issues) {
      console.error(`  - ${item}`);
    }
    process.exit(1);
  }
  console.log('SUTEMI security check passed (0 issues).');
}
