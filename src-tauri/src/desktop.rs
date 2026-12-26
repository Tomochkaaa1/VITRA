use serde_json::{json, Value};
use std::{collections::HashMap, mem::size_of, ptr::null_mut, sync::Mutex, time::Instant};
use tauri::{ipc::Response, Manager, WebviewWindow};
use windows_sys::{
    w,
    Win32::{
        Foundation::*, Graphics::Gdi::ScreenToClient, NetworkManagement::IpHelper::*,
        System::SystemInformation::*, UI::WindowsAndMessaging::*,
    },
};
type Result<T> = std::result::Result<T, String>;

// On the raised desktop the layered icon view also composites the wallpaper.
// A sibling can punch a rectangular hole through that layer. Host the webview
// inside it instead. Keep the traditional host for a non-layered icon view.
unsafe fn widget_host(shell: HWND) -> HWND {
    if shell.is_null() {
        return null_mut();
    }
    let view = FindWindowExW(shell, null_mut(), w!("SHELLDLL_DefView"), null_mut());
    if view.is_null() {
        return null_mut();
    }
    if GetWindowLongW(view, GWL_EXSTYLE) as u32 & WS_EX_LAYERED != 0 {
        view
    } else {
        shell
    }
}

unsafe fn host() -> HWND {
    let parent = widget_host(FindWindowW(w!("Progman"), null_mut()));
    if !parent.is_null() {
        return parent;
    }
    let mut worker = null_mut();
    loop {
        worker = FindWindowExW(null_mut(), worker, w!("WorkerW"), null_mut());
        let parent = widget_host(worker);
        if worker.is_null() || !parent.is_null() {
            return parent;
        }
    }
}
pub fn parent() -> Result<windows::Win32::Foundation::HWND> {
    let hwnd = unsafe { host() };
    if hwnd.is_null() {
        return Err("Проводник Windows не предоставил рабочий стол. Перезапустите VITRA.".into());
    }
    Ok(windows::Win32::Foundation::HWND(hwnd))
}

// The widget is a child of Explorer. Stop mouse-down notifications at this
// boundary, including clicks from the nested WebView2 windows. Tao rewrites
// extended styles on show, so apply this after showing the widget.
pub fn isolate_player(window: &WebviewWindow) -> Result<()> {
    let player = window.clone();
    window
        .run_on_main_thread(move || unsafe {
            if let Ok(handle) = player.hwnd() {
                let hwnd = handle.0 as HWND;
                let style = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
                SetWindowLongW(
                    hwnd,
                    GWL_EXSTYLE,
                    ((style | WS_EX_NOPARENTNOTIFY) & !WS_EX_ACCEPTFILES) as i32,
                );
            }
        })
        .map_err(|e| e.to_string())
}

pub fn place(window: &WebviewWindow, config: &Value) -> Result<()> {
    let hwnd = window.hwnd().map_err(|e| e.to_string())?.0 as HWND;
    let (x, y, width, height) = {
        let state = window.state::<crate::State>();
        let screens = state.displays.lock().unwrap();
        crate::displays::selected(&screens, config).placement(config)
    };
    unsafe {
        let parent = GetParent(hwnd);
        if parent.is_null() {
            return Err(
                "Проводник Windows не предоставил рабочий стол. Перезапустите VITRA.".into(),
            );
        }
        let mut pt = POINT { x, y };
        if ScreenToClient(parent, &mut pt) == 0 {
            return Err(std::io::Error::last_os_error().to_string());
        }
        // Copying the old client pixels of a transparent desktop child can
        // carry the composited icons along with the player on older desktops.
        let mut flags = SWP_NOACTIVATE;
        if window.label() == "widget-music" {
            flags |= SWP_NOCOPYBITS;
        }
        if SetWindowPos(hwnd, HWND_TOP, pt.x, pt.y, width, height, flags) == 0 {
            return Err(std::io::Error::last_os_error().to_string());
        }
    }
    Ok(())
}

#[tauri::command]
pub fn wallpaper() -> Result<Response> {
    let mut buf = [0u16; 32768];
    unsafe {
        SystemParametersInfoW(
            SPI_GETDESKWALLPAPER,
            buf.len() as u32,
            buf.as_mut_ptr().cast(),
            0,
        );
    }
    let path =
        String::from_utf16_lossy(&buf[..buf.iter().position(|v| *v == 0).unwrap_or_default()]);
    if path.is_empty() || path.starts_with(r"\\") {
        return Err("Нет локальных обоев".into());
    }
    let file = std::fs::File::open(path).map_err(|e| e.to_string())?;
    if file.metadata().map_err(|e| e.to_string())?.len() > 40_000_000 {
        return Err("Слишком большой файл обоев".into());
    }
    let mut bytes = Vec::new();
    use std::io::Read;
    file.take(40_000_000)
        .read_to_end(&mut bytes)
        .map_err(|e| e.to_string())?;
    if !(bytes.starts_with(&[255, 216, 255])
        || bytes.starts_with(b"\x89PNG")
        || bytes.starts_with(b"BM")
        || bytes.starts_with(b"RIFF"))
    {
        return Err("Формат обоев не поддерживается".into());
    }
    Ok(Response::new(bytes))
}

#[tauri::command]
pub fn memory() -> Result<Value> {
    let mut m = MEMORYSTATUSEX::default();
    m.dwLength = size_of::<MEMORYSTATUSEX>() as u32;
    if unsafe { GlobalMemoryStatusEx(&mut m) } == 0 {
        return Err(std::io::Error::last_os_error().to_string());
    }
    Ok(
        json!({"used":(m.ullTotalPhys-m.ullAvailPhys) as f64/1073741824.0,"total":m.ullTotalPhys as f64/1073741824.0}),
    )
}

type Counters = HashMap<u64, (u64, u64)>;
#[derive(Default)]
pub struct Network(Mutex<Option<(Instant, Counters, Value)>>);
#[tauri::command]
pub fn network(state: tauri::State<Network>) -> Result<Value> {
    let mut cache = state.0.lock().unwrap();
    let now = Instant::now();
    if let Some((t, _, last)) = &*cache {
        if t.elapsed().as_millis() < 700 {
            return Ok(last.clone());
        }
    }
    let mut counters = Counters::new();
    unsafe {
        let mut table = null_mut();
        let err = GetIfTable2(&mut table);
        if err != 0 {
            return Err(format!("Ошибка сети {err}"));
        }
        for row in std::slice::from_raw_parts((*table).Table.as_ptr(), (*table).NumEntries as usize)
        {
            if row.OperStatus == 1 && row.InterfaceAndOperStatusFlags._bitfield & 1 != 0 {
                counters.insert(row.InterfaceLuid.Value, (row.InOctets, row.OutOctets));
            }
        }
        FreeMibTable(table.cast());
    }
    let (mut down, mut up) = (0.0, 0.0);
    if let Some((t, old, _)) = &*cache {
        let secs = now.duration_since(*t).as_secs_f64();
        for (k, (rx, tx)) in &counters {
            if let Some((a, b)) = old.get(k) {
                down += rx.saturating_sub(*a) as f64 * 8e-6 / secs;
                up += tx.saturating_sub(*b) as f64 * 8e-6 / secs;
            }
        }
    }
    let value = json!({"down":down,"up":up});
    *cache = Some((now, counters, value.clone()));
    Ok(value)
}
