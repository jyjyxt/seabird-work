use std::path::PathBuf;
use tauri::{Emitter, Manager, Url};

fn asset_path(url: &Url) -> Option<PathBuf> {
    let is_asset = (url.scheme() == "asset" && url.host_str() == Some("localhost"))
        || (matches!(url.scheme(), "http" | "https") && url.host_str() == Some("asset.localhost"));
    if !is_asset {
        return None;
    }
    let encoded = url.path().strip_prefix('/')?;
    let path = percent_encoding::percent_decode_str(encoded)
        .decode_utf8()
        .ok()?;
    Some(PathBuf::from(path.as_ref()))
}

pub fn open(app: &tauri::AppHandle, url: Url) {
    let target = if let Some(path) = asset_path(&url) {
        if !app.asset_protocol_scope().is_allowed(&path) || !path.is_file() {
            return;
        }
        match Url::from_file_path(path) {
            Ok(url) => (url, true),
            Err(_) => return,
        }
    } else if matches!(url.scheme(), "http" | "https") && url.host_str().is_some() {
        (url, false)
    } else {
        return;
    };
    let app = app.clone();
    std::thread::spawn(move || {
        let result = if target.1 {
            open_local_in_browser(&target.0)
        } else {
            crate::content::open_url(target.0.as_str())
        };
        if let Err(error) = result {
            eprintln!("{error}");
            let _ = app.emit("external-window-error", ());
        }
    });
}

#[cfg(target_os = "macos")]
fn open_local_in_browser(url: &Url) -> Result<(), String> {
    use std::ffi::{c_char, c_void, CStr};
    #[link(name = "CoreFoundation", kind = "framework")]
    extern "C" {
        fn CFStringCreateWithCString(
            allocator: *const c_void,
            value: *const c_char,
            encoding: u32,
        ) -> *const c_void;
        fn CFStringGetCString(
            value: *const c_void,
            buffer: *mut c_char,
            size: isize,
            encoding: u32,
        ) -> bool;
        fn CFRelease(value: *const c_void);
    }
    #[link(name = "CoreServices", kind = "framework")]
    extern "C" {
        fn LSCopyDefaultHandlerForURLScheme(scheme: *const c_void) -> *const c_void;
    }
    let browser = unsafe {
        let scheme = CFStringCreateWithCString(std::ptr::null(), c"https".as_ptr(), 0x08000100);
        if scheme.is_null() {
            return Err("无法打开图片".into());
        }
        let handler = LSCopyDefaultHandlerForURLScheme(scheme);
        CFRelease(scheme);
        if handler.is_null() {
            return Err("无法找到默认浏览器".into());
        }
        let mut buffer = [0 as c_char; 1024];
        let ok = CFStringGetCString(
            handler,
            buffer.as_mut_ptr(),
            buffer.len() as isize,
            0x08000100,
        );
        CFRelease(handler);
        if !ok {
            return Err("无法找到默认浏览器".into());
        }
        CStr::from_ptr(buffer.as_ptr())
            .to_string_lossy()
            .into_owned()
    };
    let status = std::process::Command::new("open")
        .args(["-b", &browser, url.as_str()])
        .status()
        .map_err(|e| e.to_string())?;
    if status.success() {
        Ok(())
    } else {
        Err("无法在浏览器中打开图片".into())
    }
}

#[cfg(target_os = "linux")]
fn open_local_in_browser(url: &Url) -> Result<(), String> {
    let output = std::process::Command::new("xdg-settings")
        .args(["get", "default-web-browser"])
        .output()
        .map_err(|e| e.to_string())?;
    let browser = String::from_utf8(output.stdout).map_err(|e| e.to_string())?;
    if !output.status.success() || browser.trim().is_empty() {
        return Err("无法找到默认浏览器".into());
    }
    let status = std::process::Command::new("gtk-launch")
        .args([browser.trim(), url.as_str()])
        .status()
        .map_err(|e| e.to_string())?;
    if status.success() {
        Ok(())
    } else {
        Err("无法在浏览器中打开图片".into())
    }
}

#[cfg(not(any(target_os = "macos", target_os = "linux")))]
fn open_local_in_browser(_url: &Url) -> Result<(), String> {
    Err("当前系统不支持在浏览器中打开本地图片".into())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn identifies_encoded_local_assets() {
        let url = Url::parse("asset://localhost/%2FUsers%2Fme%2Fimage%20one.png").unwrap();
        assert_eq!(
            asset_path(&url),
            Some(PathBuf::from("/Users/me/image one.png"))
        );
        assert!(asset_path(&Url::parse("https://example.com/image.png").unwrap()).is_none());
    }
}
