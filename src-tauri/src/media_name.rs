use serde::Deserialize;

#[derive(Clone, Deserialize)]
pub struct MediaContext {
    pub kind: String,
    pub id: Option<i64>,
    pub title: Option<String>,
}

fn short_name(value: &str) -> String {
    let mut result = String::new();
    let mut separator = false;
    for ch in value.chars() {
        if ch.is_alphanumeric() || ch == '_' || ch == '-' {
            if separator && !result.is_empty() && !result.ends_with('-') {
                result.push('-');
            }
            separator = false;
            if result.chars().count() >= 20 || result.len() + ch.len_utf8() > 60 {
                break;
            }
            result.push(ch);
        } else {
            separator = true;
        }
    }
    result.trim_matches(['-', '_']).to_string()
}

pub fn filename(context: Option<&MediaContext>, fallback: &str, ext: &str) -> String {
    let now = chrono::Local::now().format("%Y%m%d-%H%M%S-%6f");
    let mut parts = vec![now.to_string()];
    if let Some(context) = context {
        let kind = match context.kind.as_str() {
            "article" => "文章",
            "material" => "素材",
            _ => "",
        };
        if !kind.is_empty() {
            let id = context
                .id
                .filter(|id| *id > 0)
                .map(|id| id.to_string())
                .unwrap_or_default();
            parts.push(format!("{kind}{id}"));
        }
    }
    let label = context
        .and_then(|c| c.title.as_deref())
        .map(short_name)
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| short_name(fallback));
    if !label.is_empty() {
        parts.push(label);
    }
    format!("{}.{}", parts.join("-"), ext)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn filenames_have_context_and_safe_short_labels() {
        let context = MediaContext {
            kind: "article".into(),
            id: Some(42),
            title: Some("../AI：生成/一张很长很长很长很长很长的图片？".into()),
        };
        let name = filename(Some(&context), "图片", "jpg");
        assert!(name.contains("-文章42-AI-生成-"));
        assert!(name.ends_with(".jpg"));
        assert!(!name.contains('/'));
        assert!(!name.contains('：'));
        assert!(name.len() < 120);
        assert!(filename(None, "original image", "png").ends_with("-original-image.png"));
    }
}
