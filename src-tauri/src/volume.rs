use crate::{files::err, Result};
use serde::{Deserialize, Serialize};
use std::{
    sync::{mpsc, Mutex},
    time::{Duration, Instant},
};
use windows::{
    core::Interface,
    Win32::{
        Media::Audio::{
            eRender, AudioSessionState, AudioSessionStateActive, AudioSessionStateExpired,
            IAudioSessionControl, IAudioSessionControl2, IAudioSessionManager2,
            IMMDeviceEnumerator, ISimpleAudioVolume, MMDeviceEnumerator, DEVICE_STATE_ACTIVE,
        },
        System::Com::{CoCreateInstance, CLSCTX_ALL},
    },
};
use windows_sys::Win32::{
    Foundation::CloseHandle,
    Storage::Packaging::Appx::GetApplicationUserModelId,
    System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION,
    },
};

#[derive(Clone, Copy, Deserialize, Serialize, Debug, PartialEq)]
pub struct Level {
    level: u8,
    muted: bool,
}

struct Request {
    source: String,
    target: Option<Level>,
    reply: mpsc::Sender<Result<Option<Level>>>,
}

// Keep Core Audio interfaces on the MTA thread that acquired them. The thread
// exits when the player stops polling. The next request starts a fresh one.
#[derive(Default)]
pub struct Mixer(Mutex<Option<mpsc::SyncSender<Request>>>);

impl Mixer {
    pub fn adjust(&self, source: String, target: Option<Level>) -> Result<Option<Level>> {
        let (reply, result) = mpsc::channel();
        let request = Request {
            source,
            target,
            reply,
        };
        let mut slot = self.0.lock().map_err(err)?;
        // A zero-capacity send can't lose a request at the idle timeout.
        let first = match slot.as_ref() {
            Some(worker) => worker.send(request).err().map(|closed| closed.0),
            None => Some(request),
        };
        if let Some(first) = first {
            let (tx, rx) = mpsc::sync_channel(0);
            std::thread::Builder::new()
                .name("vitra-volume".into())
                .spawn(move || run(first, rx))
                .map_err(err)?;
            *slot = Some(tx);
        }
        drop(slot);
        result.recv().map_err(err)?
    }
}

fn run(mut request: Request, rx: mpsc::Receiver<Request>) {
    use windows::Win32::System::WinRT::{RoInitialize, RoUninitialize, RO_INIT_MULTITHREADED};
    if let Err(e) = unsafe { RoInitialize(RO_INIT_MULTITHREADED) } {
        let _ = request.reply.send(Err(err(e)));
        return;
    }
    let mut route = Route::default();
    loop {
        let result = route.adjust(&request.source, request.target);
        let _ = request.reply.send(result);
        match rx.recv_timeout(Duration::from_secs(3)) {
            Ok(next) => request = next,
            Err(_) => break,
        }
    }
    drop(route);
    unsafe { RoUninitialize() };
}

fn matches_exe(source: &str, path: &str) -> bool {
    let exe = path.rsplit('\\').next().unwrap_or("").to_lowercase();
    let id = source.to_lowercase();
    if id.contains('\\') {
        return id == path.to_lowercase();
    }
    if exe == id || exe.strip_suffix(".exe") == Some(id.as_str()) {
        return true;
    }
    // Desktop applications can publish a stable shell ID instead of an executable.
    match exe.as_str() {
        "spotify.exe" => {
            id == "spotify.spotify" || id == "spotifyab.spotifymusic_zpdnekdrzrea0!spotify"
        }
        "chrome.exe" => id.starts_with("chrome."),
        "msedge.exe" => id == "microsoft.microsoftedge.stable" || id.starts_with("msedge."),
        "firefox.exe" => id.starts_with("firefox."),
        "яндекс музыка.exe" | "yandex music.exe" | "yandexmusic.exe" => matches!(
            id.as_str(),
            "ru.yandex.desktop.music"
                | "ru.yandex.music"
                | "yandexmusic"
                | "yandex music"
                | "яндекс музыка"
        ),
        _ => false,
    }
}

fn matches_process(source: &str, pid: u32) -> bool {
    if pid == 0 || source.is_empty() {
        return false;
    }
    unsafe {
        let process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if process.is_null() {
            return false;
        }
        let mut buf = [0u16; 1024];
        let mut n = buf.len() as u32;
        let packaged = GetApplicationUserModelId(process, &mut n, buf.as_mut_ptr()) == 0
            && n > 0
            && String::from_utf16_lossy(&buf[..n as usize - 1]).eq_ignore_ascii_case(source);
        n = buf.len() as u32;
        let matched = packaged
            || (QueryFullProcessImageNameW(process, 0, buf.as_mut_ptr(), &mut n) != 0
                && matches_exe(source, &String::from_utf16_lossy(&buf[..n as usize])));
        CloseHandle(process);
        matched
    }
}

struct Channel {
    control: IAudioSessionControl,
    volume: ISimpleAudioVolume,
    state: AudioSessionState,
}

// Check every output, including apps routed to headphones. Keep an inactive
// match only when there is no active session for this source.
fn sessions(source: &str) -> windows::core::Result<Vec<Channel>> {
    let mut active = Vec::new();
    let mut idle = Vec::new();
    unsafe {
        let devices: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
        let outputs = devices.EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE)?;
        for i in 0..outputs.GetCount()? {
            let Ok(list) = outputs
                .Item(i)
                .and_then(|d| d.Activate::<IAudioSessionManager2>(CLSCTX_ALL, None))
                .and_then(|m| m.GetSessionEnumerator())
            else {
                continue;
            };
            for j in 0..list.GetCount().unwrap_or(0) {
                let Ok(control) = list.GetSession(j) else {
                    continue;
                };
                let Ok(state) = control.GetState() else {
                    continue;
                };
                if state == AudioSessionStateExpired {
                    continue;
                }
                let Ok(pid) = control
                    .cast::<IAudioSessionControl2>()
                    .and_then(|c| c.GetProcessId())
                else {
                    continue;
                };
                if !matches_process(source, pid) {
                    continue;
                }
                if let Ok(volume) = control.cast::<ISimpleAudioVolume>() {
                    let channel = Channel {
                        control,
                        volume,
                        state,
                    };
                    if state == AudioSessionStateActive {
                        active.push(channel)
                    } else {
                        idle.push(channel)
                    }
                }
            }
        }
    }
    if active.is_empty() {
        idle.truncate(1);
        Ok(idle)
    } else {
        Ok(active)
    }
}

// Cache the route, never the level. Refresh on playback/device changes and
// periodically to discover additional outputs without scanning every frame.
#[derive(Default)]
struct Route {
    source: String,
    channels: Vec<Channel>,
    scanned: Option<Instant>,
}

impl Route {
    fn adjust(&mut self, source: &str, target: Option<Level>) -> Result<Option<Level>> {
        if self.source != source
            || self.channels.is_empty()
            || self
                .scanned
                .is_none_or(|t| t.elapsed() >= Duration::from_secs(1))
            || self
                .channels
                .iter()
                .any(|c| unsafe { c.control.GetState().ok() != Some(c.state) })
        {
            self.channels.clear();
            self.channels = sessions(source).map_err(err)?;
            self.source = source.to_owned();
            self.scanned = Some(Instant::now());
        }
        let result = apply(&self.channels, target);
        if result.is_err() {
            self.channels.clear();
        }
        result
    }
}

fn apply(channels: &[Channel], target: Option<Level>) -> Result<Option<Level>> {
    let Some(first) = channels.first() else {
        return Ok(None);
    };
    unsafe {
        if let Some(t) = target {
            for channel in channels {
                let context = std::ptr::null();
                channel
                    .volume
                    .SetMasterVolume(t.level.min(100) as f32 / 100., context)
                    .map_err(err)?;
                channel.volume.SetMute(t.muted, context).map_err(err)?;
            }
        }
        Ok(Some(Level {
            level: (first.volume.GetMasterVolume().map_err(err)? * 100.).round() as u8,
            muted: first.volume.GetMute().map_err(err)?.as_bool(),
        }))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    #[ignore = "Needs Windows audio. Uses only this test process's silent private session."]
    fn private_volume_round_trip() {
        use windows::Win32::{
            Media::Audio::eMultimedia,
            System::WinRT::{RoInitialize, RoUninitialize, RO_INIT_MULTITHREADED},
        };
        unsafe {
            RoInitialize(RO_INIT_MULTITHREADED).unwrap();
            {
                let enumerator: IMMDeviceEnumerator =
                    CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).unwrap();
                let device = enumerator
                    .GetDefaultAudioEndpoint(eRender, eMultimedia)
                    .unwrap();
                let manager: IAudioSessionManager2 = device.Activate(CLSCTX_ALL, None).unwrap();
                let id = windows::core::GUID::from_u128(0x651c8eb5_5882_4890_a9e1_e809d43deb84);
                let channel = manager.GetSimpleAudioVolume(Some(&id), 0).unwrap();
                let path = std::env::current_exe().unwrap();
                let source = path.to_str().unwrap();
                let mixer = Mixer::default();
                let original = mixer.adjust(source.into(), None).unwrap().unwrap();
                channel.SetMasterVolume(0.42, std::ptr::null()).unwrap();
                assert_eq!(
                    mixer.adjust(source.into(), None).unwrap().unwrap().level,
                    42
                );
                assert_eq!(
                    mixer.adjust("missing-test-app.exe".into(), None).unwrap(),
                    None
                );
                for target in [
                    Level {
                        level: 31,
                        muted: true,
                    },
                    Level {
                        level: 17,
                        muted: false,
                    },
                    original,
                ] {
                    assert_eq!(
                        mixer.adjust(source.into(), Some(target)).unwrap(),
                        Some(target)
                    );
                    assert_eq!(channel.GetMute().unwrap().as_bool(), target.muted);
                    assert_eq!(
                        (channel.GetMasterVolume().unwrap() * 100.).round() as u8,
                        target.level
                    );
                }
            }
            RoUninitialize();
        }
    }

    #[test]
    fn identify_player() {
        assert!(matches_exe("Spotify.exe", r"C:\Apps\Spotify.EXE"));
        assert!(matches_exe("Chrome", r"C:\Apps\chrome.exe"));
        assert!(matches_exe("ru.yandex.music", r"C:\Apps\Яндекс Музыка.exe"));
        for name in ["Яндекс Музыка.exe", "Yandex Music.exe", "YandexMusic.exe"] {
            assert!(matches_exe("ru.yandex.desktop.music", name));
        }
        let browser = r"C:\Program Files\Yandex\YandexBrowser\Application\browser.exe";
        assert!(!matches_exe("Yandex.Browser", "Яндекс Музыка.exe"));
        assert!(!matches_exe("ru.yandex.desktop.music", browser));
        assert!(!matches_exe(
            "ru.yandex.desktop.music",
            "YandexMusicHelper.exe"
        ));
        assert!(!matches_exe("Spotify", r"C:\Spotify\SpotifyHelper.exe"));
        assert!(!matches_exe("Spotify.exe", r"C:\Apps\chrome.exe"));
        assert!(!matches_exe(r"D:\Spotify.exe", r"C:\Apps\Spotify.exe"));
        assert!(!matches_process("Spotify", 0));
    }
}
