#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod install_ops;

use install_ops::{
    atomic_swap_dir, cleanup_staging, default_install_dir, default_profile_dir, is_symlink_mode,
    sha256_and_rewind, staging_dir_for, uninstall_dirs, validate_install_dir,
    MAX_SINGLE_FILE_BYTES, MAX_TOTAL_EXTRACT_BYTES, REQUIRED_DISK_BYTES,
};
use serde::{Deserialize, Serialize};
use std::fs::{self, File};
use std::io::{self, Read};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tauri::{AppHandle, Emitter, Manager, State};
use zip::ZipArchive;

struct InstallerState {
    cancel_flag: Arc<AtomicBool>,
}

#[derive(Serialize)]
struct DefaultPathsDto {
    install_dir: String,
    profile_dir: String,
    required_bytes: u64,
    free_bytes: Option<u64>,
    uninstall_mode: bool,
}

#[derive(Deserialize)]
struct InstallOptionsDto {
    install_dir: String,
    create_desktop_shortcut: bool,
    create_start_menu_shortcut: bool,
    expected_sha256: Option<String>,
}

#[derive(Clone, Serialize)]
struct ProgressEvent {
    percent: u8,
    stage: String,
    done: bool,
    error: Option<String>,
    cancelled: bool,
}

fn emit_progress(app: &AppHandle, percent: u8, stage: &str, done: bool, error: Option<String>, cancelled: bool) {
    let _ = app.emit(
        "install-progress",
        ProgressEvent {
            percent,
            stage: stage.to_string(),
            done,
            error,
            cancelled,
        },
    );
}

#[cfg(windows)]
fn query_free_bytes(path: &Path) -> Option<u64> {
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;

    let mut candidate = path;
    while !candidate.exists() {
        candidate = candidate.parent()?;
    }
    let mut wide: Vec<u16> = candidate.as_os_str().encode_wide().collect();
    wide.push(0);
    let mut free_available: u64 = 0;
    let ok = unsafe {
        GetDiskFreeSpaceExW(
            wide.as_ptr(),
            &mut free_available,
            std::ptr::null_mut(),
            std::ptr::null_mut(),
        )
    };
    if ok != 0 {
        Some(free_available)
    } else {
        None
    }
}

#[cfg(not(windows))]
fn query_free_bytes(_path: &Path) -> Option<u64> {
    None
}

fn locate_payload_zip(app: &AppHandle) -> Result<PathBuf, String> {
    let mut candidates = Vec::new();
    if let Ok(res_dir) = app.path().resource_dir() {
        candidates.push(res_dir.join("payload").join("sutemi-win64-portable.zip"));
        candidates.push(res_dir.join("sutemi-win64-portable.zip"));
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            candidates.push(dir.join("sutemi-win64-portable.zip"));
        }
    }
    candidates
        .into_iter()
        .find(|p| p.exists())
        .ok_or_else(|| {
            "Не найден архив sutemi-win64-portable.zip рядом с установщиком. Скачайте релиз целиком с GitHub Releases."
                .to_string()
        })
}

#[cfg(windows)]
fn has_reparse_point_ancestor(path: &Path) -> bool {
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Storage::FileSystem::{
        GetFileAttributesW, FILE_ATTRIBUTE_REPARSE_POINT, INVALID_FILE_ATTRIBUTES,
    };
    let mut cur = Some(path);
    while let Some(candidate) = cur {
        if candidate.exists() {
            let mut wide: Vec<u16> = candidate.as_os_str().encode_wide().collect();
            wide.push(0);
            let attrs = unsafe { GetFileAttributesW(wide.as_ptr()) };
            if attrs != INVALID_FILE_ATTRIBUTES && (attrs & FILE_ATTRIBUTE_REPARSE_POINT) != 0 {
                return true;
            }
        }
        cur = candidate.parent();
    }
    false
}

#[cfg(not(windows))]
fn has_reparse_point_ancestor(_path: &Path) -> bool {
    false
}

fn extract_zip_safe(
    file: File,
    staging: &Path,
    cancel: &AtomicBool,
    app: &AppHandle,
) -> Result<(), String> {
    let mut archive =
        ZipArchive::new(file).map_err(|e| format!("Повреждённый ZIP-архив установки: {e}"))?;
    let total = archive.len().max(1);
    let mut total_extracted: u64 = 0;

    for i in 0..archive.len() {
        if cancel.load(Ordering::SeqCst) {
            return Err("__CANCELLED__".into());
        }
        let entry = archive
            .by_index(i)
            .map_err(|e| format!("Ошибка чтения элемента архива: {e}"))?;
        if is_symlink_mode(entry.unix_mode()) {
            return Err("Архив содержит символическую ссылку — распаковка остановлена.".into());
        }
        let Some(rel_path) = entry.enclosed_name().map(|p| p.to_path_buf()) else {
            return Err("Обнаружен небезопасный путь внутри архива (zip-slip).".into());
        };
        let out_path = staging.join(rel_path);
        if entry.is_dir() {
            fs::create_dir_all(&out_path)
                .map_err(|e| format!("Не удалось создать папку: {e}"))?;
        } else {
            if let Some(parent) = out_path.parent() {
                fs::create_dir_all(parent)
                    .map_err(|e| format!("Не удалось создать родительскую папку: {e}"))?;
            }
            let mut out_file = File::create(&out_path)
                .map_err(|e| format!("Не удалось записать файл: {e}"))?;
            // Anti-Zip-Bomb: NEVER trust entry.size() header; bound actual decompressed bytes.
            let mut limited = entry.take(MAX_SINGLE_FILE_BYTES + 1);
            let written = io::copy(&mut limited, &mut out_file)
                .map_err(|e| format!("Ошибка распаковки файла: {e}"))?;
            if written > MAX_SINGLE_FILE_BYTES {
                return Err("Превышен безопасный лимит размера одного файла (защита от zip-bomb).".into());
            }
            total_extracted = total_extracted.saturating_add(written);
            if total_extracted > MAX_TOTAL_EXTRACT_BYTES {
                return Err("Превышен безопасный лимит суммарного объёма архива (защита от zip-bomb).".into());
            }
        }

        if i % 8 == 0 || i + 1 == total {
            let pct = 15 + (((i + 1) as f64 / total as f64) * 65.0) as u8;
            emit_progress(app, pct, "Распаковка файлов SUTEMI…", false, None, false);
        }
    }
    Ok(())
}

#[cfg(windows)]
fn register_uninstall_entry(target: &Path, installer_copy: &Path) -> Result<(), String> {
    use winreg::enums::HKEY_CURRENT_USER;
    use winreg::RegKey;

    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let (key, _) = hkcu
        .create_subkey(r"Software\Microsoft\Windows\CurrentVersion\Uninstall\Sutemi")
        .map_err(|e| format!("Не удалось создать запись удаления в HKCU: {e}"))?;

    let exe_path = target.join("sutemi.exe");
    let uninstall_cmd = format!("\"{}\" --uninstall", installer_copy.display());

    key.set_value("DisplayName", &"SUTEMI Browser")
        .map_err(|e| e.to_string())?;
    key.set_value("DisplayVersion", &"0.4.0")
        .map_err(|e| e.to_string())?;
    key.set_value("Publisher", &"SUTEMI Project")
        .map_err(|e| e.to_string())?;
    key.set_value("InstallLocation", &target.display().to_string())
        .map_err(|e| e.to_string())?;
    key.set_value("DisplayIcon", &exe_path.display().to_string())
        .map_err(|e| e.to_string())?;
    key.set_value("UninstallString", &uninstall_cmd)
        .map_err(|e| e.to_string())?;
    key.set_value("NoModify", &1u32).map_err(|e| e.to_string())?;
    key.set_value("NoRepair", &1u32).map_err(|e| e.to_string())?;
    Ok(())
}

#[cfg(windows)]
fn remove_uninstall_entry() {
    use winreg::enums::HKEY_CURRENT_USER;
    use winreg::RegKey;
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let _ = hkcu.delete_subkey_all(r"Software\Microsoft\Windows\CurrentVersion\Uninstall\Sutemi");
}

#[cfg(windows)]
fn create_shortcut(lnk_path: &Path, target_exe: &Path, work_dir: &Path) -> Result<(), String> {
    // Use PowerShell WScript.Shell with single-quoted escaped paths (supports Cyrillic/spaces safely)
    let esc = |p: &Path| p.display().to_string().replace('\'', "''");
    let script = format!(
        "$s=(New-Object -ComObject WScript.Shell).CreateShortcut('{}');$s.TargetPath='{}';$s.WorkingDirectory='{}';$s.Description='SUTEMI Browser';$s.Save()",
        esc(lnk_path),
        esc(target_exe),
        esc(work_dir)
    );
    let status = Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", &script])
        .status()
        .map_err(|e| format!("Не удалось создать ярлык: {e}"))?;
    if !status.success() {
        return Err("PowerShell вернул ошибку при создании ярлыка.".into());
    }
    Ok(())
}

#[tauri::command]
fn get_default_paths() -> Result<DefaultPathsDto, String> {
    let install_dir = default_install_dir(std::env::var("LOCALAPPDATA").ok().as_deref())?;
    let profile_dir = default_profile_dir(std::env::var("APPDATA").ok().as_deref())?;
    let free_bytes = query_free_bytes(&install_dir);
    let uninstall_mode = std::env::args().any(|a| a == "--uninstall");
    Ok(DefaultPathsDto {
        install_dir: install_dir.display().to_string(),
        profile_dir: profile_dir.display().to_string(),
        required_bytes: REQUIRED_DISK_BYTES,
        free_bytes,
        uninstall_mode,
    })
}

#[tauri::command]
fn check_disk_space(path: String) -> Result<Option<u64>, String> {
    let valid = validate_install_dir(Path::new(&path))?;
    Ok(query_free_bytes(&valid))
}

#[tauri::command]
fn cancel_install(state: State<'_, InstallerState>) {
    state.cancel_flag.store(true, Ordering::SeqCst);
}

#[tauri::command]
fn start_install(
    app: AppHandle,
    state: State<'_, InstallerState>,
    options: InstallOptionsDto,
) -> Result<(), String> {
    let cancel = Arc::clone(&state.cancel_flag);
    cancel.store(false, Ordering::SeqCst);

    std::thread::spawn(move || {
        emit_progress(&app, 4, "Проверка пути и свободного места…", false, None, false);
        let target = match validate_install_dir(Path::new(&options.install_dir)) {
            Ok(p) => p,
            Err(e) => return emit_progress(&app, 0, "Ошибка", false, Some(e), false),
        };

        if let Some(free) = query_free_bytes(&target) {
            if free < REQUIRED_DISK_BYTES {
                return emit_progress(
                    &app,
                    0,
                    "Недостаточно места",
                    false,
                    Some("На выбранном диске недостаточно свободного места (нужно минимум 650 МБ).".into()),
                    false,
                );
            }
        }

        if has_reparse_point_ancestor(&target) {
            return emit_progress(
                &app,
                0,
                "Небезопасный путь",
                false,
                Some("Целевая папка содержит символическую ссылку или junction (reparse point).".into()),
                false,
            );
        }

        let payload = match locate_payload_zip(&app) {
            Ok(p) => p,
            Err(e) => return emit_progress(&app, 0, "Пакет не найден", false, Some(e), false),
        };

        // Open archive ONCE to eliminate TOCTOU race between SHA-256 verification and extraction.
        let mut payload_file = match File::open(&payload) {
            Ok(f) => f,
            Err(e) => return emit_progress(&app, 0, "Ошибка открытия", false, Some(format!("Не удалось открыть пакет: {e}")), false),
        };

        if let Some(expected) = options.expected_sha256.as_deref().filter(|s| !s.trim().is_empty()) {
            emit_progress(&app, 10, "Проверка контрольной суммы SHA-256…", false, None, false);
            match sha256_and_rewind(&mut payload_file) {
                Ok(actual) if actual.eq_ignore_ascii_case(expected.trim()) => {}
                Ok(actual) => {
                    return emit_progress(
                        &app,
                        0,
                        "Ошибка целостности",
                        false,
                        Some(format!("Несовпадение SHA-256 (получено {}).", &actual[..12.min(actual.len())])),
                        false,
                    );
                }
                Err(e) => return emit_progress(&app, 0, "Ошибка SHA-256", false, Some(e), false),
            }
        }

        let pid = std::process::id();
        let staging = match staging_dir_for(&target, pid) {
            Ok(p) => p,
            Err(e) => return emit_progress(&app, 0, "Ошибка", false, Some(e), false),
        };
        cleanup_staging(&staging);
        if let Err(e) = fs::create_dir_all(&staging) {
            return emit_progress(&app, 0, "Ошибка", false, Some(format!("Нет доступа к папке: {e}")), false);
        }

        if let Err(e) = extract_zip_safe(payload_file, &staging, &cancel, &app) {
            cleanup_staging(&staging);
            if e == "__CANCELLED__" {
                return emit_progress(&app, 0, "Установка отменена", false, None, true);
            }
            return emit_progress(&app, 0, "Ошибка распаковки", false, Some(e), false);
        }

        emit_progress(&app, 86, "Атомарное обновление папки установки…", false, None, false);
        if let Err(e) = atomic_swap_dir(&target, &staging, pid) {
            cleanup_staging(&staging);
            return emit_progress(&app, 0, "Ошибка замены файлов", false, Some(e), false);
        }

        emit_progress(&app, 94, "Создание ярлыков и записи удаления…", false, None, false);
        #[cfg(windows)]
        {
            if let Ok(current_exe) = std::env::current_exe() {
                let uninstaller_dest = target.join("sutemi-setup.exe");
                let _ = fs::copy(&current_exe, &uninstaller_dest);
                let _ = register_uninstall_entry(&target, &uninstaller_dest);
            }
            let exe = target.join("sutemi.exe");
            if options.create_desktop_shortcut {
                if let Ok(profile) = std::env::var("USERPROFILE") {
                    let _ = create_shortcut(&PathBuf::from(profile).join("Desktop").join("SUTEMI.lnk"), &exe, &target);
                }
            }
            if options.create_start_menu_shortcut {
                if let Ok(appdata) = std::env::var("APPDATA") {
                    let dir = PathBuf::from(appdata).join("Microsoft").join("Windows").join("Start Menu").join("Programs");
                    let _ = fs::create_dir_all(&dir);
                    let _ = create_shortcut(&dir.join("SUTEMI.lnk"), &exe, &target);
                }
            }
        }
        let _ = (&options.create_desktop_shortcut, &options.create_start_menu_shortcut);

        emit_progress(&app, 100, "SUTEMI успешно установлен", true, None, false);
    });

    Ok(())
}

#[tauri::command]
fn launch_sutemi(install_dir: String) -> Result<(), String> {
    let target = validate_install_dir(Path::new(&install_dir))?;
    let exe = target.join("sutemi.exe");
    if !exe.exists() {
        return Err("Файл sutemi.exe не найден в папке установки.".into());
    }
    Command::new(&exe)
        .current_dir(&target)
        .spawn()
        .map_err(|e| format!("Не удалось запустить Sutemi: {e}"))?;
    Ok(())
}

#[tauri::command]
fn uninstall_sutemi(install_dir: String, remove_profile: bool) -> Result<(), String> {
    let target = validate_install_dir(Path::new(&install_dir))?;
    let profile = default_profile_dir(std::env::var("APPDATA").ok().as_deref())?;
    uninstall_dirs(&target, &profile, remove_profile)
        .map_err(|e| format!("Не удалось удалить файлы (закройте Sutemi): {e}"))?;
    #[cfg(windows)]
    {
        remove_uninstall_entry();
        if let Ok(user_profile) = std::env::var("USERPROFILE") {
            let _ = fs::remove_file(PathBuf::from(user_profile).join("Desktop").join("SUTEMI.lnk"));
        }
        if let Ok(appdata) = std::env::var("APPDATA") {
            let _ = fs::remove_file(
                PathBuf::from(appdata)
                    .join("Microsoft")
                    .join("Windows")
                    .join("Start Menu")
                    .join("Programs")
                    .join("SUTEMI.lnk"),
            );
        }
    }
    Ok(())
}

fn main() {
    #[cfg(windows)]
    {
        // Mitigate DLL hijacking from current working directory / Downloads folder.
        // Note: verify WebView2Loader compatibility on Windows 10/11 CI run.
        use windows_sys::Win32::System::LibraryLoader::{
            SetDefaultDllDirectories, LOAD_LIBRARY_SEARCH_SYSTEM32,
        };
        unsafe {
            let _ = SetDefaultDllDirectories(LOAD_LIBRARY_SEARCH_SYSTEM32);
        }
    }
    let state = InstallerState {
        cancel_flag: Arc::new(AtomicBool::new(false)),
    };
    let builder = tauri::Builder::default()
        .manage(state)
        .invoke_handler(tauri::generate_handler![
            get_default_paths,
            check_disk_space,
            start_install,
            cancel_install,
            launch_sutemi,
            uninstall_sutemi
        ]);

    if let Err(err) = builder.run(tauri::generate_context!()) {
        eprintln!("Failed to start SUTEMI installer (check WebView2 runtime): {err}");
    }
}
