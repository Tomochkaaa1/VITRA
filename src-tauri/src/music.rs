use crate::{files::err, Result, State};
use serde_json::{json, Value};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{ipc::Response, AppHandle, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use windows::{
    Media::{
        Control::{
            GlobalSystemMediaTransportControlsSession as Session,
            GlobalSystemMediaTransportControlsSessionMediaProperties as Properties,
            GlobalSystemMediaTransportControlsSessionManager as SessionManager,
            GlobalSystemMediaTransportControlsSessionPlaybackStatus as Status,
        },
        MediaPlaybackAutoRepeatMode as Repeat,
    },
    Storage::Streams::{Buffer, DataReader, InputStreamOptions},
    Win32::System::WinRT::{RoInitialize, RoUninitialize, RO_INIT_MULTITHREADED},
};

#[derive(Default)]
pub struct Sessions(Mutex<Option<SessionManager>>);

struct Apartment;
impl Drop for Apartment {
    fn drop(&mut self) {
        unsafe { RoUninitialize() };
    }
}

// Wait for WinRT operations on the blocking pool, never on a WebView UI thread.
// The manager is agile. Release the mutex before calling a media application.
async fn on_media<T: Send + 'static>(
    app: AppHandle,
    f: impl FnOnce(SessionManager) -> Result<T> + Send + 'static,
) -> Result<T> {
    tauri::async_runtime::spawn_blocking(move || {
        unsafe { RoInitialize(RO_INIT_MULTITHREADED) }.map_err(err)?;
        let _apartment = Apartment;
        let sessions = app.state::<Sessions>();
        let manager = {
            let mut slot = sessions.0.lock().map_err(err)?;
            if slot.is_none() {
                *slot = Some(
                    SessionManager::RequestAsync()
                        .and_then(|op| op.join())
                        .map_err(err)?,
                );
            }
            slot.as_ref().unwrap().clone()
        };
        let result = f(manager);
        if result.is_err() {
            *sessions.0.lock().map_err(err)? = None;
        }
        result
    })
    .await
    .map_err(err)?
}

#[tauri::command]
pub async fn open_player(app: AppHandle) -> Result<()> {
    let state = app.state::<State>();
    let _guard = state.actions.lock().map_err(err)?;
    let w = match app.get_webview_window("player") {
        Some(w) => w,
        None => WebviewWindowBuilder::new(&app, "player", WebviewUrl::default())
            .initialization_script("location.hash='player'")
            .title("VITRA — Плеер")
            .visible(false)
            .decorations(false)
            .fullscreen(true)
            .background_color(tauri::window::Color(12, 13, 11, 255))
            .build()
            .map_err(err)?,
    };
    w.show().map_err(err)?;
    w.unminimize().map_err(err)?;
    w.set_focus().map_err(err)
}

// The webview supplies an identifier, never a command or an arbitrary URL.
fn service_links(id: &str) -> Option<(Option<&'static str>, &'static str)> {
    Some(match id {
        "spotify" => (Some("spotify:"), "https://open.spotify.com/"),
        "yandex" => (Some("yandexmusic://"), "https://music.yandex.ru/"),
        "vk" => (None, "https://vk.com/music"),
        "youtube" => (None, "https://music.youtube.com/"),
        "apple" => (None, "https://music.apple.com/"),
        _ => return None,
    })
}

fn open_link(link: &str) -> bool {
    use std::ptr::{null, null_mut};
    use windows_sys::Win32::UI::{Shell::ShellExecuteW, WindowsAndMessaging::SW_SHOWNORMAL};
    let target: Vec<u16> = link.encode_utf16().chain([0]).collect();
    let result = unsafe {
        ShellExecuteW(null_mut(), null(), target.as_ptr(), null(), null(), SW_SHOWNORMAL)
    };
    result as isize > 32
}

#[tauri::command]
pub fn open_streaming_service(window: WebviewWindow, service: String) -> Result<()> {
    if window.label() != "player" {
        return Err("Откройте плеер VITRA".into());
    }
    let (app, site) = service_links(&service).ok_or("Неизвестный сервис")?;
    if let Some(uri) = app {
        let classes = winreg::RegKey::predef(winreg::enums::HKEY_CLASSES_ROOT);
        let scheme = uri.split(':').next().unwrap();
        if classes.open_subkey(format!(r"{scheme}\shell\open\command")).is_ok() && open_link(uri) {
            return Ok(());
        }
    }
    if open_link(site) { Ok(()) } else { Err("Не удалось открыть сервис".into()) }
}

fn current(manager: &SessionManager) -> Result<Option<Session>> {
    match manager.GetCurrentSession() {
        Ok(session) => Ok(Some(session)),
        Err(_) => {
            // A null current session is common between tracks or when a source quits.
            let list = manager.GetSessions().map_err(err)?;
            let mut first = None;
            for i in 0..list.Size().map_err(err)? {
                let item = list.GetAt(i).map_err(err)?;
                if item.GetPlaybackInfo().and_then(|p| p.PlaybackStatus()).ok()
                    == Some(Status::Playing)
                {
                    return Ok(Some(item));
                }
                if first.is_none() {
                    first = Some(item)
                }
            }
            Ok(first)
        }
    }
}

fn checked_session(manager: &SessionManager, source: &str) -> Result<Session> {
    current(manager)?
        .filter(|s| s.SourceAppUserModelId().unwrap_or_default().to_string() == source)
        .ok_or_else(|| "Источник музыки изменился".into())
}

const TICKS: f64 = 10_000_000.;
fn seconds(ticks: i64) -> f64 {
    ticks as f64 / TICKS
}

fn elapsed_since(stamp: i64) -> f64 {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs_f64();
    let delta = now + 11_644_473_600. - seconds(stamp);
    if (0.0..86_400.).contains(&delta) {
        delta
    } else {
        0.
    }
}

fn timeline(start: f64, end: f64, position: f64, elapsed: f64) -> (f64, f64) {
    let duration = end - start;
    if !(0.01..604800.).contains(&duration) {
        return (0., 0.);
    }
    let pos = position - start;
    // A previous track's stale timestamp can briefly survive a metadata change.
    let delta = if pos + elapsed > duration + 2. {
        0.
    } else {
        elapsed
    };
    ((pos + delta).clamp(0., duration), duration)
}

fn track_artist(prop: &Properties) -> String {
    let mut artist = prop.Artist().unwrap_or_default().to_string();
    if artist.trim().is_empty() {
        artist = prop.AlbumArtist().unwrap_or_default().to_string();
    }
    if artist.trim().is_empty() {
        artist = prop.Subtitle().unwrap_or_default().to_string();
    }
    artist
}

#[tauri::command]
pub async fn media_state(app: AppHandle, queue: Option<bool>) -> Result<Value> {
    let stamp = std::time::Instant::now();
    let mut media = on_media(app.clone(), |manager| {
        let Some(s) = current(&manager)? else {return Ok(Value::Null)};
        let info = s.GetPlaybackInfo().map_err(err)?;
        // Windows can retain the previous title after the source stops.
        let status = info.PlaybackStatus().map_err(err)?;
        if matches!(status, Status::Closed | Status::Stopped) {
            return Ok(Value::Null);
        }
        let prop = s.TryGetMediaPropertiesAsync().and_then(|op| op.join()).map_err(err)?;
        let controls = info.Controls().map_err(err)?;
        let playing = status == Status::Playing;
        let rate = info.PlaybackRate().and_then(|r| r.Value()).ok()
            .filter(|n| n.is_finite() && *n > 0. && *n <= 8.).unwrap_or(1.);
        let (position, duration) = if let Ok(t) = s.GetTimelineProperties() {
            let start = seconds(t.StartTime().unwrap_or_default().Duration);
            let end = seconds(t.EndTime().unwrap_or_default().Duration);
            let elapsed = if playing { elapsed_since(t.LastUpdatedTime().unwrap_or_default().UniversalTime) * rate } else { 0. };
            timeline(start, end, seconds(t.Position().unwrap_or_default().Duration), elapsed)
        } else { (0., 0.) };
        let artist = track_artist(&prop);
        Ok(json!({
            "source": s.SourceAppUserModelId().map_err(err)?.to_string(),
            "title": prop.Title().unwrap_or_default().to_string(),
            "album": prop.AlbumTitle().unwrap_or_default().to_string(),
            "albumArtist": prop.AlbumArtist().unwrap_or_default().to_string(),
            "artist": artist, "position": position, "duration": duration,
            "playing": playing, "rate": rate,
            "shuffle": info.IsShuffleActive().and_then(|v| v.Value()).unwrap_or(false),
            "repeat": info.AutoRepeatMode().and_then(|v| v.Value()).unwrap_or(Repeat::None).0,
            "can": {
                "seek": duration > 0. && controls.IsPlaybackPositionEnabled().unwrap_or(false),
                "toggle": controls.IsPlayPauseToggleEnabled().unwrap_or(false)
                    || if playing {controls.IsPauseEnabled()} else {controls.IsPlayEnabled()}.unwrap_or(false),
                "previous": controls.IsPreviousEnabled().unwrap_or(false),
                "next": controls.IsNextEnabled().unwrap_or(false),
                "shuffle": controls.IsShuffleEnabled().unwrap_or(false),
                "repeat": controls.IsRepeatEnabled().unwrap_or(false)
            }
        }))
    }).await?;
    if !media.is_null() {
        if let Ok(mut history) = app.state::<Mutex<crate::playlist::History>>().lock() {
            history.observe(&mut media, stamp);
        }
        if queue == Some(true) {
            media["queue"] = json!(app.state::<crate::playlist::Spotify>().read(&media));
        }
    }
    Ok(media)
}

// Deezer's search endpoint doesn't expose its JSON to WebView fetch. Only
// request metadata from this fixed endpoint and pass back cover IDs, never audio.
fn search_deezer(term: &str) -> Result<Vec<Value>> {
    use windows::Foundation::Uri;
    use windows::Web::Http::{
        Filters::{HttpBaseProtocolFilter, HttpCookieUsageBehavior},
        HttpClient,
    };
    unsafe { RoInitialize(RO_INIT_MULTITHREADED) }.map_err(err)?;
    let _apartment = Apartment;
    let mut url = tauri::Url::parse("https://api.deezer.com/search").map_err(err)?;
    url.query_pairs_mut().append_pair("q", term).append_pair("limit", "12");
    let uri = Uri::CreateUri(&url.as_str().into()).map_err(err)?;
    let filter = HttpBaseProtocolFilter::new().map_err(err)?;
    filter.SetAllowAutoRedirect(false).map_err(err)?;
    filter.SetAllowUI(false).map_err(err)?;
    filter.SetCookieUsageBehavior(HttpCookieUsageBehavior::NoCookies).map_err(err)?;
    let client = HttpClient::Create(&filter).map_err(err)?;
    let op = client.GetStringAsync(&uri).map_err(err)?;
    let (tx, rx) = std::sync::mpsc::channel();
    op.when(move |result| { let _ = tx.send(result); }).map_err(err)?;
    let body = rx.recv_timeout(std::time::Duration::from_secs(5)).map_err(|_| {
        let _ = op.Cancel();
        "Deezer timeout"
    })?.map_err(err)?;
    if body.len() > 512 * 1024 {
        return Err("Deezer response too large".into());
    }
    let result: Value = serde_json::from_str(&body.to_string()).map_err(err)?;
    let rows = result["data"].as_array().ok_or("Deezer search failed")?;
    Ok(rows.iter().take(12).map(|row| json!({
        "title":row["title"], "artist":row["artist"]["name"],
        "album":row["album"]["title"], "duration":row["duration"],
        "hash":row["md5_image"]
    })).collect())
}

#[tauri::command]
pub async fn deezer_covers(app: AppHandle, window: WebviewWindow, term: String) -> Result<Vec<Value>> {
    if window.label() != "player" || term.trim().is_empty() || term.chars().count() > 240
        || app.state::<State>().config.lock().map_err(err)?["music"]["onlineArt"] != true
    {
        return Err("Поиск обложек недоступен".into());
    }
    tauri::async_runtime::spawn_blocking(move || search_deezer(&term)).await.map_err(err)?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn streaming_destinations() {
        assert_eq!(service_links("spotify").unwrap().0, Some("spotify:"));
        assert_eq!(service_links("yandex").unwrap().0, Some("yandexmusic://"));
        for id in ["spotify", "yandex", "vk", "youtube", "apple"] {
            assert!(service_links(id).unwrap().1.starts_with("https://"));
        }
        assert!(service_links("https://example.com").is_none());
        assert!(service_links("").is_none());
    }

    #[test]
    #[ignore = "Requires network access to the Deezer catalog"]
    fn deezer_metadata() {
        let rows = search_deezer("DEAD BLONDE Ту-лу-ла").unwrap();
        assert!(rows.iter().any(|r| r["album"] == "СПЛЕТНИЦА"
            && r["hash"].as_str().is_some_and(|s| s.len() == 32)
            && r.get("preview").is_none()));
    }

    #[test]
    fn playback_clock() {
        assert_eq!(seconds(15_000_000), 1.5);
        assert_eq!(timeline(0., 180., 24., 1.5), (25.5, 180.));
        assert_eq!(timeline(5., 185., 25., 0.), (20., 180.));
        assert_eq!(timeline(0., 180., 179.5, 1.), (180., 180.));
        assert_eq!(timeline(0., 180., 0., 260.), (0., 180.));
        assert_eq!(timeline(0., 0., 50., 1.), (0., 0.));
    }

    #[test]
    #[ignore = "Needs Spotify as the current Windows session, a paired extension and VITRA closed"]
    fn paired_queue_probe() {
        unsafe { RoInitialize(RO_INIT_MULTITHREADED) }.unwrap();
        let _apartment = Apartment;
        let manager = SessionManager::RequestAsync().and_then(|op| op.join()).unwrap();
        let session = current(&manager).unwrap().unwrap();
        let prop = session.TryGetMediaPropertiesAsync().and_then(|op| op.join()).unwrap();
        let media = json!({
            "source":session.SourceAppUserModelId().unwrap().to_string(),
            "title":prop.Title().unwrap().to_string(),
            "artist":track_artist(&prop),
        });
        let bridge = crate::playlist::Spotify::default();
        bridge.start(&std::path::PathBuf::from(std::env::var_os("APPDATA").unwrap())
            .join("local.vitra.widgets/spotify-queue.key"));
        for _ in 0..30 {
            if let Some(q) = bridge.read(&media) {
                for side in ["previous","next"] {
                    let tracks = q[side].as_array().unwrap();
                    assert!(tracks.len() <= crate::playlist::NEIGHBORS);
                    eprintln!("{side}: {}", tracks.iter().filter(|t| t["title"].is_string()).count());
                }
                return;
            }
            std::thread::sleep(std::time::Duration::from_millis(400));
        }
        panic!("No matching queue");
    }

    #[test]
    #[ignore = "Requires a Windows desktop session with global media control access"]
    fn read_only_windows_probe() {
        unsafe { RoInitialize(RO_INIT_MULTITHREADED) }.unwrap();
        let _apartment = Apartment;
        let manager = SessionManager::RequestAsync()
            .and_then(|op| op.join())
            .unwrap();
        if let Some(session) = current(&manager).unwrap() {
            session.GetPlaybackInfo().unwrap().Controls().unwrap();
            session
                .TryGetMediaPropertiesAsync()
                .unwrap()
                .join()
                .unwrap();
            let source = session.SourceAppUserModelId().unwrap().to_string();
            let level = crate::volume::Mixer::default()
                .adjust(source.clone(), None)
                .unwrap();
            eprintln!("Windows media session: {source}, volume: {level:?}");
        }
    }
}

#[tauri::command]
pub async fn media_art(
    app: AppHandle,
    source: String,
    title: String,
    artist: String,
    album: String,
) -> Result<Response> {
    on_media(app, move |manager| {
        let s = checked_session(&manager, &source)?;
        let prop = s
            .TryGetMediaPropertiesAsync()
            .and_then(|op| op.join())
            .map_err(err)?;
        let empty = || Response::new(Vec::<u8>::new());
        if prop.Title().unwrap_or_default().to_string() != title
            || track_artist(&prop) != artist
            || prop.AlbumTitle().unwrap_or_default().to_string() != album
        {
            return Ok(empty());
        }
        let Ok(reference) = prop.Thumbnail() else {
            return Ok(empty());
        };
        let stream = reference
            .OpenReadAsync()
            .and_then(|op| op.join())
            .map_err(err)?;
        let size = stream.Size().map_err(err)?;
        if size == 0 || size > 12 * 1024 * 1024 {
            return Ok(empty());
        }
        let buf = Buffer::Create(size as u32).map_err(err)?;
        let data = stream
            .ReadAsync(&buf, size as u32, InputStreamOptions::None)
            .and_then(|op| op.join())
            .map_err(err)?;
        let mut bytes = vec![0; data.Length().map_err(err)? as usize];
        DataReader::FromBuffer(&data)
            .and_then(|reader| reader.ReadBytes(&mut bytes))
            .map_err(err)?;
        Ok(Response::new(bytes))
    })
    .await
}

#[tauri::command]
pub async fn media_volume(
    app: AppHandle,
    source: String,
    target: Option<crate::volume::Level>,
) -> Result<Option<crate::volume::Level>> {
    on_media(app.clone(), move |manager| {
        checked_session(&manager, &source)?;
        app.state::<crate::volume::Mixer>().adjust(source, target)
    })
    .await
}

#[tauri::command]
pub async fn media_action(
    app: AppHandle,
    source: String,
    action: String,
    at: Option<f64>,
    expected: Option<Value>,
) -> Result<()> {
    let previous = (action == "previous").then(|| source.clone());
    let history = app.state::<Mutex<crate::playlist::History>>();
    if let Some(id) = &previous {
        history.lock().map_err(err)?.previous(id, true);
    }
    let result = on_media(app.clone(), move |manager| {
        let s = checked_session(&manager, &source)?;
        if let Some(track) = expected {
            let prop = s.TryGetMediaPropertiesAsync().and_then(|op| op.join()).map_err(err)?;
            if track["title"] != prop.Title().unwrap_or_default().to_string()
                || track["artist"] != track_artist(&prop)
            {
                return Err("Трек уже сменился".into());
            }
        }
        let op = match action.as_str() {
            "toggle" => {
                let info = s.GetPlaybackInfo().map_err(err)?;
                if info
                    .Controls()
                    .and_then(|c| c.IsPlayPauseToggleEnabled())
                    .unwrap_or(false)
                {
                    s.TryTogglePlayPauseAsync()
                } else if info.PlaybackStatus().map_err(err)? == Status::Playing {
                    s.TryPauseAsync()
                } else {
                    s.TryPlayAsync()
                }
            }
            "previous" => s.TrySkipPreviousAsync(),
            "next" => s.TrySkipNextAsync(),
            "seek" => {
                let t = s.GetTimelineProperties().map_err(err)?;
                let start = t.StartTime().map_err(err)?.Duration;
                let end = t.EndTime().map_err(err)?.Duration;
                let pos = at.filter(|p| p.is_finite()).ok_or("Нет позиции")?.max(0.);
                s.TryChangePlaybackPositionAsync(
                    start.saturating_add((pos * TICKS) as i64).min(end),
                )
            }
            "shuffle" => {
                let active = s
                    .GetPlaybackInfo()
                    .and_then(|p| p.IsShuffleActive())
                    .and_then(|v| v.Value())
                    .unwrap_or(false);
                s.TryChangeShuffleActiveAsync(!active)
            }
            "repeat" => {
                let mode = s
                    .GetPlaybackInfo()
                    .and_then(|p| p.AutoRepeatMode())
                    .and_then(|v| v.Value())
                    .unwrap_or(Repeat::None);
                s.TryChangeAutoRepeatModeAsync(match mode {
                    Repeat::List => Repeat::Track,
                    Repeat::Track => Repeat::None,
                    _ => Repeat::List,
                })
            }
            _ => return Err("Неизвестная команда плеера".into()),
        };
        if op.and_then(|op| op.join()).map_err(err)? {
            Ok(())
        } else {
            Err("Приложение отклонило команду".into())
        }
    })
    .await;
    if let Some(id) = previous.filter(|_| result.is_err()) {
        history.lock().map_err(err)?.previous(&id, false);
    }
    result
}
