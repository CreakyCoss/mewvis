use git2::Repository;
use serde_json::{json, Value};
use std::{
    env, fs,
    io::Write,
    path::PathBuf,
    process::{Command, Stdio},
    time::{SystemTime, UNIX_EPOCH},
};

struct Workspace(PathBuf);
impl Workspace {
    fn new() -> Self {
        let path = env::temp_dir().join(format!(
            "mewvis git {}-{}",
            std::process::id(),
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir(&path).unwrap();
        Self(path)
    }
    fn request(&self, action: &str, args: Value) -> Value {
        let mut child = Command::new(env!("CARGO_BIN_EXE_mewvis-git"))
            .current_dir(&self.0)
            .env("PATH", "")
            .env("HOME", &self.0)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .spawn()
            .unwrap();
        let input = json!({
            "operation":{"action":action,"args":args},
            "dataDirectoryName":".mewvis","authorName":"Mewvis","authorEmail":"mewvis@local"
        });
        child
            .stdin
            .take()
            .unwrap()
            .write_all(input.to_string().as_bytes())
            .unwrap();
        let output = child.wait_with_output().unwrap();
        assert!(output.status.success());
        serde_json::from_slice(&output.stdout).unwrap()
    }
    fn run(&self, action: &str, args: Value) -> Value {
        let reply = self.request(action, args);
        assert!(reply.get("value").is_some(), "{reply}");
        reply["value"].clone()
    }
}
impl Drop for Workspace {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

#[test]
fn selective_history_restore_keeps_the_index_and_treats_paths_literally() {
    let ws = Workspace::new();
    assert_eq!(ws.run("status", json!({}))["isEnabled"], false);
    assert!(!ws.0.join(".git").exists());
    ws.run("initialize", json!({}));
    let literal = ws.0.join("[a].txt");
    let sibling = ws.0.join("a.txt");
    fs::write(&literal, b"initial").unwrap();
    fs::write(&sibling, b"other").unwrap();
    let first = ws.run("commit", json!({"message":"initial"}));
    fs::write(&literal, b"second").unwrap();
    ws.run(
        "commit",
        json!({"message":"second","relativePaths":["[a].txt"]}),
    );
    fs::write(&literal, b"staged").unwrap();
    fs::write(&sibling, b"keep").unwrap();
    let repo = Repository::open(&ws.0).unwrap();
    let mut index = repo.index().unwrap();
    index.add_path(std::path::Path::new("[a].txt")).unwrap();
    index.write().unwrap();
    let saved = fs::read(ws.0.join(".git/index")).unwrap();
    ws.run(
        "restoreFile",
        json!({"versionId":first["version"]["id"],"relativePath":"[a].txt"}),
    );
    assert_eq!(fs::read(&literal).unwrap(), b"initial");
    assert_eq!(fs::read(&sibling).unwrap(), b"keep");
    assert_eq!(fs::read(ws.0.join(".git/index")).unwrap(), saved);
    ws.run("discard", json!({"relativePath":"[a].txt"}));
    assert_eq!(fs::read(&literal).unwrap(), b"second");
    assert_eq!(fs::read(&sibling).unwrap(), b"keep");
}

#[test]
fn rejects_unsafe_paths_and_does_not_reinitialize_damaged_metadata() {
    let ws = Workspace::new();
    ws.run("initialize", json!({}));
    for path in [
        "/tmp/file",
        "../escape",
        ".git/config",
        "nested/.git/index",
        "C:\\foo",
    ] {
        let result = ws.request("diff", json!({"relativePath":path}));
        assert_eq!(result["error"]["code"], "INVALID_ARGUMENT");
    }
    let unexpected = ws.request("initialize", json!({"workspacePath":".."}));
    assert_eq!(unexpected["error"]["code"], "INVALID_ARGUMENT");
    #[cfg(unix)]
    {
        std::os::unix::fs::symlink(ws.0.join(".git"), ws.0.join("link")).unwrap();
        let result = ws.request("diff", json!({"relativePath":"link/HEAD"}));
        assert_eq!(result["error"]["code"], "INVALID_ARGUMENT");
    }
    let head = ws.0.join(".git/HEAD");
    fs::remove_file(&head).unwrap();
    assert_eq!(
        ws.request("initialize", json!({}))["error"]["code"],
        "GIT_INVALID_REPOSITORY"
    );
    assert!(!head.exists());
}
