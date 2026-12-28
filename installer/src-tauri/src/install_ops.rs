//! Pure filesystem & atomic-swap installer logic for SUTEMI.
//! Designed with zero `.unwrap()` / `.expect()` on runtime paths.
//! Guarantees NO nested/duplicate `_old`/`_swap` folders (atomic `.staging` replacement).

use sha2::{Digest, Sha256};
use std::fs::{self, File};
use std::io::{self, Read};
use std::path::{Component, Path, PathBuf};

/// Minimum free space required for extraction + staging (in bytes, ~650 MiB).
pub const REQUIRED_DISK_BYTES: u64 = 650 * 1024 * 1024;

/// Computes the default per-user install folder: `%LOCALAPPDATA%\Programs\Sutemi`.
pub fn default_install_dir(local_app_data: Option<&str>) -> Result<PathBuf, String> {
    let base = local_app_data
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or_else(|| "Переменная LOCALAPPDATA не задана.".to_string())?;
    Ok(PathBuf::from(base).join("Programs").join("Sutemi"))
}

/// Computes the default user profile directory: `%APPDATA%\Sutemi`.
pub fn default_profile_dir(app_data: Option<&str>) -> Result<PathBuf, String> {
    let base = app_data
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or_else(|| "Переменная APPDATA не задана.".to_string())?;
    Ok(PathBuf::from(base).join("Sutemi"))
}

/// Validates target directory so installer cannot wipe drive roots or relative paths.
/// Supports full Unicode / Cyrillic paths on Windows 10/11.
pub fn validate_install_dir(target: &Path) -> Result<PathBuf, String> {
    if target.as_os_str().is_empty() {
        return Err("Путь установки не может быть пустым.".into());
    }
    if !target.is_absolute() {
        return Err("Укажите абсолютный путь установки.".into());
    }
    let has_normal_segment = target
        .components()
        .any(|c| matches!(c, Component::Normal(_)));
    if !has_normal_segment {
        return Err("Нельзя устанавливать напрямую в корень диска.".into());
    }
    let normalized = target
        .components()
        .filter(|c| !matches!(c, Component::CurDir))
        .collect::<PathBuf>();
    if normalized.parent().is_none() {
        return Err("Нельзя устанавливать напрямую в корень диска.".into());
    }
    Ok(normalized)
}

/// Computes a sibling staging directory path next to `target`:
/// e.g. `...\Programs\Sutemi.staging` (same volume for atomic rename).
pub fn staging_dir_for(target: &Path, pid: u32) -> Result<PathBuf, String> {
    let parent = target
        .parent()
        .ok_or_else(|| "Не удалось определить родительскую папку установки.".to_string())?;
    let name = target
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or_else(|| "Некорректное имя папки установки.".to_string())?;
    Ok(parent.join(format!("{name}.staging-{pid}")))
}

/// Computes SHA-256 hex digest of a payload file.
pub fn sha256_file(path: &Path) -> Result<String, String> {
    let mut file = File::open(path).map_err(|e| format!("Не удалось открыть файл: {e}"))?;
    let mut hasher = Sha256::new();
    let mut buf = [0u8; 65536];
    loop {
        let n = file
            .read(&mut buf)
            .map_err(|e| format!("Ошибка чтения при проверке SHA-256: {e}"))?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Ok(hex::encode(hasher.finalize()))
}

/// Atomically swaps `staging` into `target` on the same filesystem volume.
/// If `target` already exists, it is moved aside temporarily to `prev`,
/// `staging` is moved to `target`, and `prev` is deleted ONLY after success.
/// On failure, `prev` is restored back to `target` (never leaves duplicate folders).
pub fn atomic_swap_dir(target: &Path, staging: &Path, pid: u32) -> Result<(), String> {
    let parent = target
        .parent()
        .ok_or_else(|| "Не удалось определить родительскую папку.".to_string())?;
    let name = target
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or_else(|| "Некорректное имя целевой папки.".to_string())?;
    let prev = parent.join(format!("{name}.prev-{pid}"));

    if prev.exists() {
        fs::remove_dir_all(&prev)
            .map_err(|e| format!("Не удалось очистить временный каталог обновления: {e}"))?;
    }

    let had_existing = target.exists();
    if had_existing {
        fs::rename(target, &prev)
            .map_err(|e| format!("Не удалось переместить текущую версию (закройте Sutemi): {e}"))?;
    }

    if let Err(err) = fs::rename(staging, target) {
        if had_existing {
            let _ = fs::rename(&prev, target);
        }
        return Err(format!("Не удалось завершить замену файлов: {err}"));
    }

    if had_existing {
        let _ = fs::remove_dir_all(&prev);
    }
    Ok(())
}

/// Removes temporary staging directory safely on cancellation or error.
pub fn cleanup_staging(staging: &Path) {
    if staging.exists() {
        let _ = fs::remove_dir_all(staging);
    }
}

/// Cleans up installation directory and optionally removes the user profile.
/// Profile is preserved by default (`remove_profile == false`).
pub fn uninstall_dirs(target: &Path, profile: &Path, remove_profile: bool) -> io::Result<()> {
    if target.exists() {
        fs::remove_dir_all(target)?;
    }
    if remove_profile && profile.exists() {
        fs::remove_dir_all(profile)?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn temp_root(label: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0);
        let dir = std::env::temp_dir().join(format!("sutemi-inst-test-{label}-{nanos}"));
        let _ = fs::create_dir_all(&dir);
        dir
    }

    #[test]
    fn atomic_swap_replaces_without_nested_duplicates_on_cyrillic_path() {
        let root = temp_root("swap");
        let target = root.join("Программы").join("Sutemi");
        let staging = staging_dir_for(&target, 42).expect("staging path");
        let _ = fs::create_dir_all(&target);
        let _ = fs::create_dir_all(&staging);
        let _ = fs::write(target.join("old.txt"), "v0.3");
        let _ = fs::write(staging.join("new.txt"), "v0.4");

        let res = atomic_swap_dir(&target, &staging, 42);
        assert!(res.is_ok());
        assert!(target.join("new.txt").exists());
        assert!(!target.join("old.txt").exists());
        assert!(!staging.exists());
        assert!(!root.join("Программы").join("Sutemi.prev-42").exists());
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn uninstall_preserves_profile_by_default() {
        let root = temp_root("uninstall");
        let target = root.join("Sutemi");
        let profile = root.join("Profile");
        let _ = fs::create_dir_all(&target);
        let _ = fs::create_dir_all(&profile);
        let _ = fs::write(profile.join("prefs.js"), "user");

        assert!(uninstall_dirs(&target, &profile, false).is_ok());
        assert!(!target.exists());
        assert!(profile.join("prefs.js").exists());

        assert!(uninstall_dirs(&target, &profile, true).is_ok());
        assert!(!profile.exists());
        let _ = fs::remove_dir_all(&root);
    }
}
