use crate::{files::err, Result};
use serde::Serialize;
use serde_json::{json, Value};
use tauri::AppHandle;
use windows_sys::Win32::{
    Foundation::POINT,
    Graphics::Gdi::{EnumDisplayDevicesW, DISPLAY_DEVICEW},
    UI::WindowsAndMessaging::{GetCursorPos, EDD_GET_DEVICE_INTERFACE_NAME},
};

// The virtual desktop uses physical pixels. Settings use logical pixels
// relative to the chosen monitor, including those above or left of (0,0).
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Display {
    id: String,
    number: usize,
    x: i32,
    y: i32,
    width: i32,
    height: i32,
    scale: f64,
    left: i32,
    top: i32,
    right: i32,
    bottom: i32,
}

fn device_id(name: &str) -> String {
    // The monitor interface path can survive reassignment of DISPLAY1/2.
    let wide: Vec<_> = name.encode_utf16().chain([0]).collect();
    let mut device = DISPLAY_DEVICEW::default();
    device.cb = std::mem::size_of::<DISPLAY_DEVICEW>() as u32;
    if unsafe { EnumDisplayDevicesW(wide.as_ptr(), 0, &mut device, EDD_GET_DEVICE_INTERFACE_NAME) }
        != 0
    {
        let n = device
            .DeviceID
            .iter()
            .position(|v| *v == 0)
            .unwrap_or(device.DeviceID.len());
        if n > 0 {
            return String::from_utf16_lossy(&device.DeviceID[..n]);
        }
    }
    name.into()
}

pub fn detect(app: &AppHandle) -> Result<Vec<Display>> {
    let mut displays = Vec::new();
    for (i, m) in app.available_monitors().map_err(err)?.iter().enumerate() {
        let (p, s, work) = (m.position(), m.size(), m.work_area());
        if work.size.width == 0 || work.size.height == 0 || s.width == 0 || s.height == 0 {
            return Err("Нет данных о размере экрана".into());
        }
        let name = m
            .name()
            .cloned()
            .unwrap_or_else(|| format!("monitor-{}", i + 1));
        let number = name
            .trim_start_matches(r"\\.\DISPLAY")
            .parse()
            .unwrap_or(i + 1);
        let left = work.position.x - p.x;
        let top = work.position.y - p.y;
        displays.push(Display {
            id: device_id(&name),
            number,
            x: p.x,
            y: p.y,
            width: s.width as i32,
            height: s.height as i32,
            scale: m.scale_factor(),
            left,
            top,
            right: left + work.size.width as i32,
            bottom: top + work.size.height as i32,
        });
    }
    displays.sort_by_key(|m| (m.x != 0 || m.y != 0, m.number));
    if displays.is_empty() {
        return Err("Нет доступных экранов".into());
    }
    Ok(displays)
}

pub fn selected<'a>(screens: &'a [Display], prefs: &Value) -> &'a Display {
    screens
        .iter()
        .find(|m| prefs["monitor"] == m.id)
        .unwrap_or(&screens[0])
}

impl Display {
    pub fn placement(&self, prefs: &Value) -> (i32, i32, i32, i32) {
        let px = |k: &str| (prefs[k].as_f64().unwrap_or_default() * self.scale).round() as i32;
        let w = px("w").max(100).min(self.right - self.left);
        let h = px("h").max(70).min(self.bottom - self.top);
        let x = if prefs["centerX"] == true {
            (self.width - w + 1) / 2
        } else {
            px("x")
        };
        (
            self.x + x.clamp(self.left, self.right - w),
            self.y + px("y").clamp(self.top, self.bottom - h),
            w,
            h,
        )
    }

    fn contains(&self, x: i32, y: i32) -> bool {
        x >= self.x && x < self.x + self.width && y >= self.y && y < self.y + self.height
    }
}

pub fn cursor() -> Result<(i32, i32)> {
    let mut pt = POINT::default();
    if unsafe { GetCursorPos(&mut pt) } == 0 {
        return Err(std::io::Error::last_os_error().to_string());
    }
    Ok((pt.x, pt.y))
}

// WebView screenX/Y can change units across DPI boundaries. Use a native
// cursor position and a grab point relative to the original widget.
pub fn dragged(
    screens: &[Display],
    prefs: &Value,
    (cx, cy): (i32, i32),
    grab: [f64; 2],
    resize: bool,
) -> Value {
    let source = selected(screens, prefs);
    let target = if resize {
        source
    } else {
        screens
            .iter()
            .find(|m| m.contains(cx, cy))
            .unwrap_or(source)
    };
    let (left, top, width, height) = source.placement(prefs);
    let centered = prefs["centerX"] == true;
    let (mut w, mut h) = (width as f64 / source.scale, height as f64 / source.scale);
    let (x, y) = if resize {
        w += ((cx - left) as f64 / source.scale - grab[0] * w) * if centered { 2. } else { 1. };
        h += (cy - top) as f64 / source.scale - grab[1] * h;
        (
            (left - source.x) as f64 / source.scale,
            (top - source.y) as f64 / source.scale,
        )
    } else {
        (
            (cx - target.x) as f64 / target.scale - grab[0] * w,
            (cy - target.y) as f64 / target.scale - grab[1] * h,
        )
    };
    let logical = |v: i32| (v as f64 / target.scale).round();
    let mut rect = json!({
        "monitor":target.id, "centerX":centered, "x":x.round(), "y":y.round(),
        "w":w.round().max(164.).min(logical(target.right-target.left)),
        "h":h.round().max(94.).min(logical(target.bottom-target.top))
    });
    let (x, y, _, _) = target.placement(&rect);
    rect["x"] = json!(logical(x - target.x));
    rect["y"] = json!(logical(y - target.y));
    rect
}

#[cfg(test)]
mod tests {
    use super::*;
    fn screens() -> Vec<Display> {
        let main = Display {
            id: "main".into(),
            number: 1,
            x: 0,
            y: 0,
            width: 1920,
            height: 1080,
            scale: 1.,
            left: 0,
            top: 0,
            right: 1920,
            bottom: 1000,
        };
        let left = Display {
            id: "left".into(),
            number: 2,
            x: -2560,
            y: -360,
            width: 2560,
            height: 1440,
            scale: 1.5,
            left: 60,
            top: 0,
            right: 2560,
            bottom: 1440,
        };
        let above = Display {
            id: "above".into(),
            number: 3,
            x: 0,
            y: -1200,
            height: 1200,
            top: 50,
            bottom: 1200,
            scale: 1.25,
            ..main.clone()
        };
        vec![main, left, above]
    }

    #[test]
    fn legacy_and_disconnected() {
        let monitors = screens();
        let mut b = json!({"w":364,"h":158,"x":1556,"y":0});
        assert_eq!(selected(&monitors, &b).placement(&b), (1556, 0, 364, 158));
        b["monitor"] = json!("left");
        b["y"] = json!(750);
        let before = selected(&monitors, &b).placement(&b);
        assert_eq!(before, (-546, 765, 546, 237));
        assert_eq!(
            selected(&monitors[..1], &b).placement(&b),
            (1556, 750, 364, 158)
        );
        assert_eq!(selected(&monitors, &b).placement(&b), before);
    }

    #[test]
    fn cross_dpi_and_back() {
        let monitors = screens();
        let b = json!({"w":400,"h":200,"x":20,"y":100});
        let grab = [0.25, 0.5];
        let left = dragged(&monitors, &b, (-1810, 240), grab, false);
        assert_eq!(left["monitor"], "left");
        assert_eq!(
            selected(&monitors, &left).placement(&left),
            (-1960, 90, 600, 300)
        );
        let above = dragged(&monitors, &left, (425, -1000), grab, false);
        assert_eq!(above["monitor"], "above");
        assert_eq!(
            selected(&monitors, &above).placement(&above),
            (300, -1125, 500, 250)
        );
        let back = dragged(&monitors, &above, (120, 200), grab, false);
        assert_eq!(
            selected(&monitors, &back).placement(&back),
            (20, 100, 400, 200)
        );
    }

    #[test]
    fn clamp_and_center_on_destination() {
        let monitors = screens();
        let mut b = json!({"w":400,"h":200,"x":20,"y":100});
        let left = dragged(&monitors, &b, (-2559, 1079), [0.5, 0.5], false);
        assert_eq!(
            selected(&monitors, &left).placement(&left),
            (-2500, 780, 600, 300)
        );
        b["centerX"] = json!(true);
        let above = dragged(&monitors, &b, (1, -1199), [0.5, 0.5], false);
        assert_eq!(
            selected(&monitors, &above).placement(&above),
            (710, -1150, 500, 250)
        );
        let seam = dragged(&monitors, &b, (-1, 200), [0.5, 0.5], false);
        assert_eq!(selected(&monitors, &seam).placement(&seam).0, -1580);
    }

    #[test]
    fn resize_stays_on_its_screen() {
        let monitors = screens();
        let b = json!({"monitor":"left","w":400,"h":200,"x":1200,"y":100});
        let resized = dragged(&monitors, &b, (3, 450), [1., 1.], true);
        assert_eq!(resized["monitor"], "left");
        assert_eq!(resized["h"], 440.0);
        let smaller = dragged(&monitors, &b, (-1600, -300), [1., 1.], true);
        assert_eq!(smaller["w"], 164.0);
        assert_eq!(smaller["h"], 94.0);
    }
}
