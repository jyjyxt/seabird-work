mod agent_adapter;
mod agents;
mod backup;
mod bridge;
mod cli;
mod content;
mod cover_reference;
mod external_window;
mod image_generation;
mod interactive;
mod media_name;
mod setup;
mod wechat;
mod workspace;

pub fn run_setup(workspace: Option<&str>) -> Result<(String, bool), String> {
    let report = setup::setup(workspace)?;
    let json = serde_json::to_string_pretty(&report).map_err(|e| e.to_string())?;
    Ok((json, report.ok))
}

pub fn run_bridge(workspace: &str) -> Result<(), String> {
    bridge::run(workspace)
}

pub fn run_cli(args: &[String]) -> i32 {
    cli::run(args)
}

use rusqlite::{types::ValueRef, Connection};
use serde::Serialize;
use std::{
    fs,
    path::{Path, PathBuf},
    process::Command,
};
use tauri::Manager;

#[derive(Serialize)]
struct Entry {
    name: String,
    path: String,
    is_dir: bool,
}
#[derive(Serialize)]
struct Agent {
    id: String,
    name: String,
    description: String,
    mark: String,
    color: String,
    path: Option<String>,
    supports_mcp: bool,
}
#[derive(Serialize)]
struct QueryResult {
    columns: Vec<String>,
    rows: Vec<Vec<String>>,
    message: String,
}

#[tauri::command]
async fn setup_agents(root: String) -> Result<setup::SetupReport, String> {
    tauri::async_runtime::spawn_blocking(move || setup::setup(Some(&root)))
        .await
        .map_err(|e| format!("连接失败：{e}"))?
}

#[tauri::command]
async fn inspect_agents(root: String) -> Result<setup::SetupReport, String> {
    tauri::async_runtime::spawn_blocking(move || setup::inspect(&root))
        .await
        .map_err(|e| format!("检查失败：{e}"))?
}

#[tauri::command]
fn saved_setup_report() -> Result<Option<setup::SetupReport>, String> {
    setup::saved_report()
}

#[tauri::command]
fn saved_workspace() -> Result<Option<String>, String> {
    setup::saved_workspace()
}

#[tauri::command]
fn executable_path() -> Result<String, String> {
    Ok(std::env::current_exe()
        .map_err(|e| e.to_string())?
        .to_string_lossy()
        .into_owned())
}

#[tauri::command]
fn setup_command() -> Result<String, String> {
    let executable = std::env::current_exe()
        .map_err(|e| e.to_string())?
        .to_string_lossy()
        .into_owned();
    #[cfg(windows)]
    return Ok(format!("& \"{}\" --setup", executable.replace('\"', "`\"")));
    #[cfg(not(windows))]
    Ok(format!("{} --setup", shell_quote(&executable)))
}

#[tauri::command]
fn remember_workspace(root: String) -> Result<(), String> {
    setup::remember_workspace(&root)
}

#[tauri::command]
fn default_workspace(app: tauri::AppHandle) -> Result<String, String> {
    let documents = app
        .path()
        .document_dir()
        .map_err(|e| format!("无法找到文稿目录：{e}"))?;
    let workspace = documents.join("seabird");
    fs::create_dir_all(&workspace).map_err(|e| format!("无法创建默认工作目录：{e}"))?;
    Ok(workspace.to_string_lossy().into_owned())
}

fn workspace_path(root: &str, path: &str) -> Result<PathBuf, String> {
    workspace::resolve(&workspace::root(root)?, path, false, false)
}

#[tauri::command]
fn list_files(root: String, path: String) -> Result<Vec<Entry>, String> {
    let path = workspace_path(&root, &path)?;
    let mut entries = Vec::new();
    for item in fs::read_dir(path).map_err(|e| e.to_string())? {
        let item = item.map_err(|e| e.to_string())?;
        let name = item.file_name().to_string_lossy().into_owned();
        if name == ".git" || name == "node_modules" || name == "target" {
            continue;
        }
        let file_type = item.file_type().map_err(|e| e.to_string())?;
        if file_type.is_symlink() {
            continue;
        }
        entries.push(Entry {
            name,
            path: item.path().to_string_lossy().into_owned(),
            is_dir: file_type.is_dir(),
        });
    }
    entries.sort_by(|a, b| {
        b.is_dir
            .cmp(&a.is_dir)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });
    Ok(entries)
}
#[tauri::command]
fn read_file(root: String, path: String) -> Result<String, String> {
    let path = workspace_path(&root, &path)?;
    workspace::read(&path)
}
#[tauri::command]
fn write_file(root: String, path: String, content: String) -> Result<(), String> {
    let path = workspace_path(&root, &path)?;
    workspace::write(&path, &content)
}
fn find_agent(id: &str) -> Option<String> {
    agents::find_agent(id)
}

#[tauri::command]
fn detect_agents() -> Vec<Agent> {
    agents::all()
        .iter()
        .map(|def| Agent {
            id: def.id.to_string(),
            name: def.name.to_string(),
            description: def.description.to_string(),
            mark: def.mark.to_string(),
            color: def.color.to_string(),
            path: find_agent(def.id),
            supports_mcp: def.supports_mcp,
        })
        .collect()
}

#[tauri::command]
async fn unregister_bridge(id: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let executable = find_agent(&id).ok_or_else(|| format!("未找到 {id}，请先安装"))?;
        let mut command = Command::new(executable);
        match id.as_str() {
            "codex" => {
                command.args(["mcp", "remove", "seabird"]);
            }
            "claude" => {
                command.args(["mcp", "remove", "--scope", "user", "seabird"]);
            }
            _ => return Err("不支持的 Agent".into()),
        }
        let output = command.output().map_err(|e| format!("移除失败：{e}"))?;
        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
            let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
            return Err(format!(
                "移除失败：{}",
                if stderr.is_empty() { stdout } else { stderr }
            ));
        }
        setup::mark_removed(&id)?;
        Ok("已移除 Seabird 的 MCP 连接".into())
    })
    .await
    .map_err(|e| format!("移除失败：{e}"))?
}

#[cfg(not(windows))]
fn shell_quote(s: &str) -> String {
    format!("'{}'", s.replace('\'', "'\\''"))
}
fn database(app: &tauri::AppHandle) -> Result<Connection, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    database_at(&dir)
}
fn database_at(dir: &std::path::Path) -> Result<Connection, String> {
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let path = dir.join("workbench.sqlite3");
    #[cfg(unix)]
    {
        use std::os::unix::fs::{OpenOptionsExt, PermissionsExt};
        fs::set_permissions(&dir, fs::Permissions::from_mode(0o700)).map_err(|e| e.to_string())?;
        let file = fs::OpenOptions::new()
            .write(true)
            .create(true)
            .truncate(false)
            .mode(0o600)
            .open(&path)
            .map_err(|e| e.to_string())?;
        file.set_permissions(fs::Permissions::from_mode(0o600))
            .map_err(|e| e.to_string())?;
    }
    let conn = Connection::open(path).map_err(|e| e.to_string())?;
    conn.busy_timeout(std::time::Duration::from_secs(5))
        .map_err(|e| e.to_string())?;
    conn.execute_batch("CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY, title TEXT NOT NULL, content TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);").map_err(|e| e.to_string())?;
    let latest = dir
        .parent()
        .ok_or("无法找到应用数据目录")?
        .join("com.seabird.workbench-backups")
        .join("workbench-latest.sqlite3");
    if !latest.exists() {
        if let Err(error) = backup::database(&conn, dir, false, false) {
            eprintln!("本地数据库备份失败：{error}");
        }
    }
    Ok(conn)
}
fn backup_database(
    app: &tauri::AppHandle,
    conn: &Connection,
    throttle: bool,
    preserve: bool,
) -> Result<(), String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    backup::database(conn, &dir, throttle, preserve)
}
#[tauri::command]
fn run_sql(app: tauri::AppHandle, sql: String) -> Result<QueryResult, String> {
    let conn = database(&app)?;
    let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
    let writes = !stmt.readonly();
    if writes {
        drop(stmt);
        backup_database(&app, &conn, false, true)
            .map_err(|e| format!("无法创建执行前备份，未执行 SQL：{e}"))?;
        stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
    }
    let columns: Vec<String> = stmt.column_names().iter().map(|s| s.to_string()).collect();
    if columns.is_empty() {
        drop(stmt);
        let count = conn.execute(&sql, []).map_err(|e| e.to_string())?;
        if writes {
            if let Err(error) = backup_database(&app, &conn, false, false) {
                eprintln!("本地数据库备份失败：{error}");
            }
        }
        return Ok(QueryResult {
            columns,
            rows: vec![],
            message: format!("执行成功，影响 {count} 行"),
        });
    }
    let n = columns.len();
    let mut cursor = stmt.query([]).map_err(|e| e.to_string())?;
    let mut rows = Vec::new();
    while let Some(row) = cursor.next().map_err(|e| e.to_string())? {
        if rows.len() >= 500 {
            break;
        }
        let mut cells = Vec::new();
        for i in 0..n {
            cells.push(match row.get_ref(i).map_err(|e| e.to_string())? {
                ValueRef::Null => "NULL".into(),
                ValueRef::Integer(v) => v.to_string(),
                ValueRef::Real(v) => v.to_string(),
                ValueRef::Text(v) => String::from_utf8_lossy(v).into_owned(),
                ValueRef::Blob(v) => format!("[BLOB · {} bytes]", v.len()),
            });
        }
        rows.push(cells);
    }
    drop(cursor);
    drop(stmt);
    if writes {
        if let Err(error) = backup_database(&app, &conn, false, false) {
            eprintln!("本地数据库备份失败：{error}");
        }
    }
    let message = format!(
        "返回 {} 行{}",
        rows.len(),
        if rows.len() == 500 {
            "（最多显示 500 行）"
        } else {
            ""
        }
    );
    Ok(QueryResult {
        columns,
        rows,
        message,
    })
}
#[tauri::command]
fn database_path(app: tauri::AppHandle) -> Result<String, String> {
    database(&app)?;
    Ok(app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join(Path::new("workbench.sqlite3"))
        .to_string_lossy()
        .into_owned())
}
#[tauri::command]
fn backup_path(app: tauri::AppHandle) -> Result<String, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    Ok(dir
        .parent()
        .ok_or("无法找到应用数据目录")?
        .join("com.seabird.workbench-backups")
        .to_string_lossy()
        .into_owned())
}
#[tauri::command]
fn list_conversations(
    app: tauri::AppHandle,
    root: String,
) -> Result<Vec<ConversationEntry>, String> {
    let conn = database(&app)?;
    read_conversations_with_timestamps(&conn, &root)
}
#[derive(serde::Serialize)]
struct ConversationEntry {
    conversation: serde_json::Value,
    updated_at: i64,
}
fn read_conversations_with_timestamps(
    conn: &Connection,
    root: &str,
) -> Result<Vec<ConversationEntry>, String> {
    ensure_conversations(conn)?;
    let mut stmt = conn
        .prepare("SELECT data, updated_at FROM agent_conversations WHERE root = ?1 ORDER BY updated_at DESC")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([root], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, i64>(1)?))
        })
        .map_err(|e| e.to_string())?;
    let mut result = Vec::new();
    for row in rows {
        let (value, updated_at) = row.map_err(|e| e.to_string())?;
        result.push(ConversationEntry {
            conversation: serde_json::from_str(&value).map_err(|e| e.to_string())?,
            updated_at,
        });
    }
    Ok(result)
}
#[cfg(test)]
fn read_conversations(conn: &Connection, root: &str) -> Result<Vec<serde_json::Value>, String> {
    Ok(read_conversations_with_timestamps(conn, root)?
        .into_iter()
        .map(|entry| entry.conversation)
        .collect())
}
#[tauri::command]
fn save_conversation(
    app: tauri::AppHandle,
    root: String,
    conversation: serde_json::Value,
) -> Result<(), String> {
    let conn = database(&app)?;
    write_conversation(&conn, &root, &conversation)?;
    if let Err(error) = backup_database(&app, &conn, true, false) {
        eprintln!("本地数据库备份失败：{error}");
    }
    Ok(())
}
#[tauri::command]
fn delete_conversations(
    app: tauri::AppHandle,
    root: String,
    id: Option<String>,
) -> Result<(), String> {
    let conn = database(&app)?;
    remove_conversations(&conn, &root, id.as_deref())?;
    if let Err(error) = backup_database(&app, &conn, true, false) {
        eprintln!("本地数据库备份失败：{error}");
    }
    Ok(())
}
fn remove_conversations(conn: &Connection, root: &str, id: Option<&str>) -> Result<(), String> {
    ensure_conversations(conn)?;
    match id {
        Some(id) => conn.execute(
            "DELETE FROM agent_conversations WHERE root = ?1 AND id = ?2",
            rusqlite::params![root, id],
        ),
        None => conn.execute("DELETE FROM agent_conversations WHERE root = ?1", [root]),
    }
    .map_err(|e| e.to_string())?;
    Ok(())
}
fn ensure_conversations(conn: &Connection) -> Result<(), String> {
    conn.execute_batch("CREATE TABLE IF NOT EXISTS agent_conversations (id TEXT PRIMARY KEY, root TEXT NOT NULL, data TEXT NOT NULL, updated_at INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS agent_conversations_root_updated ON agent_conversations(root, updated_at DESC)").map_err(|e| e.to_string())
}
fn write_conversation(
    conn: &Connection,
    root: &str,
    conversation: &serde_json::Value,
) -> Result<(), String> {
    let id = conversation["id"]
        .as_str()
        .filter(|id| !id.is_empty() && id.len() <= 128)
        .ok_or("会话标识无效")?;
    let data = serde_json::to_string(&conversation).map_err(|e| e.to_string())?;
    if data.len() > 8_000_000 {
        return Err("对话记录过长".into());
    }
    ensure_conversations(conn)?;
    conn.execute("INSERT INTO agent_conversations (id, root, data, updated_at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at WHERE root = excluded.root", rusqlite::params![id, root, data, std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_millis() as i64]).map_err(|e| e.to_string())?;
    Ok(())
}
#[cfg(test)]
mod conversation_tests {
    use super::*;
    use serde_json::json;
    #[test]
    fn conversation_history_uses_workspace_time_index() {
        let conn = Connection::open_in_memory().unwrap();
        ensure_conversations(&conn).unwrap();
        let mut stmt = conn.prepare("EXPLAIN QUERY PLAN SELECT data, updated_at FROM agent_conversations WHERE root='/one' ORDER BY updated_at DESC").unwrap();
        let rows = stmt.query_map([], |row| row.get::<_, String>(3)).unwrap();
        let plan = rows.collect::<Result<Vec<_>, _>>().unwrap().join(" ");
        assert!(plan.contains("agent_conversations_root_updated"), "{plan}");
        assert!(!plan.contains("TEMP B-TREE"), "{plan}");
    }
    #[test]
    fn conversation_list_includes_last_update_time() {
        let conn = Connection::open_in_memory().unwrap();
        write_conversation(&conn, "/one", &json!({"id": "old"})).unwrap();
        write_conversation(&conn, "/one", &json!({"id": "recent"})).unwrap();
        conn.execute("UPDATE agent_conversations SET updated_at = CASE id WHEN 'old' THEN 1000 ELSE 2000 END", []).unwrap();
        let entries = read_conversations_with_timestamps(&conn, "/one").unwrap();
        assert_eq!(entries.len(), 2);
        assert_eq!(entries[0].conversation["id"], "recent");
        assert_eq!(entries[0].updated_at, 2000);
        assert_eq!(entries[1].conversation["id"], "old");
        assert_eq!(entries[1].updated_at, 1000);
    }
    #[test]
    fn removes_selected_or_all_conversations_only_in_current_workspace() {
        let conn = Connection::open_in_memory().unwrap();
        for (root, id) in [("/one", "a"), ("/one", "b"), ("/two", "c")] {
            write_conversation(&conn, root, &json!({"id": id})).unwrap();
        }
        remove_conversations(&conn, "/two", Some("a")).unwrap();
        assert_eq!(read_conversations(&conn, "/one").unwrap().len(), 2);
        remove_conversations(&conn, "/one", Some("a")).unwrap();
        assert_eq!(
            read_conversations(&conn, "/one").unwrap(),
            vec![json!({"id": "b"})]
        );
        remove_conversations(&conn, "/one", None).unwrap();
        assert!(read_conversations(&conn, "/one").unwrap().is_empty());
        assert_eq!(
            read_conversations(&conn, "/two").unwrap(),
            vec![json!({"id": "c"})]
        );
    }
    #[test]
    fn saves_long_conversation() {
        let conn = Connection::open_in_memory().unwrap();
        let conversation = json!({
            "id": "long-session",
            "sessionId": "native-1",
            "messages": [{"role": "assistant", "text": "长".repeat(400_000)}]
        });
        write_conversation(&conn, "/one", &conversation).unwrap();
        assert_eq!(
            read_conversations(&conn, "/one").unwrap(),
            vec![conversation]
        );
    }
    #[test]
    fn saves_latest_session_and_isolates_workspaces() {
        let conn = Connection::open_in_memory().unwrap();
        let first = json!({"id":"local-1","sessionId":"native-1","messages":[{"role":"assistant","text":"first"}]});
        write_conversation(&conn, "/one", &first).unwrap();
        let updated = json!({"id":"local-1","sessionId":"native-1","messages":[{"role":"assistant","text":"continued"}]});
        write_conversation(&conn, "/one", &updated).unwrap();
        assert_eq!(
            read_conversations(&conn, "/one").unwrap(),
            vec![updated.clone()]
        );
        assert!(read_conversations(&conn, "/two").unwrap().is_empty());
        write_conversation(&conn, "/two", &json!({"id":"local-1","messages":[{"role":"assistant","text":"other"}]})).unwrap();
        assert_eq!(read_conversations(&conn, "/one").unwrap(), vec![updated]);
        assert!(read_conversations(&conn, "/two").unwrap().is_empty());
    }
}
pub fn run() {
    tauri::Builder::default()
        .manage(interactive::Processes::default())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let handle = app.handle().clone();
            tauri::WebviewWindowBuilder::from_config(app, &app.config().app.windows[0])?
                .on_new_window(move |url, _| {
                    external_window::open(&handle, url);
                    tauri::webview::NewWindowResponse::Deny
                })
                .build()?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            default_workspace,
            setup_agents,
            inspect_agents,
            remember_workspace,
            saved_workspace,
            saved_setup_report,
            setup_command,
            executable_path,
            list_files,
            read_file,
            write_file,
            detect_agents,
            interactive::start_interactive,
            interactive::respond_interactive,
            interactive::stop_interactive,
            list_conversations,
            save_conversation,
            delete_conversations,
            unregister_bridge,
            run_sql,
            database_path,
            backup_path,
            content::content_load,
            content::content_open_url,
            content::content_reveal_media,
            content::content_copy_html,
            content::content_save_material,
            content::content_save_article,
            content::social_platform_list,
            content::social_platform_save,
            content::social_platforms_set_enabled,
            content::social_platforms_reorder,
            content::social_platform_delete,
            content::article_style_list,
            content::article_style_save,
            content::article_style_delete,
            content::publication_list,
            content::publication_save,
            content::publication_delete,
            content::content_delete,
            image_generation::content_import_generated_image,
            image_generation::content_import_pasted_image,
            image_generation::content_import_pasted_article_image,
            image_generation::content_import_cover_url,
            wechat::content_publish_wechat_draft,
            cover_reference::prepare_cover_reference,
            cover_reference::remove_cover_reference,
            content::content_import_media,
            content::content_media_list,
            content::content_media_delete
        ])
        .run(tauri::generate_context!())
        .expect("error while running Seabird");
}
