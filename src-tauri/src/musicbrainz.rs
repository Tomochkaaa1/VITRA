//! Public recording metadata only; no audio, lyrics or credentials.
use crate::{files::err, Result, State};
use serde_json::Value;
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager, WebviewWindow};
use windows::{
    Foundation::Uri,
    Web::Http::{Filters::{HttpBaseProtocolFilter, HttpCookieUsageBehavior}, HttpClient},
    Win32::System::WinRT::{RoInitialize, RoUninitialize, RO_INIT_MULTITHREADED},
};

const ENDPOINT: &str = "https://musicbrainz.org/ws/2/recording";
const INTERVAL: Duration = Duration::from_secs(1);
const TIMEOUT: Duration = Duration::from_secs(5);
const COOLDOWN: Duration = Duration::from_secs(30);

struct Rate {
    last: Option<Instant>,
    retry_after: Option<Instant>,
}
// The single-instance native process shares this across every WebView and worker.
static RATE: Mutex<Rate> = Mutex::new(Rate { last: None, retry_after: None });

struct Apartment;
impl Drop for Apartment {
    fn drop(&mut self) {
        unsafe { RoUninitialize() };
    }
}

fn valid_text(value: &str, required: bool) -> bool {
    (!required || !value.trim().is_empty())
        && value.chars().count() <= 240
        && !value.chars().any(char::is_control)
}
fn phrase(value: &str) -> String {
    format!("\"{}\"", value.trim().replace('\\', "\\\\").replace('"', "\\\""))
}
fn valid_isrc(value: &str) -> bool {
    let b = value.as_bytes();
    b.len() == 12 && b[..2].iter().all(u8::is_ascii_uppercase)
        && b[2..5].iter().all(|c| c.is_ascii_uppercase() || c.is_ascii_digit())
        && b[5..].iter().all(u8::is_ascii_digit)
}
fn valid_mbid(value: &str) -> bool {
    value.len() == 36 && value.bytes().enumerate().all(|(i,c)|
        if [8,13,18,23].contains(&i) { c == b'-' } else { c.is_ascii_hexdigit() })
}
fn search_url(title: &str, artist: &str, album: &str, isrc: Option<&str>) -> Result<tauri::Url> {
    if !valid_text(title,true) || !valid_text(artist,true) || !valid_text(album,false) {
        return Err("Invalid recording metadata".into());
    }
    let query = if let Some(code) = isrc {
        if !valid_isrc(code) { return Err("Invalid ISRC".into()); }
        format!("isrc:{code}")
    } else {
        let mut query = format!("recording:{} AND artistname:{}", phrase(title), phrase(artist));
        if !album.trim().is_empty() {
            query.push_str(&format!(" AND release:{}", phrase(album)));
        }
        query
    };
    let mut url = tauri::Url::parse(ENDPOINT).map_err(err)?;
    url.query_pairs_mut().append_pair("query",&query).append_pair("limit","12").append_pair("fmt","json");
    Ok(url)
}
fn lookup_url(id: &str) -> Result<tauri::Url> {
    if !valid_mbid(id) { return Err("Invalid recording identifier".into()); }
    let mut url = tauri::Url::parse(&format!("{ENDPOINT}/{id}")).map_err(err)?;
    url.query_pairs_mut().append_pair("inc","artist-credits artist-rels isrcs releases").append_pair("fmt","json");
    Ok(url)
}
fn enabled(app: &AppHandle) -> bool {
    app.state::<State>().config.lock().is_ok_and(|config|
        config["music"]["onlineLyrics"] == true && config["music"]["duetMode"] != "off"
    )
}
fn request(app: &AppHandle, url: &tauri::Url) -> Result<Value> {
    let mut rate = RATE.try_lock().map_err(|_| "MusicBrainz busy")?;
    if rate.retry_after.is_some_and(|until| until > Instant::now()) {
        return Err("MusicBrainz temporarily unavailable".into());
    }
    if let Some(last) = rate.last {
        std::thread::sleep(INTERVAL.saturating_sub(last.elapsed()));
    }
    // A preference change while waiting for the rate gate must not start a new request.
    if !enabled(app) { return Err("Online lyrics disabled".into()); }
    let result = read_metadata(url);
    // Wait a full interval after completion, including client setup time.
    rate.last = Some(Instant::now());
    if result.is_err() { rate.retry_after = Some(Instant::now() + COOLDOWN); }
    result
}
fn read_metadata(url: &tauri::Url) -> Result<Value> {
    unsafe { RoInitialize(RO_INIT_MULTITHREADED) }.map_err(err)?;
    let _apartment = Apartment;
    let uri = Uri::CreateUri(&url.as_str().into()).map_err(err)?;
    let filter = HttpBaseProtocolFilter::new().map_err(err)?;
    filter.SetAllowAutoRedirect(false).map_err(err)?;
    filter.SetAllowUI(false).map_err(err)?;
    filter.SetCookieUsageBehavior(HttpCookieUsageBehavior::NoCookies).map_err(err)?;
    let client = HttpClient::Create(&filter).map_err(err)?;
    // MusicBrainz requires app/version and contact URL in the User-Agent.
    let agent = format!("VITRA/{} (https://github.com/Tomochkaaa1/VITRA)", env!("CARGO_PKG_VERSION"));
    let headers = client.DefaultRequestHeaders().map_err(err)?;
    if !headers.UserAgent().map_err(err)?.TryParseAdd(&agent.into()).map_err(err)? {
        return Err("MusicBrainz User-Agent failed".into());
    }
    let op = client.GetStringAsync(&uri).map_err(err)?;
    let (tx, rx) = std::sync::mpsc::channel();
    op.when(move |result| { let _ = tx.send(result); }).map_err(err)?;
    let body = rx.recv_timeout(TIMEOUT).map_err(|_| {
        let _ = op.Cancel();
        "MusicBrainz timeout"
    })?.map_err(err)?;
    if body.len() > 512 * 1024 { return Err("MusicBrainz response too large".into()); }
    serde_json::from_str(&body.to_string()).map_err(err)
}
#[tauri::command]
pub async fn musicbrainz_recordings(
    app: AppHandle, window: WebviewWindow, title: String, artist: String, album: String, isrc: Option<String>,
) -> Result<Value> {
    if window.label() != "player" || !enabled(&app) { return Err("Online lyrics disabled".into()); }
    let url = search_url(&title,&artist,&album,isrc.as_deref())?;
    tauri::async_runtime::spawn_blocking(move || request(&app,&url)).await.map_err(err)?
}
#[tauri::command]
pub async fn musicbrainz_recording(app: AppHandle, window: WebviewWindow, id: String) -> Result<Value> {
    if window.label() != "player" || !enabled(&app) { return Err("Online lyrics disabled".into()); }
    let url = lookup_url(&id)?;
    tauri::async_runtime::spawn_blocking(move || request(&app,&url)).await.map_err(err)?
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn musicbrainz_fixed_endpoints() {
        let url = search_url("Song \"title\""," Artist ","Album",None).unwrap();
        assert_eq!(url.host_str(),Some("musicbrainz.org"));
        assert_eq!(url.path(),"/ws/2/recording");
        let query = url.query_pairs().find(|(k,_)| k=="query").unwrap().1;
        assert_eq!(query,"recording:\"Song \\\"title\\\"\" AND artistname:\"Artist\" AND release:\"Album\"");
        assert!(search_url("Song","Artist","",Some("USABC2400001")).unwrap().query_pairs().any(|(k,v)|
            k=="query" && v=="isrc:USABC2400001"));
        assert!(search_url("Song","Artist","",Some("bad")).is_err());
        assert!(search_url("", "Artist", "", None).is_err());
        assert!(lookup_url("https://example.test/").is_err());
        let url = lookup_url("b9ad642e-b012-41c7-b72a-42cf4911f9ff").unwrap();
        assert_eq!(url.host_str(),Some("musicbrainz.org"));
        assert!(url.query_pairs().any(|(k,v)|k=="inc" && v.contains("artist-rels")));
    }
}
