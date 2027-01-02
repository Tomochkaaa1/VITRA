use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    net::{TcpListener, TcpStream},
    path::Path,
    sync::{Arc, Condvar, Mutex},
    time::{Duration, Instant},
};
use tungstenite::{protocol::WebSocketConfig, Message};

pub const NEIGHBORS: usize = 8;

#[derive(Deserialize, Serialize)]
struct Track {
    title: String,
    artist: String,
    duration: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    album: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    image: Option<String>,
    #[serde(rename = "trackId", skip_serializing_if = "Option::is_none")]
    track_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    artists: Option<Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    isrc: Option<String>,
    #[serde(rename = "catalogVerified", skip_serializing_if = "Option::is_none")]
    catalog_verified: Option<bool>,
}

impl Track {
    fn matches(&self, other: &Self) -> bool {
        self.title.trim() == other.title.trim() && self.artist.trim() == other.artist.trim()
    }
}

#[derive(Default)]
pub struct History {
    source: String,
    current: Option<Track>,
    past: Vec<Track>,
    ahead: Vec<Track>,
    back: Option<Instant>,
    stamp: Option<Instant>,
}

impl History {
    pub fn previous(&mut self, source: &str, requested: bool) {
        if self.source == source {
            self.back = requested.then(Instant::now);
        }
    }

    // Both the widget and the player poll GSMTC. Ignore out-of-order replies.
    pub fn observe(&mut self, media: &mut Value, stamp: Instant) {
        let Some(source) = media["source"].as_str() else {
            return;
        };
        let title = media["title"].as_str().unwrap_or_default();
        if title.trim().is_empty() || self.stamp.is_some_and(|last| stamp < last) {
            return;
        }
        if self.source != source {
            *self = Self {
                source: source.into(),
                ..Self::default()
            };
        }
        self.stamp = Some(stamp);
        let track = Track {
            title: title.into(),
            artist: media["artist"].as_str().unwrap_or_default().into(),
            duration: media["duration"].as_f64().unwrap_or_default(),
            album: None,
            image: None,
            track_id: None,
            artists: None,
            isrc: None,
            catalog_verified: None,
        };
        let ordered =
            media["shuffle"] != true && media["repeat"] != 1 && media["can"]["next"] == true;
        if !ordered {
            self.ahead.clear();
        }
        if self
            .current
            .as_ref()
            .is_some_and(|last| !last.matches(&track))
        {
            let last = self.current.take().unwrap();
            if self
                .back
                .take()
                .is_some_and(|time| time.elapsed() < Duration::from_secs(4))
                && self.past.last().is_some_and(|t| t.matches(&track))
            {
                self.past.pop();
                if ordered {
                    self.ahead.push(last);
                }
            } else {
                if self.past.len() == 50 {
                    self.past.remove(0);
                }
                self.past.push(last);
                if self.ahead.last().is_some_and(|t| t.matches(&track)) {
                    self.ahead.pop();
                } else {
                    self.ahead.clear();
                }
            }
        }
        if media["playing"] == true {
            self.current = Some(track);
        }
        media["history"] = json!(self.past.iter().rev().take(NEIGHBORS).collect::<Vec<_>>());
        media["forward"] = json!(self.ahead.iter().rev().take(NEIGHBORS).collect::<Vec<_>>());
    }
}

#[derive(Deserialize, Serialize)]
struct Queue {
    current: Track,
    previous: Vec<Option<Track>>,
    next: Vec<Option<Track>>,
}


fn catalog_uri(value: &str) -> bool {
    value.strip_prefix("spotify:track:").is_some_and(|id|
        id.len() == 22 && id.bytes().all(|c| c.is_ascii_alphanumeric()))
}
fn catalog_isrc(value: &str) -> bool {
    let b = value.as_bytes();
    b.len() == 12 && b[..2].iter().all(u8::is_ascii_uppercase)
        && b[2..5].iter().all(|c| c.is_ascii_uppercase() || c.is_ascii_digit())
        && b[5..].iter().all(u8::is_ascii_digit)
}
fn catalog_text(value: &str) -> bool {
    !value.trim().is_empty() && value.chars().count() <= 240
        && !value.chars().any(char::is_control)
}
fn catalog_key(value: &str) -> String {
    value.trim().to_lowercase()
}
fn valid_artists(track: &Track) -> bool {
    let Some(artists) = &track.artists else { return false };
    if artists.is_empty() || artists.len() > 16 || !artists.iter().all(|name| catalog_text(name)) {
        return false;
    }
    let primary = catalog_key(&track.artist);
    catalog_key(&artists[0]) == primary || [", ", " & ", "; "].iter()
        .any(|sep| catalog_key(&artists.join(sep)) == primary)
}
// History/queue/cover compatibility is unchanged. Only the optional catalog
// identity is gated more strictly, with the known Windows-short timeline case.
fn catalog_matches(track: &Track, media: &Value) -> bool {
    if !track.track_id.as_deref().is_some_and(catalog_uri)
        || !catalog_text(&track.title) || !catalog_text(&track.artist)
        || !track.duration.is_finite() || !(0.01..604800.).contains(&track.duration)
    { return false; }
    let artist = media["artist"].as_str().unwrap_or_default();
    if !catalog_text(artist) { return false; }
    let actual = catalog_key(artist);
    let first = catalog_key(&track.artist);
    let legacy_artist = actual == first || actual.split([',',';','&']).any(|s| s.trim() == first);
    let structured_artist = valid_artists(track) && track.artists.as_ref().is_some_and(|names|
        catalog_key(&names[0]) == actual || [", ", " & ", "; "].iter()
            .any(|sep| catalog_key(&names.join(sep)) == actual));
    if !legacy_artist && !structured_artist { return false; }
    let album = track.album.as_deref().unwrap_or_default();
    let media_album = media["album"].as_str().unwrap_or_default();
    if !album.trim().is_empty() && !catalog_text(album) { return false; }
    let both_albums = !album.trim().is_empty() && !media_album.trim().is_empty();
    let same_album = both_albums && catalog_key(album) == catalog_key(media_album);
    if both_albums && !same_album { return false; }
    let duration = media["duration"].as_f64().unwrap_or_default();
    if duration <= 0. || !duration.is_finite() {
        return same_album;
    }
    let delta = track.duration - duration;
    delta.abs() <= 3. || (same_album && delta > 0. && delta <= 30. && delta <= track.duration * 0.15)
}
fn clear_catalog_fields(value: &mut Value) {
    if let Some(object) = value.as_object_mut() {
        for field in ["trackId","artists","isrc","catalogVerified"] { object.remove(field); }
    }
}
fn validated_queue(queue: &Queue, media: &Value, age: Duration) -> Value {
    let mut value = json!(queue);
    // Previous/next are navigation hints, never identity for the active recording.
    for field in ["previous","next"] {
        if let Some(items) = value[field].as_array_mut() {
            for item in items { clear_catalog_fields(item); }
        }
    }
    if age > Duration::from_secs(2) || !catalog_matches(&queue.current,media) {
        clear_catalog_fields(&mut value["current"]);
        return value;
    }
    if let Some(current) = value["current"].as_object_mut() {
        let artists = valid_artists(&queue.current);
        if !artists { current.remove("artists"); }
        let verified = artists && queue.current.catalog_verified == Some(true)
            && queue.current.album.as_deref().is_some_and(catalog_text);
        if !verified { current.remove("catalogVerified"); }
        if !verified || !queue.current.isrc.as_deref().is_some_and(catalog_isrc) {
            current.remove("isrc");
        }
    }
    value
}

#[derive(Default)]
struct Bridge {
    requested: Option<Instant>,
    reply: Option<(Instant, Queue)>,
}

#[derive(Default, Clone)]
pub struct Spotify(Arc<Mutex<Bridge>>, Arc<Condvar>);

impl Spotify {
    // Opt in via spotify/connect.ps1. No listener on ordinary installations.
    pub fn start(&self, path: &Path) {
        let Ok(keys) = std::fs::read_to_string(path) else {
            return;
        };
        let Some((client, server)) = keys.trim().split_once(':') else {
            return;
        };
        if ![client, server]
            .iter()
            .all(|k| k.len() == 32 && k.bytes().all(|b| b.is_ascii_hexdigit()))
        {
            return;
        }
        let Ok(listener) = TcpListener::bind("127.0.0.1:47936") else {
            return;
        };
        let state = self.clone();
        let (client, server) = (client.to_owned(), server.to_owned());
        std::thread::spawn(move || {
            while let Ok((stream, _)) = listener.accept() {
                let _ = state.serve(stream, &client, &server);
                if let Ok(mut bridge) = state.0.lock() {
                    bridge.reply = None;
                }
            }
        });
    }

    fn serve(&self, stream: TcpStream, client: &str, server: &str) -> Option<()> {
        let timeout = Some(Duration::from_secs(3));
        stream.set_read_timeout(timeout).ok()?;
        stream.set_write_timeout(timeout).ok()?;
        let config = WebSocketConfig::default()
            .max_message_size(Some(16384))
            .max_frame_size(Some(16384));
        let mut ws = tungstenite::accept_with_config(stream, Some(config)).ok()?;
        if ws.read().ok()? != Message::text(client) {
            return None;
        }
        loop {
            let active = {
                let (mut bridge, _) = self
                    .1
                    .wait_timeout_while(self.0.lock().ok()?, Duration::from_secs(10), |b| {
                        b.requested.is_none()
                    })
                    .ok()?;
                bridge
                    .requested
                    .take()
                    .is_some_and(|t| t.elapsed() < Duration::from_secs(2))
            };
            if active {
                ws.send(Message::text(server)).ok()?;
                let Message::Text(body) = ws.read().ok()? else {
                    return None;
                };
                let queue: Option<Queue> = serde_json::from_str(&body).ok()?;
                self.0.lock().ok()?.reply = queue
                    .filter(|q| q.previous.len() <= NEIGHBORS && q.next.len() <= NEIGHBORS)
                    .map(|q| (Instant::now(), q));
            } else {
                ws.send(Message::Ping(Default::default())).ok()?;
                if !matches!(ws.read().ok()?, Message::Pong(_)) {
                    return None;
                }
            }
        }
    }

    pub fn read(&self, media: &Value) -> Option<Value> {
        let source = media["source"].as_str()?.to_ascii_lowercase();
        if !source.contains("spotify") {
            return None;
        }
        let mut bridge = self.0.lock().ok()?;
        bridge.requested = Some(Instant::now());
        self.1.notify_one();
        let (time, queue) = bridge.reply.as_ref()?;
        let current = &queue.current;
        let artist = media["artist"].as_str()?.to_lowercase();
        let first = current.artist.trim().to_lowercase();
        let age = time.elapsed();
        let legacy_artist = first.is_empty() || artist.is_empty() || artist == first
            || artist.split([',', ';', '&']).any(|s| s.trim() == first);
        // A new bridge may have structured credits where Windows still reports only the first artist.
        let catalog_artist = age <= Duration::from_secs(2) && catalog_matches(current,media);
        if age > Duration::from_secs(3)
            || current.title.trim() != media["title"].as_str()?.trim()
            || (!legacy_artist && !catalog_artist)
        {
            return None;
        }
        Some(validated_queue(queue, media, age))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn song(title: &str) -> Value {
        json!({"title":title,"source":"Spotify.exe","artist":"VITRA","duration":180,
            "playing":true,"can":{"next":true}})
    }

    #[test]
    fn across_widget_player_and_back() {
        let mut history = History::default();
        let old = Instant::now();
        for title in ["A", "A", "", "B"] {
            history.observe(&mut song(title), Instant::now());
        }
        history.observe(&mut song("stale"), old);
        let mut current = song("C");
        history.observe(&mut current, Instant::now());
        current["playing"] = json!(false);
        history.observe(&mut current, Instant::now());
        assert_eq!(current["history"][0]["title"], "B");
        assert_eq!(current["history"][1]["title"], "A");
        for title in ["B", "A"] {
            history.previous("Spotify.exe", true);
            current = song(title);
            history.observe(&mut current, Instant::now());
        }
        assert_eq!(current["forward"][0]["title"], "B");
        assert_eq!(current["forward"][1]["title"], "C");
        current["shuffle"] = json!(true);
        history.observe(&mut current, Instant::now());
        assert_eq!(current["forward"], json!([]));
        current["source"] = json!("firefox.exe");
        history.observe(&mut current, Instant::now());
        assert_eq!(current["history"], json!([]));
    }

    #[test]
    fn eight_nearest_tracks_in_each_direction() {
        let mut history = History::default();
        let mut current = Value::Null;
        for n in 0..=10 {
            current = song(&n.to_string());
            history.observe(&mut current, Instant::now());
        }
        assert_eq!(current["history"].as_array().unwrap().len(), 8);
        assert_eq!(current["history"][7]["title"], "2");
        for n in (0..10).rev() {
            history.previous("Spotify.exe", true);
            current = song(&n.to_string());
            history.observe(&mut current, Instant::now());
        }
        assert_eq!(current["forward"].as_array().unwrap().len(), 8);
        assert_eq!(current["forward"][7]["title"], "8");
    }


    #[test]
    fn current_catalog_identity_does_not_change_playback_or_neighbors() {
        let spotify = Spotify::default();
        let uri = "spotify:track:AAAAAAAAAAAAAAAAAAAAAA";
        let rich = json!({
            "title":"C","artist":"VITRA & Guest","duration":283.4,"album":"Fixture",
            "trackId":uri,"artists":["VITRA","Guest"],"isrc":"USABC2300001","catalogVerified":true
        });
        let queue: Queue = serde_json::from_value(json!({
            "current":rich,"previous":[rich],"next":[rich]
        })).unwrap();
        spotify.0.lock().unwrap().reply = Some((Instant::now(),queue));
        let mut media = song("C");
        media["duration"]=json!(265.042);
        media["album"]=json!("Fixture");
        media["position"]=json!(26.);
        let result=spotify.read(&media).expect("structured primary supports exact current recording");
        assert_eq!(result["current"]["trackId"],uri);
        assert_eq!(result["current"]["duration"],283.4);
        assert_eq!(result["current"]["artists"],json!(["VITRA","Guest"]));
        assert_eq!(result["current"]["isrc"],"USABC2300001");
        assert_eq!(result["current"]["catalogVerified"],true);
        assert_eq!(media["duration"],265.042);
        assert_eq!(media["position"],26.);
        for field in ["previous","next"] {
            for identity in ["trackId","artists","isrc","catalogVerified"] {
                assert!(result[field][0].get(identity).is_none());
            }
        }
        let mut other=media.clone();
        other["album"]=json!("Different edition");
        assert!(spotify.read(&other).is_none(),"full artist fallback needs exact matching album for shorter duration");
        other=media.clone();
        other["duration"]=json!(100.);
        assert!(spotify.read(&other).is_none(),"implausible recording length rejected");
        spotify.0.lock().unwrap().reply.as_mut().unwrap().0 -= Duration::from_millis(2200);
        assert!(spotify.read(&media).is_none(),"structured fallback cannot use an old queue snapshot");
    }

    #[test]
    fn legacy_queue_survives_invalid_or_old_catalog_fields() {
        let spotify=Spotify::default();
        let rich=json!({
            "title":"C","artist":"VITRA","duration":180.,"album":"Fixture",
            "trackId":"spotify:local:Artist:Album:Track:180",
            "artists":["VITRA","Guest"],"isrc":"malformed","catalogVerified":true
        });
        let queue:Queue=serde_json::from_value(json!({
            "current":rich,"previous":[],"next":[song("D")]
        })).unwrap();
        spotify.0.lock().unwrap().reply=Some((Instant::now(),queue));
        let mut media=song("C");
        media["album"]=json!("Fixture");
        let result=spotify.read(&media).unwrap();
        assert_eq!(result["next"][0]["title"],"D");
        assert!(result["current"].get("trackId").is_none());
        assert!(result["current"].get("artists").is_none());
        {
            let mut bridge=spotify.0.lock().unwrap();
            let current=&mut bridge.reply.as_mut().unwrap().1.current;
            current.track_id=Some("spotify:track:AAAAAAAAAAAAAAAAAAAAAA".into());
            current.catalog_verified=None;
        }
        let result=spotify.read(&media).unwrap();
        assert_eq!(result["current"]["trackId"],"spotify:track:AAAAAAAAAAAAAAAAAAAAAA");
        assert_eq!(result["current"]["artists"],json!(["VITRA","Guest"]));
        assert!(result["current"].get("isrc").is_none());
        assert!(result["current"].get("catalogVerified").is_none());
        spotify.0.lock().unwrap().reply.as_mut().unwrap().0 -= Duration::from_millis(2200);
        let old=spotify.read(&media).unwrap();
        assert_eq!(old["next"][0]["title"],"D");
        assert!(old["current"].get("trackId").is_none());
    }

    #[test]
    fn only_a_fresh_matching_spotify_queue() {
        let spotify = Spotify::default();
        let queue = serde_json::from_value(json!({
            "current":song("C"),"previous":[song("A"),song("B")],"next":[song("D"),song("E")]
        }))
        .unwrap();
        spotify.0.lock().unwrap().reply = Some((Instant::now(), queue));
        assert_eq!(spotify.read(&song("C")).unwrap()["next"][0]["title"], "D");
        assert!(spotify.read(&song("B")).is_none());
        let mut other = song("C");
        other["artist"] = json!("other");
        assert!(spotify.read(&other).is_none());
        other = song("C");
        other["source"] = json!("chrome.exe");
        assert!(spotify.read(&other).is_none());
        spotify.0.lock().unwrap().reply.as_mut().unwrap().0 -= Duration::from_secs(5);
        assert!(spotify.read(&song("C")).is_none());
    }
}
