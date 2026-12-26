use std::{
    fs,
    io::Write,
    os::windows::fs::MetadataExt,
    path::{Path, PathBuf},
};
use tauri::{AppHandle, Manager};
use winreg::{enums::*, RegKey};
type Result<T> = std::result::Result<T, String>;
pub fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}

pub fn save(path: &Path, bytes: &[u8]) -> Result<()> {
    let tmp = path.with_extension(format!("{}.tmp", std::process::id()));
    let mut f = fs::OpenOptions::new()
        .create_new(true)
        .write(true)
        .open(&tmp)
        .map_err(err)?;
    let result = f.write_all(bytes).and_then(|_| f.sync_all());
    drop(f);
    result.and_then(|_| fs::rename(&tmp, path)).map_err(|e| {
        let _ = fs::remove_file(tmp);
        err(e)
    })
}

pub fn notes_dir(app: &AppHandle) -> Result<PathBuf> {
    let path = app.path().document_dir().map_err(err)?.join("VITRA");
    fs::create_dir_all(&path).map_err(err)?;
    Ok(path)
}
fn valid(name: &str) -> bool {
    name.ends_with(".md")
        && name.len() > 3
        && !name.starts_with('.')
        && !name.contains(['\\', '/', ':', '*', '?', '"', '<', '>', '|'])
        && !name.chars().any(char::is_control)
        && !matches!(
            name.split('.')
                .next()
                .unwrap()
                .trim()
                .to_uppercase()
                .as_str(),
            "NUL"
                | "CON"
                | "PRN"
                | "AUX"
                | "COM1"
                | "COM2"
                | "COM3"
                | "COM4"
                | "COM5"
                | "COM6"
                | "COM7"
                | "COM8"
                | "COM9"
                | "LPT1"
                | "LPT2"
                | "LPT3"
                | "LPT4"
                | "LPT5"
                | "LPT6"
                | "LPT7"
                | "LPT8"
                | "LPT9"
        )
}
fn note(app: &AppHandle, file: &str) -> Result<PathBuf> {
    if !valid(file) {
        return Err("Укажите имя Markdown-файла без пути".into());
    }
    let path = notes_dir(app)?.join(file);
    if let Ok(meta) = path.symlink_metadata() {
        if !meta.is_file() || meta.file_attributes() & 0x400 != 0 || meta.len() > 1_048_576 {
            return Err("Нужен обычный файл до 1 МБ".into());
        }
    }
    Ok(path)
}
#[tauri::command]
pub fn list_notes(app: AppHandle) -> Result<serde_json::Value> {
    let dir = notes_dir(&app)?;
    let mut files: Vec<_> = fs::read_dir(&dir)
        .map_err(err)?
        .flatten()
        .filter_map(|e| e.file_name().into_string().ok())
        .filter(|s| note(&app, s).is_ok())
        .collect();
    if files.is_empty() {
        let path = note(&app, "Заметки.md")?;
        fs::OpenOptions::new()
            .create_new(true)
            .write(true)
            .open(path)
            .map_err(err)?;
        files.push("Заметки.md".into())
    }
    files.sort();
    Ok(serde_json::json!({"dir":dir,"files":files}))
}
#[tauri::command]
pub fn open_folder(app: AppHandle) -> Result<()> {
    std::process::Command::new("explorer.exe")
        .arg(notes_dir(&app)?)
        .spawn()
        .map_err(err)?;
    Ok(())
}
#[tauri::command]
pub fn read_note(app: AppHandle, file: String) -> Result<String> {
    let path = note(&app, &file)?;
    if file == "Заметки.md" && !path.exists() {
        // The widget can be enabled before the desktop client has listed any files.
        fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&path)
            .or_else(|e| {
                if e.kind() == std::io::ErrorKind::AlreadyExists {
                    fs::File::open(&path)
                } else {
                    Err(e)
                }
            })
            .map_err(err)?;
    }
    fs::read_to_string(path).map_err(err)
}
#[tauri::command]
pub fn write_note(
    app: AppHandle,
    file: String,
    content: String,
    base: Option<String>,
) -> Result<()> {
    static WRITES: std::sync::Mutex<()> = std::sync::Mutex::new(());
    let _guard = WRITES.lock().map_err(err)?;
    let path = note(&app, &file)?;
    if content.len() > 1_048_576 {
        return Err("Заметка больше 1 МБ".into());
    }
    if let Some(base) = base {
        if fs::read_to_string(&path).map_err(err)? != base {
            return Err(
                "Файл изменён извне. Сохраните черновик под другим именем или перечитайте файл."
                    .into(),
            );
        }
        save(&path, content.as_bytes())
    } else {
        fs::OpenOptions::new()
            .create_new(true)
            .write(true)
            .open(path)
            .map_err(err)?
            .write_all(content.as_bytes())
            .map_err(err)
    }
}

#[tauri::command]
pub fn startup(enabled: Option<bool>) -> Result<bool> {
    let hk = RegKey::predef(HKEY_CURRENT_USER);
    let path = r"Software\Microsoft\Windows\CurrentVersion\Run";
    let cmd = format!(
        "\"{}\" --tray",
        std::env::current_exe().map_err(err)?.display()
    );
    if let Some(on) = enabled {
        let (key, _) = hk.create_subkey(path).map_err(err)?;
        if on {
            key.set_value("VITRA", &cmd).map_err(err)?
        } else if key.get_value::<String, _>("VITRA").is_ok() {
            key.delete_value("VITRA").map_err(err)?
        }
    }
    Ok(hk
        .open_subkey(path)
        .and_then(|key| key.get_value::<String, _>("VITRA"))
        .is_ok_and(|v| v == cmd))
}

#[cfg(test)]
mod tests {
    #[test]
    fn note_names() {
        assert!(super::valid("Планы на день.md"));
        for s in [
            "../secret.md",
            r"C:\a.md",
            "CON.md",
            "test:stream.md",
            ".md",
            "test.txt",
        ] {
            assert!(!super::valid(s))
        }
    }
}
