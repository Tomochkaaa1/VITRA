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
    image: Option<String>,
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
            image: None,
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
    #[serde(skip_serializing)]
    current: Track,
    previous: Vec<Option<Track>>,
    next: Vec<Option<Track>>,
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
        if time.elapsed() > Duration::from_secs(3)
            || current.title.trim() != media["title"].as_str()?.trim()
            || (!first.is_empty()
                && !artist.is_empty()
                && !artist.split([',', ';', '&']).any(|s| s.trim() == first)
                && artist != first)
        {
            return None;
        }
        Some(json!(queue))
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
