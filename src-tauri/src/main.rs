#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod desktop;
mod displays;
mod files;
mod music;
mod musicbrainz;
mod note_editor;
mod playlist;
mod volume;
use desktop::{memory, network, wallpaper};
use files::{err, list_notes, open_folder, read_note, startup, write_note};
use note_editor::{close_note_editor, note_editor_ready, open_note_editor};
use serde_json::{json, Value};
use std::sync::Mutex;
use tauri::{
    menu::MenuBuilder,
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, RunEvent, WebviewUrl, WebviewWindow, WebviewWindowBuilder,
};

type Result<T> = std::result::Result<T, String>;
const IDS: [&str; 5] = ["clock", "memory", "network", "notes", "music"];
#[derive(Default)]
struct State {
    config: Mutex<Value>,
    displays: Mutex<Vec<displays::Display>>,
    actions: Mutex<()>,
    errors: Mutex<Vec<String>>,
}
fn gallery(app: &AppHandle) -> Result<()> {
    if let Some(w) = app.get_webview_window("main") {
        w.show().map_err(err)?;
        w.unminimize().map_err(err)?;
        return w.set_focus().map_err(err);
    }
    let scale = app
        .primary_monitor()
        .map_err(err)?
        .map(|m| m.size().to_logical::<f64>(m.scale_factor()));
    let (w, h) = scale.map_or((1280., 820.), |s| {
        ((s.width - 48.).min(1320.), (s.height - 84.).min(860.))
    });
    WebviewWindowBuilder::new(app, "main", WebviewUrl::default())
        .title("VITRA")
        .inner_size(w, h)
        .min_inner_size(720., 520.)
        .center()
        .decorations(false)
        .background_color(tauri::window::Color(17, 17, 23, 255))
        .build()
        .map_err(err)?;
    Ok(())
}
fn sync(app: &AppHandle, id: &str, cfg: &Value, move_window: bool) -> Result<()> {
    let label = format!("widget-{id}");
    let prefs = &cfg[id];
    let active = prefs["enabled"] == true;
    if id == "notes" && !active {
        if let Some(editor) = app.get_webview_window(note_editor::EDITOR) {
            editor.destroy().map_err(err)?;
        }
    }
    if let Some(w) = app.get_webview_window(&label) {
        if !active {
            w.destroy().map_err(err)?
        } else if move_window {
            desktop::place(&w, prefs)?;
            if id == "notes" {
                if let Some(editor) = app.get_webview_window(note_editor::EDITOR) {
                    editor
                        .set_position(w.outer_position().map_err(err)?)
                        .map_err(err)?;
                    editor.set_size(w.inner_size().map_err(err)?).map_err(err)?;
                }
            }
        }
    } else if active {
        let builder = WebviewWindowBuilder::new(app, &label, WebviewUrl::default());
        let builder = if id == "music" {
            // A separate DWM surface keeps the icon list out of the webview's
            // paint and input hierarchy, including at 100% panel transparency.
            builder
                .focusable(false)
                .minimizable(false)
                .maximizable(false)
                .drag_and_drop(false)
                .disable_drag_drop_handler()
                .background_color(tauri::window::Color(0, 0, 0, 0))
        } else {
            builder.parent_raw(desktop::parent()?)
        };
        let w = builder
            .initialization_script(format!("location.hash='{id}'"))
            .title(format!("VITRA {id}"))
            .visible(false)
            .focused(false)
            .skip_taskbar(true)
            .decorations(false)
            .resizable(false)
            .shadow(false)
            .transparent(true)
            .inner_size(
                prefs["w"].as_f64().unwrap_or(320.),
                prefs["h"].as_f64().unwrap_or(160.),
            )
            .build()
            .map_err(err)?;
        if let Err(e) = desktop::place(&w, prefs) {
            let _ = w.destroy();
            return Err(e);
        }
        w.show().map_err(err)?;
        if id == "music" {
            desktop::pin_player(&w)?;
        }
    }
    Ok(())
}
fn store(app: &AppHandle, config: &Value) -> Result<()> {
    let path = app.path().app_config_dir().map_err(err)?;
    std::fs::create_dir_all(&path).map_err(err)?;
    files::save(
        &path.join("settings.json"),
        &serde_json::to_vec_pretty(config).map_err(err)?,
    )
}
fn launch(app: &AppHandle, config: &Value) {
    for id in IDS {
        if let Err(e) = sync(app, id, config, true) {
            app.state::<State>().errors.lock().unwrap().push(e)
        }
    }
}
#[tauri::command]
async fn load(app: AppHandle, window: WebviewWindow, defaults: Value) -> Result<Value> {
    let state = app.state::<State>();
    let (config, first) = {
        let mut cfg = state.config.lock().unwrap();
        let first = cfg.is_null();
        if first {
            store(&app, &defaults)?;
            *cfg = defaults
        }
        (cfg.clone(), first)
    };
    if first {
        launch(&app, &config)
    }
    if window.label() == "main" {
        for message in state.errors.lock().unwrap().drain(..) {
            let _ = window.emit("failure", message);
        }
    }
    let mut response = config;
    response["displays"] = json!(*state.displays.lock().unwrap());
    Ok(response)
}
#[tauri::command]
async fn change(app: AppHandle, window: WebviewWindow, id: String, changes: Value) -> Result<()> {
    let state = app.state::<State>();
    let _guard = state.actions.lock().unwrap();
    let mut next = state.config.lock().unwrap().clone();
    if id != "general" && !IDS.contains(&id.as_str()) {
        return Err("Нет такого виджета".into());
    }
    let fields = changes.as_object().ok_or("Неверные настройки")?;
    let geometry = fields
        .keys()
        .any(|k| matches!(k.as_str(), "x" | "y" | "w" | "h" | "centerX" | "monitor"));
    if geometry && next["locked"] == true {
        return Err("Расположение заблокировано".into());
    }
    let target = if id == "general" {
        &mut next
    } else {
        &mut next[&id]
    };
    for (key, value) in fields {
        if id == "general" && !matches!(key.as_str(), "locked" | "wall") {
            return Err("Неверная настройка".into());
        }
        if target.get(key).is_none() {
            return Err("Неизвестный параметр".into());
        }
        target[key] = value.clone()
    }
    let old = state.config.lock().unwrap().clone();
    store(&app, &next)?;
    *state.config.lock().unwrap() = next.clone();
    if id != "general" {
        if let Err(e) = sync(&app, &id, &next, geometry) {
            *state.config.lock().unwrap() = old.clone();
            store(&app, &old)?;
            return Err(e);
        }
    }
    let patch = json!({"id":id,"changes":changes});
    for (key, w) in app.webview_windows() {
        if key != window.label()
            && (key == "main"
                || (key == "player" && id == "music")
                || id == "general"
                || key == format!("widget-{id}"))
        {
            let _ = w.emit_to(key.as_str(), "patch", &patch);
        }
    }
    Ok(())
}
#[tauri::command]
async fn drag(
    window: WebviewWindow,
    app: AppHandle,
    grab: [f64; 2],
    resize: bool,
) -> Result<Value> {
    let Some(id) = window
        .label()
        .strip_prefix("widget-")
        .filter(|id| IDS.contains(id))
    else {
        return Err("Нет такого виджета".into());
    };
    let state = app.state::<State>();
    let _guard = state.actions.lock().unwrap();
    let rect = {
        let cfg = state.config.lock().unwrap();
        if cfg["locked"] == true {
            return Ok(Value::Null);
        }
        let screens = state.displays.lock().unwrap();
        displays::dragged(&screens, &cfg[id], displays::cursor()?, grab, resize)
    };
    desktop::place(&window, &rect)?;
    Ok(rect)
}

// The gallery can be closed while the desktop is active. Keep display changes
// independent of its lifetime and never overwrite a disconnected screen's layout.
fn watch_displays(app: AppHandle) {
    let mut wallpaper = desktop::wallpaper_stamp();
    std::thread::spawn(move || loop {
        std::thread::sleep(std::time::Duration::from_secs(2));
        let current = desktop::wallpaper_stamp();
        if current != wallpaper {
            wallpaper = current;
            let _ = app.emit("wallpaper-changed", ());
        }
        // Explorer can reorder the desktop when Win+D is used or it restarts.
        if let Some(player) = app.get_webview_window("widget-music") {
            let _ = desktop::pin_player(&player);
        }
        let Ok(next) = displays::detect(&app) else {
            continue;
        };
        let state = app.state::<State>();
        if *state.displays.lock().unwrap() == next {
            continue;
        }
        let _guard = state.actions.lock().unwrap();
        *state.displays.lock().unwrap() = next.clone();
        let cfg = state.config.lock().unwrap().clone();
        for id in IDS {
            if cfg[id]["enabled"] == true {
                if let Err(message) = sync(&app, id, &cfg, true) {
                    let _ = app.emit("failure", message);
                }
            }
        }
        let _ = app.emit("displays-changed", next);
    });
}
#[tauri::command]
fn quit(app: AppHandle) {
    app.exit(0)
}

fn show_player(app: &AppHandle) {
    let handle = app.clone();
    tauri::async_runtime::spawn(async move {
        if let Err(message) = music::open_player(handle.clone()).await {
            let _ = handle.emit("failure", message);
        }
    });
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, args, _| {
            if args.iter().any(|arg| arg == "--player") {
                show_player(app);
            } else {
                let _ = gallery(app);
            }
        }))
        .manage(State::default())
        .manage(desktop::Network::default())
        .manage(music::Sessions::default())
        .manage(Mutex::new(playlist::History::default()))
        .manage(playlist::Spotify::default())
        .manage(volume::Mixer::default())
        .invoke_handler(tauri::generate_handler![
            load,
            change,
            drag,
            music::open_player,
            music::open_streaming_service,
            music::media_state,
            music::media_art,
            music::deezer_covers,
            musicbrainz::musicbrainz_recordings,
            musicbrainz::musicbrainz_recording,
            music::media_action,
            music::media_volume,
            open_note_editor,
            note_editor_ready,
            close_note_editor,
            quit,
            memory,
            network,
            wallpaper,
            list_notes,
            read_note,
            write_note,
            open_folder,
            startup
        ])
        .setup(|app| {
            let menu = MenuBuilder::new(app)
                .text("open", "Открыть VITRA")
                .text("music", "Открыть плеер")
                .text("note", "Написать заметку")
                .separator()
                .text("quit", "Выйти")
                .build()?;
            TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .tooltip("VITRA")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "open" => {
                        let _ = gallery(app);
                    }
                    "music" => show_player(app),
                    "note" => {
                        let handle = app.clone();
                        tauri::async_runtime::spawn(async move {
                            if open_note_editor(handle.clone()).await.is_err() {
                                let _ = gallery(&handle);
                            }
                        });
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|icon, event| {
                    if matches!(
                        event,
                        TrayIconEvent::Click {
                            button: MouseButton::Left,
                            button_state: MouseButtonState::Up,
                            ..
                        }
                    ) {
                        let _ = gallery(icon.app_handle());
                    }
                })
                .build(app)?;
            let handle = app.handle();
            *handle.state::<State>().displays.lock().unwrap() =
                displays::detect(handle).map_err(std::io::Error::other)?;
            let config = handle.path().app_config_dir()?;
            handle.state::<playlist::Spotify>().start(&config.join("spotify-queue.key"));
            let path = config.join("settings.json");
            if path.exists() {
                let raw = std::fs::read(&path)?;
                match serde_json::from_slice::<Value>(&raw) {
                    Ok(mut c)
                        if IDS
                            .iter()
                            .filter(|id| **id != "music")
                            .all(|id| c[*id].is_object()) =>
                    {
                        if !c["music"].is_object() {
                            // Upgrade 0.1.x in place without touching any existing widgets.
                            c["music"] = json!({
                                "enabled": true, "x": 26, "y": 456, "w": 364, "h": 148,
                                "panel": true, "transparency": 40, "blur": 22, "glass": 78,
                                "color": "#ffffff", "face": "Liquid",
                                "date": true, "seconds": false, "format24": true,
                                "file": "Заметки.md", "graph": true, "onlineLyrics": false
                            });
                        }
                        let music = c["music"].as_object_mut().unwrap();
                        music.entry("font").or_insert(json!("Rubik"));
                        music.entry("onlineArt").or_insert(json!(false));
                        music.entry("lyricsPriority").or_insert(Value::Null);
                        music.entry("lyricsTranslation").or_insert(json!("off"));
                        music.entry("duetMode").or_insert(json!("auto"));
                        music.entry("duetSwap").or_insert(json!(false));
                        music.entry("duetNames").or_insert(json!(false));
                        music.entry("duetCommunity").or_insert(json!(false));
                        music.entry("streamingService").or_insert(Value::Null);
                        music.entry("onboarding").or_insert(json!("welcome"));
                        // The webview merges missing panel settings with its current defaults.
                        music.entry("playerGlass").or_insert(json!({}));
                        music.entry("playerIsland").or_insert(json!({}));
                        music.entry("volumeStyle").or_insert(json!("simple"));
                        for id in IDS {
                            let prefs = c[id].as_object_mut().unwrap();
                            prefs.entry("monitor").or_insert(json!(""));
                            prefs.entry("centerX").or_insert(json!(false));
                            prefs.entry("digitHeight").or_insert(json!(95));
                            prefs.entry("prismHeight").or_insert(json!(0));
                            prefs.entry("otherHeight").or_insert(json!(0));
                            prefs.entry("prismBlur").or_insert(json!(4));
                            prefs.entry("prismRim").or_insert(json!(81));
                            prefs.entry("prismTransparency").or_insert(json!(68));
                        }
                        *handle.state::<State>().config.lock().unwrap() = c.clone();
                        launch(handle, &c);
                    }
                    _ => {
                        std::fs::rename(
                            &path,
                            path.with_extension(format!("{}.bak", std::process::id())),
                        )?;
                        handle
                            .state::<State>()
                            .errors
                            .lock()
                            .unwrap()
                            .push("Настройки повреждены. Оригинал сохранён в .bak".into())
                    }
                }
            }
            watch_displays(handle.clone());
            if std::env::args().any(|s| s == "--player") {
                show_player(handle);
            } else if !std::env::args().any(|s| s == "--tray")
                || handle.state::<State>().config.lock().unwrap().is_null()
            {
                gallery(handle).map_err(std::io::Error::other)?;
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("VITRA")
        .run(|_, event| {
            if let RunEvent::ExitRequested {
                api, code: None, ..
            } = event
            {
                api.prevent_exit()
            }
        });
}
