fn main() {
    // GNU windres requires an ASCII icon path on some Windows locales.
    let mut attrs = tauri_build::Attributes::new();
    if let Some(icon) = std::env::var_os("VITRA_BUILD_ICON") {
        attrs =
            attrs.windows_attributes(tauri_build::WindowsAttributes::new().window_icon_path(icon));
    }
    tauri_build::try_build(attrs).expect("Tauri build");
}
