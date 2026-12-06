//! Declarative local agent registry, executable resolution, and command preparation.
//! Modeled after OpenDesign's data-driven `RuntimeAgentDef` architecture so adding a
//! new local CLI agent only requires declaring its metadata and transport strategy.
use std::{
    fs,
    path::{Path, PathBuf},
    process::Command,
    sync::atomic::{AtomicU64, Ordering},
};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TransportKind {
    /// Bidirectional JSON-RPC over stdio (`codex app-server --stdio`).
    CodexAppServer,
    /// Bidirectional Anthropic stream-json over stdio (`claude --print --input-format stream-json ...`).
    ClaudeStreamJson,
    /// Single-turn stdin prompt + JSONL event stream (`opencode run --format json`).
    OpenCodeJson,
    /// Single-turn NDJSON user frame on stdin + stream-json output (`agy --input-format stream-json --output-format stream-json --dangerously-skip-permissions`).
    AgyStreamJson,
    /// Prompt staged in a temporary file (`grok --prompt-file <path> --no-plan --always-approve`) + plain text stdout.
    GrokPromptFile,
    /// Single-turn stdin prompt + JSONL event stream (`gemini --output-format stream-json`).
    GeminiStreamJson,
}

#[derive(Debug, Clone, Copy)]
pub struct AgentDef {
    pub id: &'static str,
    pub name: &'static str,
    pub description: &'static str,
    pub mark: &'static str,
    pub color: &'static str,
    pub bin: &'static str,
    pub fallback_bins: &'static [&'static str],
    pub extra_home_dirs: &'static [&'static str],
    pub transport: TransportKind,
    pub supports_mcp: bool,
}

pub const DEFS: &[AgentDef] = &[
    AgentDef {
        id: "codex",
        name: "Codex",
        description: "OpenAI 的编程助手",
        mark: "✳",
        color: "mint",
        bin: "codex",
        fallback_bins: &[],
        extra_home_dirs: &[],
        transport: TransportKind::CodexAppServer,
        supports_mcp: true,
    },
    AgentDef {
        id: "claude",
        name: "Claude",
        description: "Anthropic 的编程助手",
        mark: "✦",
        color: "peach",
        bin: "claude",
        fallback_bins: &["openclaude"],
        extra_home_dirs: &[],
        transport: TransportKind::ClaudeStreamJson,
        supports_mcp: true,
    },
    AgentDef {
        id: "opencode",
        name: "OpenCode",
        description: "开源终端编程助手",
        mark: "◈",
        color: "sky",
        bin: "opencode",
        fallback_bins: &["opencode-cli"],
        extra_home_dirs: &[".opencode/bin"],
        transport: TransportKind::OpenCodeJson,
        supports_mcp: false,
    },
    AgentDef {
        id: "antigravity",
        name: "Antigravity",
        description: "Google Antigravity CLI",
        mark: "▲",
        color: "indigo",
        bin: "agy",
        fallback_bins: &["antigravity"],
        extra_home_dirs: &[".gemini/antigravity-cli/bin", ".antigravity/antigravity/bin"],
        transport: TransportKind::AgyStreamJson,
        supports_mcp: false,
    },
    AgentDef {
        id: "grok",
        name: "Grok",
        description: "xAI 命令行助手",
        mark: "✕",
        color: "slate",
        bin: "grok",
        fallback_bins: &[],
        extra_home_dirs: &[".grok/bin"],
        transport: TransportKind::GrokPromptFile,
        supports_mcp: false,
    },
    AgentDef {
        id: "gemini",
        name: "Gemini",
        description: "Google Gemini CLI",
        mark: "✧",
        color: "blue",
        bin: "gemini",
        fallback_bins: &[],
        extra_home_dirs: &[],
        transport: TransportKind::GeminiStreamJson,
        supports_mcp: false,
    },
];

pub fn all() -> &'static [AgentDef] {
    DEFS
}

pub fn get(id: &str) -> Option<&'static AgentDef> {
    DEFS.iter().find(|def| def.id == id)
}

/// Validates session identifiers before passing them as CLI arguments.
/// Rejects leading dashes (flag injection) and unexpected characters.
pub fn validate_session_id(session: &str) -> Result<(), String> {
    if session.is_empty()
        || session.len() > 128
        || !session
            .as_bytes()
            .first()
            .is_some_and(u8::is_ascii_alphanumeric)
        || !session
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
    {
        return Err("会话标识无效".into());
    }
    Ok(())
}

/// RAII temporary prompt file for CLIs that require `--prompt-file <path>` (e.g. Grok)
/// instead of reading piped stdin or large argv strings.
pub struct PromptFile {
    path: PathBuf,
}

impl PromptFile {
    pub fn write(prompt: &str) -> Result<Self, String> {
        static SEQ: AtomicU64 = AtomicU64::new(0);
        let n = SEQ.fetch_add(1, Ordering::Relaxed);
        let path = std::env::temp_dir().join(format!(
            "seabird-prompt-{}-{n}.txt",
            std::process::id()
        ));
        fs::write(&path, prompt.as_bytes()).map_err(|e| format!("无法写入临时任务文件：{e}"))?;
        Ok(Self { path })
    }

    pub fn path(&self) -> &Path {
        &self.path
    }
}

impl Drop for PromptFile {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.path);
    }
}

pub struct PreparedInteractive {
    pub def: &'static AgentDef,
    pub command: Command,
    pub prompt_file: Option<PromptFile>,
}

/// Apply cross-platform subprocess defaults (prevent flashing console windows on Windows).
pub fn apply_subprocess_defaults(cmd: &mut Command) {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    #[cfg(not(windows))]
    {
        let _ = cmd;
    }
}

/// Build an interactive/streaming command from the declarative `AgentDef` registry.
pub fn prepare_interactive(
    id: &str,
    prompt: &str,
    session: Option<&str>,
) -> Result<PreparedInteractive, String> {
    let def = get(id).ok_or_else(|| "不支持的 Agent".to_string())?;
    if let Some(s) = session {
        validate_session_id(s)?;
    }
    let executable = find_agent(id).ok_or_else(|| format!("未找到 {}，请先安装", def.name))?;
    build_interactive_command(def, &executable, prompt, session)
}

fn build_interactive_command(
    def: &'static AgentDef,
    executable: &str,
    prompt: &str,
    session: Option<&str>,
) -> Result<PreparedInteractive, String> {
    let mut cmd = Command::new(executable);
    apply_subprocess_defaults(&mut cmd);
    let mut prompt_file = None;

    match def.transport {
        TransportKind::CodexAppServer => {
            cmd.args(["app-server", "--stdio"]);
        }
        TransportKind::ClaudeStreamJson => {
            cmd.args([
                "--print",
                "--verbose",
                "--input-format",
                "stream-json",
                "--output-format",
                "stream-json",
                "--include-partial-messages",
                "--permission-prompt-tool",
                "stdio",
            ]);
            if let Some(session) = session {
                cmd.args(["--resume", session]);
            }
        }
        TransportKind::OpenCodeJson => {
            cmd.args(["run", "--format", "json"]);
            if let Some(session) = session {
                cmd.args(["-s", session]);
            }
        }
        TransportKind::AgyStreamJson => {
            cmd.args([
                "--input-format",
                "stream-json",
                "--output-format",
                "stream-json",
                "--dangerously-skip-permissions",
            ]);
        }
        TransportKind::GrokPromptFile => {
            let file = PromptFile::write(prompt)?;
            cmd.arg("--prompt-file")
                .arg(file.path())
                .args(["--no-plan", "--always-approve"]);
            prompt_file = Some(file);
        }
        TransportKind::GeminiStreamJson => {
            cmd.args(["--output-format", "stream-json"]);
            if let Some(session) = session {
                cmd.args(["--resume", session]);
            }
        }
    }

    Ok(PreparedInteractive {
        def,
        command: cmd,
        prompt_file,
    })
}

fn find_binary(bin: &str, extra_home_dirs: &[&str]) -> Option<String> {
    #[cfg(windows)]
    let output = {
        let mut cmd = Command::new("where");
        apply_subprocess_defaults(&mut cmd);
        cmd.arg(bin).output().ok()
    };
    #[cfg(not(windows))]
    let output = Command::new(std::env::var("SHELL").unwrap_or_else(|_| "/bin/sh".into()))
        .args(["-lc", &format!("command -v {bin}")])
        .output()
        .ok();

    if let Some(output) = output.filter(|output| output.status.success()) {
        if let Some(path) = String::from_utf8_lossy(&output.stdout)
            .lines()
            .map(str::trim)
            .find(|line| Path::new(line).is_file())
        {
            return Some(path.to_string());
        }
    }

    let names: Vec<String> = if cfg!(windows) {
        vec![format!("{bin}.exe"), format!("{bin}.cmd"), bin.to_string()]
    } else {
        vec![bin.to_string()]
    };

    let mut candidates = std::env::var_os("PATH")
        .map(|value| std::env::split_paths(&value).collect::<Vec<_>>())
        .unwrap_or_default();
    if let Some(home) = dirs::home_dir() {
        for rel in extra_home_dirs {
            candidates.push(home.join(rel));
        }
        candidates.extend([
            home.join(".local/bin"),
            home.join(".cargo/bin"),
            home.join(".npm-global/bin"),
        ]);
    }
    #[cfg(not(windows))]
    candidates.extend([
        PathBuf::from("/opt/homebrew/bin"),
        PathBuf::from("/usr/local/bin"),
    ]);

    for candidate in candidates {
        for name in &names {
            let path = candidate.join(name);
            if path.is_file() {
                return Some(path.to_string_lossy().into_owned());
            }
        }
    }
    None
}

pub fn find_agent(id: &str) -> Option<String> {
    let def = get(id)?;
    for bin in std::iter::once(&def.bin).chain(def.fallback_bins.iter()) {
        if let Some(path) = find_binary(bin, def.extra_home_dirs) {
            return Some(path);
        }
    }
    crate::setup::saved_agent(id)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn registry_ids_are_unique_and_lookup_works() {
        let mut seen = std::collections::HashSet::new();
        for def in all() {
            assert!(seen.insert(def.id), "duplicate agent id: {}", def.id);
            assert_eq!(get(def.id).map(|d| d.id), Some(def.id));
        }
        assert!(get("unknown-agent").is_none());
    }

    #[test]
    fn session_validation_allows_underscores_and_rejects_flags() {
        assert!(validate_session_id("ses_abc123-xyz").is_ok());
        assert!(validate_session_id("abc-123").is_ok());
        assert!(validate_session_id("--dangerous").is_err());
        assert!(validate_session_id("").is_err());
        assert!(validate_session_id("has space").is_err());
    }

    #[test]
    fn prompt_file_writes_and_cleans_up_on_drop() {
        let path = {
            let file = PromptFile::write("hello prompt").unwrap();
            let p = file.path().to_path_buf();
            assert_eq!(fs::read_to_string(&p).unwrap(), "hello prompt");
            p
        };
        assert!(!path.exists());
    }

    #[test]
    fn antigravity_command_auto_approves_headless_tools() {
        let def = get("antigravity").unwrap();
        let prepared = build_interactive_command(def, "agy", "hello", None).unwrap();
        let args: Vec<&str> = prepared
            .command
            .get_args()
            .map(|arg| arg.to_str().unwrap())
            .collect();
        assert_eq!(
            args,
            vec![
                "--input-format",
                "stream-json",
                "--output-format",
                "stream-json",
                "--dangerously-skip-permissions",
            ]
        );
    }
}
