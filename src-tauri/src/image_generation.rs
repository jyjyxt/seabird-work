//! Image generation using the user's configured Codex provider, without exposing credentials to agents.
use base64::{engine::general_purpose::STANDARD, Engine};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{
    io::{Cursor, Read},
    path::{Path, PathBuf},
    time::Duration,
};
use tauri::Manager;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ImageRequest {
    pub prompt: String,
    pub article_id: Option<i64>,
    pub title: Option<String>,
    pub reference_image: Option<String>,
    pub output_directory: Option<String>,
}

struct Provider {
    base: reqwest::Url,
    key: String,
}

fn read_provider(home: &Path) -> Result<Provider, String> {
    let config = std::fs::read_to_string(home.join("config.toml"))
        .map_err(|_| "无法读取 Codex 配置，请先配置支持生图的服务".to_string())?;
    let config: toml::Value =
        toml::from_str(&config).map_err(|_| "Codex 配置格式不正确".to_string())?;
    let provider_name = config
        .get("model_provider")
        .and_then(toml::Value::as_str)
        .ok_or("Codex 未配置自定义模型服务")?;
    let provider = config
        .get("model_providers")
        .and_then(|v| v.get(provider_name))
        .ok_or("未找到 Codex 模型服务配置")?;
    let base = provider
        .get("base_url")
        .and_then(toml::Value::as_str)
        .ok_or("Codex 模型服务未配置地址")?;
    let mut base = reqwest::Url::parse(base).map_err(|_| "Codex 模型服务地址无效")?;
    if base.scheme() != "https"
        || base.host_str().is_none()
        || !base.username().is_empty()
        || base.password().is_some()
        || base.query().is_some()
        || base.fragment().is_some()
    {
        return Err("Codex 模型服务地址必须是安全的 HTTPS 地址".into());
    }
    let path = format!("{}/", base.path().trim_end_matches('/'));
    base.set_path(&path);
    let key = if let Some(env_key) = provider.get("env_key").and_then(toml::Value::as_str) {
        std::env::var(env_key)
            .ok()
            .filter(|value| !value.trim().is_empty())
            .ok_or("Codex 模型服务配置的凭据不可用")?
    } else if provider
        .get("requires_openai_auth")
        .and_then(toml::Value::as_bool)
        == Some(true)
    {
        let auth: Value = serde_json::from_slice(
            &std::fs::read(home.join("auth.json"))
                .map_err(|_| "无法读取 Codex 登录信息".to_string())?,
        )
        .map_err(|_| "Codex 登录信息格式不正确")?;
        auth.get("OPENAI_API_KEY")
            .and_then(Value::as_str)
            .filter(|s| !s.trim().is_empty())
            .ok_or("当前 Codex 登录没有可用于该服务的凭据")?
            .to_owned()
    } else {
        return Err("当前 Codex 服务没有配置可用的生图凭据".into());
    };
    Ok(Provider { base, key })
}

fn response_json(response: reqwest::blocking::Response) -> Result<Value, String> {
    let status = response.status();
    if !status.is_success() {
        return Err(match status.as_u16() {
            401 | 403 => "生图服务拒绝了当前凭据，请检查 Codex 服务配置".into(),
            429 => "生图服务暂时达到使用限制，请稍后重试".into(),
            _ => format!("生图服务请求失败（HTTP {}）", status.as_u16()),
        });
    }
    const MAX_RESPONSE: u64 = 45 * 1024 * 1024;
    if response.content_length().is_some_and(|n| n > MAX_RESPONSE) {
        return Err("生图服务返回的图片过大".into());
    }
    let mut bytes = Vec::new();
    response
        .take(MAX_RESPONSE + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| "读取生图服务结果失败")?;
    if bytes.len() as u64 > MAX_RESPONSE {
        return Err("生图服务返回的图片过大".into());
    }
    serde_json::from_slice(&bytes).map_err(|_| "生图服务返回的数据格式不正确".into())
}

fn select_model(value: &Value) -> Option<&str> {
    let models = value.get("data")?.as_array()?;
    // Prefer the models explicitly supported by the configured service. Do not silently downgrade to 1.5.
    ["gpt-image-2.5", "gpt-image-2"]
        .into_iter()
        .find(|candidate| {
            models
                .iter()
                .any(|m| m.get("id").and_then(Value::as_str) == Some(candidate))
        })
}

fn image_request(
    client: &reqwest::blocking::Client,
    provider: &Provider,
    model: &str,
    prompt: &str,
    reference: Option<Vec<u8>>,
) -> Result<reqwest::blocking::RequestBuilder, String> {
    if let Some(reference) = reference {
        let url = provider
            .base
            .join("images/edits")
            .map_err(|_| "Codex 模型服务地址无效")?;
        let image = reqwest::blocking::multipart::Part::bytes(reference)
            .file_name("reference.png")
            .mime_str("image/png")
            .map_err(|_| "无法读取参考图")?;
        let form = reqwest::blocking::multipart::Form::new()
            .text("model", model.to_owned())
            .text("prompt", prompt.to_owned())
            .text("size", "1536x1024")
            .text("n", "1")
            .part("image[]", image);
        Ok(client.post(url).bearer_auth(&provider.key).multipart(form))
    } else {
        let url = provider
            .base
            .join("images/generations")
            .map_err(|_| "Codex 模型服务地址无效")?;
        Ok(client
            .post(url)
            .bearer_auth(&provider.key)
            .json(&json!({"model": model, "prompt": prompt, "size":"1536x1024", "n":1})))
    }
}

fn request_image(
    provider: &Provider,
    prompt: &str,
    reference: Option<Vec<u8>>,
) -> Result<Vec<u8>, String> {
    let client = reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(240))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|_| "无法连接生图服务")?;
    let models_url = provider
        .base
        .join("models")
        .map_err(|_| "Codex 模型服务地址无效")?;
    let models = response_json(
        client
            .get(models_url)
            .bearer_auth(&provider.key)
            .send()
            .map_err(|_| "无法连接生图服务，请检查网络和服务地址")?,
    )?;
    let model = select_model(&models).ok_or("当前 Codex 服务未提供支持的生图模型")?;
    let result = response_json(
        image_request(&client, provider, model, prompt, reference)?
            .send()
            .map_err(|_| "生图请求失败，请检查网络后重试")?,
    )?;
    let encoded = result
        .get("data")
        .and_then(Value::as_array)
        .and_then(|v| v.first())
        .and_then(|v| v.get("b64_json"))
        .and_then(Value::as_str)
        .ok_or("生图服务没有返回图片")?;
    let bytes = STANDARD
        .decode(encoded)
        .map_err(|_| "生图服务返回的图片无法读取")?;
    if !bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        return Err("生图服务返回的图片格式不是 PNG".into());
    }
    Ok(bytes)
}

pub fn generate(
    workspace: &str,
    request: &ImageRequest,
) -> Result<crate::content::MediaFile, String> {
    let prompt = &request.prompt;
    let prompt = prompt.trim();
    if prompt.is_empty() || prompt.len() > 50_000 {
        return Err("图片描述不能为空或超过长度限制".into());
    }
    let root = crate::workspace::root(workspace)?;
    let directory = request.output_directory.as_ref().map(PathBuf::from);
    if directory
        .as_deref()
        .is_some_and(|dir| !crate::cover_reference::valid_directory(dir))
    {
        return Err("封面临时目录无效".into());
    }
    let reference = if let Some(path) = &request.reference_image {
        let directory = directory.as_ref().ok_or("使用参考图需要指定封面临时目录")?;
        if Path::new(path) != directory.join("reference.png") {
            return Err("参考图路径无效".into());
        }
        let mut bytes = Vec::new();
        std::fs::File::open(path)
            .map_err(|_| "无法读取参考图")?
            .take(25 * 1024 * 1024 + 1)
            .read_to_end(&mut bytes)
            .map_err(|_| "无法读取参考图")?;
        if bytes.len() > 25 * 1024 * 1024 || !bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
            return Err("参考图无效或超过 25 MB".into());
        }
        Some(bytes)
    } else {
        None
    };
    let home = std::env::var_os("CODEX_HOME")
        .map(PathBuf::from)
        .or_else(|| dirs::home_dir().map(|h| h.join(".codex")))
        .ok_or("无法找到 Codex 配置目录")?;
    let provider = read_provider(&home)?;
    let bytes = request_image(&provider, prompt, reference)?;
    if let Some(directory) = directory {
        let path = directory.join("generated.png");
        let mut file = std::fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&path)
            .map_err(|_| "无法保存生成的图片")?;
        use std::io::Write;
        if file.write_all(&bytes).is_err() {
            drop(file);
            let _ = std::fs::remove_file(&path);
            return Err("无法保存生成的图片".into());
        }
        return Ok(crate::content::MediaFile {
            path: path.to_string_lossy().into_owned(),
            name: "generated.png".into(),
            kind: "image".into(),
        });
    }
    let context = crate::media_name::MediaContext {
        kind: "article".into(),
        id: request.article_id,
        title: request.title.clone(),
    };
    let context = (request.article_id.is_some() || request.title.is_some()).then_some(&context);
    save_compressed(&root, &bytes, context).map(|(media, _)| media)
}

// Decode before creating the destination so an invalid image never leaves a partial original.
fn decode_image(bytes: &[u8]) -> Result<image::DynamicImage, String> {
    use image::{ImageReader, Limits};
    let mut reader = ImageReader::new(Cursor::new(bytes))
        .with_guessed_format()
        .map_err(|_| "无法识别生成的图片格式")?;
    let mut limits = Limits::default();
    limits.max_image_width = Some(16384);
    limits.max_image_height = Some(16384);
    limits.max_alloc = Some(256 * 1024 * 1024);
    reader.limits(limits);
    reader.decode().map_err(|_| "无法读取生成的图片".into())
}

fn compress(bytes: &[u8]) -> Result<(Vec<u8>, &'static str), String> {
    use image::ImageEncoder;
    let image = decode_image(bytes)?;
    let mut output = Vec::new();
    if image.color().has_alpha() && image.to_rgba8().pixels().any(|p| p.0[3] != 255) {
        let rgba = image.to_rgba8();
        image::codecs::webp::WebPEncoder::new_lossless(&mut output)
            .write_image(
                rgba.as_raw(),
                rgba.width(),
                rgba.height(),
                image::ExtendedColorType::Rgba8,
            )
            .map_err(|_| "压缩生成的图片失败")?;
        Ok((output, "webp"))
    } else {
        let rgb = image.to_rgb8();
        image::codecs::jpeg::JpegEncoder::new_with_quality(&mut output, 82)
            .encode_image(&rgb)
            .map_err(|_| "压缩生成的图片失败")?;
        Ok((output, "jpg"))
    }
}

fn compress_screenshot(bytes: &[u8]) -> Result<Vec<u8>, String> {
    use image::{
        codecs::png::{CompressionType, FilterType, PngEncoder},
        ImageEncoder,
    };
    let image = decode_image(bytes)?;
    let mut output = Vec::new();
    let encoder =
        PngEncoder::new_with_quality(&mut output, CompressionType::Best, FilterType::Adaptive);
    if image.color().has_alpha() {
        let rgba = image.to_rgba8();
        encoder.write_image(
            rgba.as_raw(),
            rgba.width(),
            rgba.height(),
            image::ExtendedColorType::Rgba8,
        )
    } else {
        let rgb = image.to_rgb8();
        encoder.write_image(
            rgb.as_raw(),
            rgb.width(),
            rgb.height(),
            image::ExtendedColorType::Rgb8,
        )
    }
    .map_err(|_| "压缩生成的图片失败")?;
    Ok(output)
}

fn save_compressed(
    root: &Path,
    bytes: &[u8],
    context: Option<&crate::media_name::MediaContext>,
) -> Result<(crate::content::MediaFile, PathBuf), String> {
    let (compressed, ext) = compress(bytes)?;
    save_encoded(root, &compressed, ext, context)
}

fn save_encoded(
    root: &Path,
    compressed: &[u8],
    ext: &str,
    context: Option<&crate::media_name::MediaContext>,
) -> Result<(crate::content::MediaFile, PathBuf), String> {
    let directory = root.join("seabird-media");
    std::fs::create_dir_all(&directory).map_err(|_| "无法创建素材目录")?;
    let directory = directory.canonicalize().map_err(|_| "无法打开素材目录")?;
    if directory.parent() != Some(root) {
        return Err("素材目录不能指向工作目录之外".into());
    }
    let filename = crate::media_name::filename(context, "图片", ext);
    let target = directory.join(&filename);
    let mut file = std::fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&target)
        .map_err(|_| "无法保存生成的图片")?;
    use std::io::Write;
    if file.write_all(compressed).is_err() {
        drop(file);
        let _ = std::fs::remove_file(&target);
        return Err("无法保存生成的图片".into());
    }
    Ok((
        crate::content::MediaFile {
            path: target.to_string_lossy().into_owned(),
            name: filename,
            kind: "image".into(),
        },
        directory,
    ))
}

#[tauri::command]
pub async fn content_import_pasted_article_image(
    app: tauri::AppHandle,
    root: String,
    encoded: String,
    context: Option<crate::media_name::MediaContext>,
) -> Result<crate::content::MediaFile, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let root = crate::workspace::root(&root)?;
        let bytes = decode_pasted_image(&encoded)?;
        let compressed = compress_screenshot(&bytes)?;
        let (media, dir) = save_encoded(&root, &compressed, "png", context.as_ref())?;
        app.asset_protocol_scope()
            .allow_directory(&dir, false)
            .map_err(|e| e.to_string())?;
        Ok(media)
    })
    .await
    .map_err(|e| format!("粘贴图片失败：{e}"))?
}

#[tauri::command]
pub async fn content_import_generated_image(
    app: tauri::AppHandle,
    root: String,
    path: String,
    context: Option<crate::media_name::MediaContext>,
) -> Result<crate::content::MediaFile, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let root = crate::workspace::root(&root)?;
        let file = std::fs::File::open(&path).map_err(|_| "无法读取生成的图片")?;
        const MAX_IMAGE: u64 = 45 * 1024 * 1024;
        let mut bytes = Vec::new();
        file.take(MAX_IMAGE + 1)
            .read_to_end(&mut bytes)
            .map_err(|_| "无法读取生成的图片")?;
        if bytes.len() as u64 > MAX_IMAGE {
            return Err("生成的图片过大".into());
        }
        let (media, dir) = save_compressed(&root, &bytes, context.as_ref())?;
        app.asset_protocol_scope()
            .allow_directory(&dir, false)
            .map_err(|e| e.to_string())?;
        Ok(media)
    })
    .await
    .map_err(|e| format!("导入生成的图片失败：{e}"))?
}

fn decode_pasted_image(encoded: &str) -> Result<Vec<u8>, String> {
    const MAX_IMAGE: usize = 45 * 1024 * 1024;
    if encoded.len() > MAX_IMAGE.div_ceil(3) * 4 {
        return Err("图片超过 45 MB".into());
    }
    let bytes = STANDARD.decode(encoded).map_err(|_| "无法读取粘贴的图片")?;
    if bytes.len() > MAX_IMAGE {
        return Err("图片超过 45 MB".into());
    }
    Ok(bytes)
}

fn download_cover(url: &str) -> Result<Vec<u8>, String> {
    let url = reqwest::Url::parse(url.trim()).map_err(|_| "链接格式不正确")?;
    if !matches!(url.scheme(), "http" | "https") {
        return Err("请使用 http 或 https 链接".into());
    }
    let client = reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(30))
        .redirect(reqwest::redirect::Policy::limited(5))
        .build()
        .map_err(|_| "无法下载图片，请检查链接后重试")?;
    let response = client
        .get(url)
        .send()
        .map_err(|_| "无法下载图片，请检查链接后重试")?
        .error_for_status()
        .map_err(|_| "无法下载图片，请检查链接后重试")?;
    const MAX_IMAGE: u64 = 45 * 1024 * 1024;
    let mut bytes = Vec::new();
    response
        .take(MAX_IMAGE + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| "无法下载图片，请检查链接后重试")?;
    if bytes.len() as u64 > MAX_IMAGE {
        return Err("图片超过 45 MB".into());
    }
    Ok(bytes)
}

#[tauri::command]
pub async fn content_import_cover_url(
    app: tauri::AppHandle,
    root: String,
    url: String,
    context: Option<crate::media_name::MediaContext>,
) -> Result<crate::content::MediaFile, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let root = crate::workspace::root(&root)?;
        let bytes = download_cover(&url)?;
        let (media, dir) = save_compressed(&root, &bytes, context.as_ref())?;
        app.asset_protocol_scope()
            .allow_directory(&dir, false)
            .map_err(|e| e.to_string())?;
        Ok(media)
    })
    .await
    .map_err(|e| format!("导入图片失败：{e}"))?
}

#[tauri::command]
pub async fn content_import_pasted_image(
    app: tauri::AppHandle,
    root: String,
    encoded: String,
    context: Option<crate::media_name::MediaContext>,
) -> Result<crate::content::MediaFile, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let root = crate::workspace::root(&root)?;
        let bytes = decode_pasted_image(&encoded)?;
        let (media, dir) = save_compressed(&root, &bytes, context.as_ref())?;
        app.asset_protocol_scope()
            .allow_directory(&dir, false)
            .map_err(|e| e.to_string())?;
        Ok(media)
    })
    .await
    .map_err(|e| format!("粘贴图片失败：{e}"))?
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn cover_url_downloads_an_image_and_rejects_invalid_links() {
        use std::io::Write;
        assert!(download_cover("file:///tmp/image.png").is_err());
        assert!(download_cover("not a url").is_err());
        let mut png = Cursor::new(Vec::new());
        image::DynamicImage::new_rgb8(2, 2)
            .write_to(&mut png, image::ImageFormat::Png)
            .unwrap();
        let bytes = png.into_inner();
        let expected = bytes.clone();
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let address = listener.local_addr().unwrap();
        let server = std::thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            let mut request = [0; 2048];
            let _ = stream.read(&mut request).unwrap();
            write!(
                stream,
                "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                bytes.len()
            )
            .unwrap();
            stream.write_all(&bytes).unwrap();
        });
        let downloaded = download_cover(&format!("http://{address}/cover")).unwrap();
        server.join().unwrap();
        assert_eq!(downloaded, expected);
        assert_eq!(compress(&downloaded).unwrap().1, "jpg");
    }
    #[test]
    fn reference_uses_edits_endpoint_and_multipart() {
        let provider = Provider {
            base: reqwest::Url::parse("https://example.test/v1/").unwrap(),
            key: "test".into(),
        };
        let client = reqwest::blocking::Client::new();
        let request = image_request(
            &client,
            &provider,
            "gpt-image-2",
            "reference prompt",
            Some(vec![1, 2, 3]),
        )
        .unwrap()
        .build()
        .unwrap();
        assert_eq!(request.url().path(), "/v1/images/edits");
        assert!(request.headers()[reqwest::header::CONTENT_TYPE]
            .to_str()
            .unwrap()
            .starts_with("multipart/form-data;"));
        let plain = image_request(&client, &provider, "gpt-image-2", "prompt", None)
            .unwrap()
            .build()
            .unwrap();
        assert_eq!(plain.url().path(), "/v1/images/generations");
        assert_eq!(
            plain.headers()[reqwest::header::CONTENT_TYPE],
            "application/json"
        );
    }

    #[test]
    fn multipart_sends_reference_bytes_and_prompt() {
        use std::io::{Read, Write};
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let address = listener.local_addr().unwrap();
        let server = std::thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            stream
                .set_read_timeout(Some(Duration::from_secs(5)))
                .unwrap();
            let mut bytes = Vec::new();
            let mut buffer = [0; 4096];
            loop {
                let count = stream.read(&mut buffer).unwrap();
                assert_ne!(count, 0);
                bytes.extend_from_slice(&buffer[..count]);
                if let Some(header_end) = bytes.windows(4).position(|w| w == b"\r\n\r\n") {
                    let header = String::from_utf8_lossy(&bytes[..header_end]);
                    let length: usize = header
                        .lines()
                        .find_map(|line| {
                            line.to_ascii_lowercase()
                                .strip_prefix("content-length: ")
                                .and_then(|v| v.parse().ok())
                        })
                        .unwrap();
                    if bytes.len() >= header_end + 4 + length {
                        break;
                    }
                }
            }
            stream
                .write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\n{}")
                .unwrap();
            bytes
        });
        let provider = Provider {
            base: reqwest::Url::parse(&format!("http://{address}/v1/")).unwrap(),
            key: "test".into(),
        };
        let reference = b"reference-image-bytes".to_vec();
        let response = image_request(
            &reqwest::blocking::Client::new(),
            &provider,
            "gpt-image-2",
            "cover prompt",
            Some(reference.clone()),
        )
        .unwrap()
        .send()
        .unwrap();
        assert!(response.status().is_success());
        let sent = server.join().unwrap();
        assert!(sent.windows(reference.len()).any(|w| w == reference));
        assert!(sent
            .windows(b"cover prompt".len())
            .any(|w| w == b"cover prompt"));
        assert!(sent
            .windows(b"name=\"image[]\"".len())
            .any(|w| w == b"name=\"image[]\""));
    }
    #[test]
    fn compresses_generated_images_and_preserves_transparency() {
        use image::{DynamicImage, ImageFormat, Rgb, RgbImage, Rgba, RgbaImage};
        let image = RgbImage::from_fn(512, 512, |x, y| {
            Rgb([(x % 256) as u8, (y % 256) as u8, ((x + y) % 256) as u8])
        });
        let mut png = Cursor::new(Vec::new());
        DynamicImage::ImageRgb8(image)
            .write_to(&mut png, ImageFormat::Png)
            .unwrap();
        let (jpeg, ext) = compress(png.get_ref()).unwrap();
        assert_eq!(ext, "jpg");
        assert!(jpeg.len() < png.get_ref().len());
        assert_eq!(image::load_from_memory(&jpeg).unwrap().width(), 512);

        let image = RgbaImage::from_pixel(10, 10, Rgba([10, 20, 30, 80]));
        let mut png = Cursor::new(Vec::new());
        DynamicImage::ImageRgba8(image)
            .write_to(&mut png, ImageFormat::Png)
            .unwrap();
        let (webp, ext) = compress(png.get_ref()).unwrap();
        assert_eq!(ext, "webp");
        assert_eq!(
            image::load_from_memory(&webp)
                .unwrap()
                .to_rgba8()
                .get_pixel(0, 0)
                .0[3],
            80
        );
        assert!(compress(b"not an image").is_err());
    }

    #[test]
    fn pasted_screenshot_is_compressed_losslessly_and_named_for_article() {
        use image::{
            codecs::png::{CompressionType, FilterType, PngEncoder},
            ImageEncoder, Rgba, RgbaImage,
        };
        let original = RgbaImage::from_fn(128, 128, |x, y| {
            if (x / 8 + y / 8) % 2 == 0 {
                Rgba([0, 0, 0, 255])
            } else {
                Rgba([255, 255, 255, 180])
            }
        });
        let mut raw_png = Vec::new();
        PngEncoder::new_with_quality(
            &mut raw_png,
            CompressionType::Uncompressed,
            FilterType::NoFilter,
        )
        .write_image(original.as_raw(), 128, 128, image::ExtendedColorType::Rgba8)
        .unwrap();
        let compressed = compress_screenshot(&raw_png).unwrap();
        assert!(compressed.len() < raw_png.len());
        assert_eq!(
            image::load_from_memory(&compressed).unwrap().to_rgba8(),
            original
        );
        let root = std::env::temp_dir().join(format!(
            "seabird-screenshot-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        std::fs::create_dir_all(&root).unwrap();
        let root = root.canonicalize().unwrap();
        let context = crate::media_name::MediaContext {
            kind: "article".into(),
            id: Some(42),
            title: Some("测试文章".into()),
        };
        let (media, dir) = save_encoded(&root, &compressed, "png", Some(&context)).unwrap();
        assert!(media.name.contains("文章42-测试文章"));
        assert!(media.name.ends_with(".png"));
        assert_eq!(Path::new(&media.path).parent(), Some(dir.as_path()));
        assert_eq!(image::open(&media.path).unwrap().to_rgba8(), original);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn pasted_images_are_decoded_and_saved_compressed_with_article_name() {
        use image::{DynamicImage, ImageFormat, Rgb, RgbImage};
        let image = RgbImage::from_pixel(64, 64, Rgb([20, 60, 100]));
        let mut png = Cursor::new(Vec::new());
        DynamicImage::ImageRgb8(image)
            .write_to(&mut png, ImageFormat::Png)
            .unwrap();
        let bytes = decode_pasted_image(&STANDARD.encode(png.get_ref())).unwrap();
        assert!(decode_pasted_image("not base64!").is_err());
        assert!(decode_pasted_image(&"A".repeat(45 * 1024 * 1024 / 3 * 4 + 4)).is_err());
        let root = std::env::temp_dir().join(format!(
            "seabird-paste-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        std::fs::create_dir_all(&root).unwrap();
        let root = root.canonicalize().unwrap();
        let context = crate::media_name::MediaContext {
            kind: "article".into(),
            id: Some(42),
            title: Some("测试文章".into()),
        };
        let (media, dir) = save_compressed(&root, &bytes, Some(&context)).unwrap();
        assert!(media.name.contains("文章42-测试文章"));
        assert!(media.name.ends_with(".jpg"));
        assert_eq!(Path::new(&media.path).parent(), Some(dir.as_path()));
        assert_eq!(image::open(&media.path).unwrap().width(), 64);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn reads_provider_from_normal_toml_document() {
        let path =
            std::env::temp_dir().join(format!("seabird-image-config-{}", std::process::id()));
        std::fs::create_dir_all(&path).unwrap();
        std::fs::write(path.join("config.toml"), "model_provider = \"test\"\n[model_providers.test]\nbase_url = \"https://example.test/v1\"\nrequires_openai_auth = true\n").unwrap();
        std::fs::write(
            path.join("auth.json"),
            r#"{"OPENAI_API_KEY":"test-secret"}"#,
        )
        .unwrap();
        let provider = read_provider(&path).unwrap();
        assert_eq!(provider.base.as_str(), "https://example.test/v1/");
        assert_eq!(provider.key, "test-secret");
        std::fs::remove_dir_all(path).unwrap();
    }
    #[test]
    fn model_selection_uses_available_image_model_without_downgrade() {
        assert_eq!(
            select_model(&json!({"data":[{"id":"gpt-image-2"},{"id":"gpt-image-2.5"}]})),
            Some("gpt-image-2.5")
        );
        assert_eq!(
            select_model(&json!({"data":[{"id":"gpt-image-2"}]})),
            Some("gpt-image-2")
        );
        assert_eq!(
            select_model(&json!({"data":[{"id":"gpt-image-1.5"}]})),
            None
        );
    }
}
