//! Translate native CLI JSONL / plain streams into the workbench's unified event model.
//! Modeled after OpenDesign's `json-event-stream.ts` + `plain-stream.ts` dispatchers.
use crate::agents::{self, TransportKind};
use serde_json::Value;
use std::collections::HashSet;

#[derive(Debug, PartialEq)]
pub enum Event {
    Session(String),
    Output(String),
    Activity(String),
    Failure(String),
}

/// Stateful per-run line parser for single-turn structured/plain CLI transports.
#[derive(Default)]
pub struct StreamParser {
    antigravity_text_emitted: bool,
    seen_tools: HashSet<String>,
}

impl StreamParser {
    pub fn parse_line(&mut self, transport: TransportKind, line: &str) -> Vec<Event> {
        match transport {
            TransportKind::CodexAppServer => parse("codex", line),
            TransportKind::ClaudeStreamJson => parse("claude", line),
            TransportKind::OpenCodeJson => self.parse_opencode(line),
            TransportKind::AgyStreamJson => self.parse_antigravity(line),
            TransportKind::GeminiStreamJson => self.parse_gemini(line),
            TransportKind::GrokPromptFile => vec![Event::Output(format!("{line}\n"))],
        }
    }

    fn parse_opencode(&mut self, line: &str) -> Vec<Event> {
        let Ok(value) = serde_json::from_str::<Value>(line) else {
            return if line.trim().is_empty() {
                vec![]
            } else {
                vec![Event::Output(format!("{line}\n"))]
            };
        };
        let mut events = Vec::new();
        let kind = value["type"].as_str().unwrap_or_default();
        let part = &value["part"];
        match kind {
            "step_start" => {
                if let Some(session) = value["sessionID"].as_str().filter(|s| !s.is_empty()) {
                    events.push(Event::Session(session.into()));
                }
            }
            "text" => {
                if let Some(text) = part["text"].as_str().filter(|s| !s.is_empty()) {
                    events.push(Event::Output(text.into()));
                }
            }
            "tool_use" => {
                let tool = part["tool"].as_str().unwrap_or("tool");
                let call_id = part["callID"].as_str().unwrap_or_default();
                let key = format!("opencode:{call_id}:{tool}");
                if call_id.is_empty() || self.seen_tools.insert(key) {
                    events.push(Event::Activity(format!("[工具] {tool}\n")));
                }
            }
            "error" => {
                let msg = extract_error_message(&value["error"])
                    .or_else(|| extract_error_message(&value["message"]))
                    .unwrap_or_else(|| "OpenCode 执行失败".into());
                events.push(Event::Failure(msg));
            }
            _ => {}
        }
        events
    }

    fn parse_antigravity(&mut self, line: &str) -> Vec<Event> {
        let Ok(value) = serde_json::from_str::<Value>(line) else {
            return vec![];
        };
        if value.get("event").and_then(Value::as_str).is_none() {
            return self.parse_gemini_value(&value);
        }
        let mut events = Vec::new();
        match value["event"].as_str().unwrap_or_default() {
            "init" => {
                if let Some(id) = value["conversation_id"].as_str().filter(|s| !s.is_empty()) {
                    events.push(Event::Session(id.into()));
                }
            }
            "step_update" => {
                let step = &value["step_update"];
                match step["step_type"].as_str().unwrap_or_default() {
                    "agent_response" => {
                        if let Some(delta) = step["text_delta"].as_str().filter(|s| !s.is_empty()) {
                            self.antigravity_text_emitted = true;
                            events.push(Event::Output(delta.into()));
                        }
                    }
                    "tool" => {
                        let name = step["tool_info"]["name"]
                            .as_str()
                            .or_else(|| step["tool_name"].as_str())
                            .unwrap_or("tool");
                        let key = format!(
                            "agy:{}:{}",
                            step["conversation_id"]
                                .as_str()
                                .or_else(|| value["conversation_id"].as_str())
                                .unwrap_or_default(),
                            step["step_index"]
                        );
                        if self.seen_tools.insert(key) {
                            events.push(Event::Activity(format!("[工具] {name}\n")));
                        }
                    }
                    _ => {}
                }
            }
            "result" => {
                let result = &value["result"];
                let status = result["status"].as_str().unwrap_or("unknown");
                if status != "SUCCESS" {
                    let msg = result["error"]
                        .as_str()
                        .filter(|s| !s.is_empty())
                        .map(str::to_owned)
                        .unwrap_or_else(|| format!("Antigravity 执行失败（{status}）"));
                    events.push(Event::Failure(msg));
                } else if !self.antigravity_text_emitted {
                    if let Some(text) = result["response"].as_str().filter(|s| !s.is_empty()) {
                        self.antigravity_text_emitted = true;
                        events.push(Event::Output(text.into()));
                    }
                }
            }
            _ => {}
        }
        events
    }

    fn parse_gemini(&mut self, line: &str) -> Vec<Event> {
        let Ok(value) = serde_json::from_str::<Value>(line) else {
            return if line.trim().is_empty() {
                vec![]
            } else {
                vec![Event::Output(format!("{line}\n"))]
            };
        };
        self.parse_gemini_value(&value)
    }

    fn parse_gemini_value(&mut self, value: &Value) -> Vec<Event> {
        let mut events = Vec::new();
        match value["type"].as_str().unwrap_or_default() {
            "init" => {
                if let Some(session) = value["session_id"].as_str().filter(|s| !s.is_empty()) {
                    events.push(Event::Session(session.into()));
                }
            }
            "message" => {
                if value["role"].as_str() == Some("assistant") {
                    if let Some(content) = value["content"].as_str().filter(|s| !s.is_empty()) {
                        events.push(Event::Output(content.into()));
                    }
                }
            }
            "tool_use" => {
                let name = value["tool_name"].as_str().unwrap_or("tool");
                let id = value["tool_id"].as_str().unwrap_or_default();
                let key = format!("gemini:{id}:{name}");
                if id.is_empty() || self.seen_tools.insert(key) {
                    events.push(Event::Activity(format!("[工具] {name}\n")));
                }
            }
            "error" => {
                let msg = extract_error_message(&value["message"])
                    .or_else(|| extract_error_message(&value["error"]))
                    .unwrap_or_else(|| "Gemini CLI 执行失败".into());
                events.push(Event::Failure(msg));
            }
            "result" => {
                if value["status"].as_str() == Some("error") {
                    let msg = extract_error_message(&value["error"])
                        .unwrap_or_else(|| "Gemini CLI 执行失败".into());
                    events.push(Event::Failure(msg));
                }
            }
            _ => {}
        }
        events
    }
}

fn extract_error_message(value: &Value) -> Option<String> {
    if let Some(s) = value.as_str().filter(|s| !s.trim().is_empty()) {
        return Some(s.trim().to_string());
    }
    if let Some(obj) = value.as_object() {
        for key in ["detail", "message", "error"] {
            if let Some(v) = obj.get(key) {
                if let Some(found) = extract_error_message(v) {
                    return Some(found);
                }
            }
        }
        if let Some(data) = obj.get("data") {
            if let Some(found) = extract_error_message(data) {
                return Some(found);
            }
        }
    }
    None
}

pub fn args(id: &str, session: Option<&str>) -> Result<Vec<String>, String> {
    if let Some(value) = session {
        agents::validate_session_id(value)?;
    }
    let values: Vec<&str> = match (id, session) {
        ("codex", Some(s)) => vec!["exec", "resume", "--json", "--skip-git-repo-check", s, "-"],
        ("codex", None) => vec!["exec", "--json", "--skip-git-repo-check", "-"],
        ("claude", Some(s)) => vec![
            "--print",
            "--output-format",
            "stream-json",
            "--verbose",
            "--resume",
            s,
        ],
        ("claude", None) => vec!["--print", "--output-format", "stream-json", "--verbose"],
        ("opencode", Some(s)) => vec!["run", "--format", "json", "-s", s],
        ("opencode", None) => vec!["run", "--format", "json"],
        ("antigravity", _) => vec![
            "--input-format",
            "stream-json",
            "--output-format",
            "stream-json",
        ],
        ("gemini", Some(s)) => vec!["--output-format", "stream-json", "--resume", s],
        ("gemini", None) => vec!["--output-format", "stream-json"],
        _ => return Err("不支持的 Agent".into()),
    };
    Ok(values.into_iter().map(str::to_owned).collect())
}

pub fn parse(id: &str, line: &str) -> Vec<Event> {
    let Ok(value) = serde_json::from_str::<Value>(line) else {
        return vec![Event::Output(format!("{line}\n"))];
    };
    let kind = value["type"].as_str().unwrap_or_default();
    let mut events = Vec::new();
    if id == "codex" {
        if kind == "thread.started" {
            if let Some(session) = value["thread_id"].as_str() {
                events.push(Event::Session(session.into()));
            }
        } else if kind == "item.completed" {
            let item = &value["item"];
            match item["type"].as_str().unwrap_or_default() {
                "agent_message" => {
                    if let Some(text) = item["text"].as_str() {
                        events.push(Event::Output(format!("{text}\n")));
                    }
                }
                "command_execution" => events.push(Event::Output(format!(
                    "[命令] {}\n",
                    item["command"].as_str().unwrap_or_default()
                ))),
                "file_change" => events.push(Event::Output("[文件已更新]\n".into())),
                "mcp_tool_call" => events.push(Event::Output(format!(
                    "[工具] {}\n",
                    item["tool"].as_str().unwrap_or_default()
                ))),
                _ => {}
            }
        } else if kind == "turn.failed" || kind == "error" {
            let message = value["error"]["message"]
                .as_str()
                .or_else(|| value["message"].as_str())
                .unwrap_or("Codex 执行失败");
            events.push(Event::Failure(message.into()));
        }
    } else if id == "claude" {
        if kind == "system" && value["subtype"] == "init" {
            if let Some(session) = value["session_id"].as_str() {
                events.push(Event::Session(session.into()));
            }
        } else if kind == "assistant" && value["parent_tool_use_id"].is_null() {
            if let Some(blocks) = value["message"]["content"].as_array() {
                for block in blocks {
                    match block["type"].as_str().unwrap_or_default() {
                        "text" => {
                            if let Some(text) = block["text"].as_str() {
                                events.push(Event::Output(format!("{text}\n")));
                            }
                        }
                        "tool_use" => events.push(Event::Output(format!(
                            "[工具] {}\n",
                            block["name"].as_str().unwrap_or_default()
                        ))),
                        _ => {}
                    }
                }
            }
        } else if kind == "result" && value["is_error"].as_bool() == Some(true) {
            events.push(Event::Failure(
                value["result"]
                    .as_str()
                    .unwrap_or("Claude Code 执行失败")
                    .into(),
            ));
        }
    } else if let Some(def) = agents::get(id) {
        let mut parser = StreamParser::default();
        return parser.parse_line(def.transport, line);
    }
    events
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sessions_and_messages_from_both_protocols() {
        assert_eq!(
            parse(
                "codex",
                r#"{"type":"thread.started","thread_id":"abc-123"}"#
            ),
            vec![Event::Session("abc-123".into())]
        );
        assert_eq!(
            parse(
                "codex",
                r#"{"type":"item.completed","item":{"type":"agent_message","text":"你好"}}"#
            ),
            vec![Event::Output("你好\n".into())]
        );
        assert_eq!(
            parse(
                "claude",
                r#"{"type":"system","subtype":"init","session_id":"abc-123"}"#
            ),
            vec![Event::Session("abc-123".into())]
        );
        assert_eq!(
            parse(
                "claude",
                r#"{"type":"assistant","message":{"content":[{"type":"text","text":"完成"}]}}"#
            ),
            vec![Event::Output("完成\n".into())]
        );
        assert!(matches!(
            parse(
                "claude",
                r#"{"type":"result","is_error":true,"result":"failed"}"#
            )
            .as_slice(),
            [Event::Failure(_)]
        ));
    }

    #[test]
    fn resume_uses_explicit_id_and_rejects_flags() {
        assert_eq!(
            args("codex", Some("abc-123")).unwrap(),
            [
                "exec",
                "resume",
                "--json",
                "--skip-git-repo-check",
                "abc-123",
                "-"
            ]
        );
        assert_eq!(
            args("opencode", Some("ses_123")).unwrap(),
            ["run", "--format", "json", "-s", "ses_123"]
        );
        assert!(args("claude", Some("--dangerous")).is_err());
    }

    #[test]
    fn parses_opencode_antigravity_and_gemini_streams() {
        let mut parser = StreamParser::default();
        assert_eq!(
            parser.parse_line(
                TransportKind::OpenCodeJson,
                r#"{"type":"step_start","sessionID":"ses_001"}"#
            ),
            vec![Event::Session("ses_001".into())]
        );
        assert_eq!(
            parser.parse_line(
                TransportKind::OpenCodeJson,
                r#"{"type":"text","part":{"text":"hello"}}"#
            ),
            vec![Event::Output("hello".into())]
        );
        assert_eq!(
            parser.parse_line(
                TransportKind::OpenCodeJson,
                r#"{"type":"error","error":{"message":"auth failed"}}"#
            ),
            vec![Event::Failure("auth failed".into())]
        );

        let mut agy = StreamParser::default();
        assert_eq!(
            agy.parse_line(
                TransportKind::AgyStreamJson,
                r#"{"event":"init","conversation_id":"conv-1"}"#
            ),
            vec![Event::Session("conv-1".into())]
        );
        assert_eq!(
            agy.parse_line(
                TransportKind::AgyStreamJson,
                r#"{"event":"step_update","step_update":{"step_type":"agent_response","text_delta":"hi"}}"#
            ),
            vec![Event::Output("hi".into())]
        );
        // Terminal result must not duplicate text already streamed via text_delta.
        assert_eq!(
            agy.parse_line(
                TransportKind::AgyStreamJson,
                r#"{"event":"result","result":{"status":"SUCCESS","response":"hi"}}"#
            ),
            vec![]
        );

        let mut gemini = StreamParser::default();
        assert_eq!(
            gemini.parse_line(
                TransportKind::GeminiStreamJson,
                r#"{"type":"message","role":"assistant","content":"ok"}"#
            ),
            vec![Event::Output("ok".into())]
        );
    }
}
