//! Translate native CLI JSONL / plain streams into the workbench's unified event model.
//! Modeled after OpenDesign's `json-event-stream.ts` + `plain-stream.ts` dispatchers.
use crate::agents::TransportKind;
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
            TransportKind::CodexAppServer | TransportKind::ClaudeStreamJson => vec![],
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

#[cfg(test)]
mod tests {
    use super::*;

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
