use image::{imageops, DynamicImage, ImageFormat, ImageReader, Limits, Rgba, RgbaImage};
use serde::Serialize;
use std::{
    io::{Cursor, Read},
    path::{Path, PathBuf},
    time::Duration,
};

const MAX_IMAGE: u64 = 25 * 1024 * 1024;
const MAX_IMAGES: usize = 64;
const PREFIX: &str = "seabird-cover-reference-";

pub fn valid_directory(directory: &Path) -> bool {
    directory.parent() == Some(std::env::temp_dir().as_path())
        && directory
            .file_name()
            .and_then(|v| v.to_str())
            .is_some_and(|v| v.starts_with(PREFIX))
        && std::fs::symlink_metadata(directory)
            .is_ok_and(|m| m.is_dir() && !m.file_type().is_symlink())
}

#[derive(Serialize)]
pub struct CoverReference {
    directory: String,
    reference: Option<String>,
}

fn read_image(
    root: &Path,
    source: &str,
    client: &reqwest::blocking::Client,
) -> Result<DynamicImage, String> {
    let read_error = || format!("无法读取文章配图：{source}");
    let reader: Box<dyn Read> = match reqwest::Url::parse(source) {
        Ok(url) if matches!(url.scheme(), "http" | "https") => {
            let response = client.get(url).send().map_err(|_| read_error())?;
            if !response.status().is_success() {
                return Err(read_error());
            }
            Box::new(response)
        }
        Ok(url) if url.scheme() == "file" => {
            let path = url
                .to_file_path()
                .map_err(|_| read_error())?
                .canonicalize()
                .map_err(|_| read_error())?;
            if !path.starts_with(root) {
                return Err(format!("文章配图不在工作目录中：{source}"));
            }
            Box::new(std::fs::File::open(path).map_err(|_| read_error())?)
        }
        Err(_) if !source.starts_with("//") && !source.contains(':') && !source.contains('\\') => {
            let decoded = percent_encoding::percent_decode_str(source)
                .decode_utf8()
                .map_err(|_| read_error())?;
            let path = root
                .join(decoded.as_ref())
                .canonicalize()
                .map_err(|_| read_error())?;
            if !path.starts_with(root) {
                return Err(format!("文章配图不在工作目录中：{source}"));
            }
            Box::new(std::fs::File::open(path).map_err(|_| read_error())?)
        }
        _ => return Err(read_error()),
    };
    let mut bytes = Vec::new();
    reader
        .take(MAX_IMAGE + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| read_error())?;
    if bytes.len() as u64 > MAX_IMAGE {
        return Err(format!("文章配图超过 25 MB：{source}"));
    }
    let mut reader = ImageReader::new(Cursor::new(bytes))
        .with_guessed_format()
        .map_err(|_| read_error())?;
    let mut limits = Limits::default();
    limits.max_image_width = Some(16384);
    limits.max_image_height = Some(16384);
    limits.max_alloc = Some(256 * 1024 * 1024);
    reader.limits(limits);
    reader.decode().map_err(|_| read_error())
}

fn collage(root: &Path, sources: &[String]) -> Result<RgbaImage, String> {
    if sources.len() > MAX_IMAGES {
        return Err("文章配图超过 64 张，请减少配图后重试。".into());
    }
    let client = reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(30))
        .redirect(reqwest::redirect::Policy::limited(5))
        .build()
        .map_err(|_| "无法读取文章配图")?;
    let columns = (sources.len() as f64).sqrt().ceil() as u32;
    let rows = (sources.len() as u32).div_ceil(columns);
    let cell = 1536 / columns.max(rows);
    let mut canvas = RgbaImage::from_pixel(columns * cell, rows * cell, Rgba([255, 255, 255, 255]));
    for (index, source) in sources.iter().enumerate() {
        let image = read_image(root, source, &client)?
            .thumbnail(cell, cell)
            .to_rgba8();
        let x = (index as u32 % columns) * cell + (cell - image.width()) / 2;
        let y = (index as u32 / columns) * cell + (cell - image.height()) / 2;
        imageops::overlay(&mut canvas, &image, x.into(), y.into());
    }
    Ok(canvas)
}

fn prepare(root: &str, sources: &[String]) -> Result<CoverReference, String> {
    let root = crate::workspace::root(root)?;
    let image = if sources.is_empty() {
        None
    } else {
        Some(collage(&root, sources)?)
    };
    let temp = std::env::temp_dir();
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_err(|_| "无法创建临时目录")?
        .as_nanos();
    let directory = temp.join(format!("{PREFIX}{}-{stamp}", std::process::id()));
    std::fs::create_dir(&directory).map_err(|_| "无法创建临时目录")?;
    let reference = if let Some(image) = image {
        let path = directory.join("reference.png");
        if image.save_with_format(&path, ImageFormat::Png).is_err() {
            let _ = std::fs::remove_dir_all(&directory);
            return Err("无法保存文章配图拼图".into());
        }
        Some(path.to_string_lossy().into_owned())
    } else {
        None
    };
    Ok(CoverReference {
        directory: directory.to_string_lossy().into_owned(),
        reference,
    })
}

#[tauri::command]
pub async fn prepare_cover_reference(
    root: String,
    sources: Vec<String>,
) -> Result<CoverReference, String> {
    tauri::async_runtime::spawn_blocking(move || prepare(&root, &sources))
        .await
        .map_err(|_| "无法准备文章配图".to_string())?
}

#[tauri::command]
pub fn remove_cover_reference(directory: String) -> Result<(), String> {
    let path = PathBuf::from(directory);
    if !valid_directory(&path) {
        return Err("临时目录无效".into());
    }
    match std::fs::remove_dir_all(path) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(_) => Err("无法清理封面临时文件".into()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn combines_article_images_and_cleans_up() {
        let dir =
            std::env::temp_dir().join(format!("seabird-reference-test-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let dir = dir.canonicalize().unwrap();
        let red = dir.join("red image.png");
        let blue = dir.join("blue.png");
        RgbaImage::from_pixel(10, 10, Rgba([255, 0, 0, 255]))
            .save(&red)
            .unwrap();
        RgbaImage::from_pixel(10, 10, Rgba([0, 0, 255, 255]))
            .save(&blue)
            .unwrap();
        let sources = vec![
            reqwest::Url::from_file_path(red).unwrap().to_string(),
            "blue.png".into(),
        ];
        let result = prepare(dir.to_str().unwrap(), &sources).unwrap();
        let image = image::open(result.reference.unwrap()).unwrap().to_rgba8();
        assert_eq!(image.dimensions(), (1536, 768));
        assert_eq!(*image.get_pixel(100, 100), Rgba([255, 0, 0, 255]));
        assert_eq!(*image.get_pixel(900, 100), Rgba([0, 0, 255, 255]));
        remove_cover_reference(result.directory.clone()).unwrap();
        assert!(!Path::new(&result.directory).exists());
        assert!(collage(&dir, &["missing.png".into()]).is_err());
        assert!(collage(&dir, &vec!["blue.png".into(); MAX_IMAGES + 1]).is_err());
        std::fs::remove_dir_all(dir).unwrap();
    }
}
