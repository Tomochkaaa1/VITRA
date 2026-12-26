use crate::{files::err, Result, State};
use tauri::{
    AppHandle, Emitter, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent,
};

pub const EDITOR: &str = "widget-note-editor";
const WIDGET: &str = "widget-notes";

fn focus(window: &WebviewWindow) -> Result<()> {
    window.show().map_err(err)?;
    window.set_focus().map_err(err)?;
    Ok(())
}

// Explorer owns the desktop's keyboard focus. Only while typing, display a
// frameless, activatable window directly over the desktop child.
#[tauri::command]
pub async fn open_note_editor(app: AppHandle) -> Result<()> {
    let state = app.state::<State>();
    let _guard = state.actions.lock().unwrap();
    let widget = app
        .get_webview_window(WIDGET)
        .ok_or("Включите виджет заметок")?;
    if let Some(editor) = app.get_webview_window(EDITOR) {
        return focus(&editor);
    }
    let position = widget.outer_position().map_err(err)?;
    let size = widget.inner_size().map_err(err)?;
    let editor = WebviewWindowBuilder::new(&app, EDITOR, WebviewUrl::default())
        .initialization_script("location.hash='note-editor'")
        .title("VITRA — Редактор заметки")
        .visible(false)
        .focused(false)
        .skip_taskbar(true)
        .decorations(false)
        .resizable(false)
        .shadow(false)
        .transparent(true)
        .build()
        .map_err(err)?;
    let handle = app.clone();
    editor.on_window_event(move |event| {
        if matches!(event, WindowEvent::Destroyed) {
            if let Some(widget) = handle.get_webview_window(WIDGET) {
                let _ = widget.show();
                let _ = widget.emit_to(WIDGET, "note-closed", ());
            }
        }
    });
    let result = editor
        .set_position(position)
        .and_then(|_| editor.set_size(size));
    if let Err(e) = result {
        let _ = editor.destroy();
        return Err(err(e));
    }
    Ok(())
}

#[tauri::command]
pub async fn note_editor_ready(window: WebviewWindow, webview: tauri::Webview) -> Result<()> {
    if window.label() != EDITOR {
        return Err("Только для редактора заметки".into());
    }
    focus(&window)?;
    webview.set_focus().map_err(err)?;
    if let Some(widget) = window.app_handle().get_webview_window(WIDGET) {
        widget.hide().map_err(err)?;
    }
    Ok(())
}

#[tauri::command]
pub async fn close_note_editor(window: WebviewWindow) -> Result<()> {
    if window.label() != EDITOR {
        return Err("Только для редактора заметки".into());
    }
    window.destroy().map_err(err)
}
