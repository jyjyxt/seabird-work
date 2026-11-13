use serde::Deserialize;
use std::{
    fs,
    io::Write,
    path::{Path, PathBuf},
    process::Command,
};

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct DraftInput {
    blocks: Vec<DraftBlock>,
    cover: String,
}

#[derive(Deserialize)]
#[serde(tag = "type", content = "value")]
enum DraftBlock {
    #[serde(rename = "html")]
    Html(String),
    #[serde(rename = "image")]
    Image(String),
}

fn find_cloudl() -> Option<PathBuf> {
    #[cfg(windows)]
    let shell = ("cmd", vec!["/C", "where cloudl"]);
    #[cfg(not(windows))]
    let shell = (
        std::env::var("SHELL").unwrap_or_else(|_| "/bin/sh".into()),
        vec!["-lc", "command -v cloudl"],
    );
    if let Ok(output) = Command::new(shell.0).args(shell.1).output() {
        if output.status.success() {
            if let Some(path) = String::from_utf8_lossy(&output.stdout)
                .lines()
                .map(str::trim)
                .find(|v| Path::new(v).is_file())
            {
                return Some(PathBuf::from(path));
            }
        }
    }
    let mut candidates = std::env::var_os("PATH")
        .map(|v| std::env::split_paths(&v).collect::<Vec<_>>())
        .unwrap_or_default();
    if let Some(home) = dirs::home_dir() {
        candidates.extend([
            home.join(".local/bin"),
            home.join(".npm/bin"),
            home.join(".volta/bin"),
            home.join(".asdf/shims"),
            home.join("Library/pnpm"),
        ]);
        if let Ok(entries) = std::fs::read_dir(home.join(".nvm/versions/node")) {
            candidates.extend(entries.flatten().map(|entry| entry.path().join("bin")));
        }
    }
    if let Some(data) = dirs::data_dir() {
        candidates.push(data.join("npm"));
    }
    #[cfg(not(windows))]
    candidates.extend([
        PathBuf::from("/opt/homebrew/bin"),
        PathBuf::from("/usr/local/bin"),
    ]);
    let names = if cfg!(windows) {
        vec!["cloudl.exe", "cloudl.cmd", "cloudl"]
    } else {
        vec!["cloudl"]
    };
    candidates
        .into_iter()
        .flat_map(|dir| names.iter().map(move |name| dir.join(name)))
        .find(|path| path.is_file())
}

fn inside(root: &Path, value: &str, label: &str) -> Result<PathBuf, String> {
    let path = PathBuf::from(value);
    let path = path
        .canonicalize()
        .map_err(|_| format!("{label}不存在或无法读取"))?;
    if !path.starts_with(root) || !path.is_file() {
        return Err(format!("{label}必须位于当前工作目录中"));
    }
    Ok(path)
}

#[tauri::command]
pub async fn content_publish_wechat_draft(
    root: String,
    title: String,
    input: String,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let root = crate::workspace::root(&root)?;
        if title.trim().is_empty() {
            return Err("请输入文章标题".into());
        }
        let parsed: DraftInput =
            serde_json::from_str(&input).map_err(|_| "公众号文章数据无效".to_string())?;
        if parsed.blocks.is_empty() {
            return Err("文章没有可发布的内容".into());
        }
        let cover = inside(&root, &parsed.cover, "封面")?;
        let mut blocks = Vec::with_capacity(parsed.blocks.len());
        for block in parsed.blocks {
            match block {
                DraftBlock::Html(html) => {
                    if html.len() > 2_000_000 || html.contains("<script") {
                        return Err("文章内容包含不支持的 HTML".into());
                    }
                    blocks.push(serde_json::json!({"type":"html", "value":html}));
                }
                DraftBlock::Image(path) => {
                    let value = match tauri::Url::parse(&path) {
                        Ok(url) if matches!(url.scheme(), "http" | "https") => path,
                        _ => inside(&root, &path, "文章插图")?
                            .to_string_lossy()
                            .into_owned(),
                    };
                    blocks.push(serde_json::json!({"type":"image", "value":value}));
                }
            }
        }
        let payload = serde_json::json!({"blocks": blocks, "cover": cover});
        let temp = std::env::temp_dir().join(format!(
            "seabird-wechat-draft-{}-{}.json",
            std::process::id(),
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or_default()
        ));
        let mut file = fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&temp)
            .map_err(|_| "无法创建公众号临时文件")?;
        if file
            .write_all(serde_json::to_string(&payload).unwrap().as_bytes())
            .is_err()
        {
            drop(file);
            let _ = fs::remove_file(&temp);
            return Err("无法写入公众号临时文件".into());
        }
        drop(file);
        let result = (|| {
            let cloudl =
                find_cloudl().ok_or_else(|| "未找到 cloudl，请先安装 cloudl 后重试".to_string())?;
            let output = Command::new(cloudl)
                .args([
                    "weixin",
                    "create-draft",
                    "--title",
                    title.trim(),
                    "--input",
                    temp.to_string_lossy().as_ref(),
                    "--format",
                    "json",
                    "--window",
                    "foreground",
                    "--site-session",
                    "ephemeral",
                ])
                .output()
                .map_err(|e| format!("无法启动 cloudl：{e}"))?;
            if !output.status.success() {
                let detail = String::from_utf8_lossy(&output.stderr)
                    .trim()
                    .chars()
                    .take(1000)
                    .collect::<String>();
                return Err(if detail.is_empty() {
                    "cloudl 创建公众号草稿失败".into()
                } else {
                    format!("cloudl 创建公众号草稿失败：{detail}")
                });
            }
            let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
            if stdout.is_empty() {
                return Err("cloudl 没有返回草稿结果".into());
            }
            Ok(stdout)
        })();
        let _ = fs::remove_file(&temp);
        result
    })
    .await
    .map_err(|e| format!("公众号草稿任务失败：{e}"))?
}
