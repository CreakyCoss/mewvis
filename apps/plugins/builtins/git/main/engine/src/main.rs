mod changes;
mod history;
mod repository;

use git2::Repository;
use repository::{open, status};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{env, io};

// A single request runs in the workspace chosen by the host. It cannot supply a root or an executable.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Request {
    operation: Operation,
    data_directory_name: String,
    author_name: String,
    author_email: String,
}

#[derive(Deserialize)]
#[serde(
    tag = "action",
    content = "args",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
enum Operation {
    Status {},
    Changes {},
    Initialize {},
    Diff {
        relative_path: String,
    },
    Discard {
        relative_path: String,
    },
    Commit {
        message: String,
        relative_paths: Option<Vec<String>>,
    },
    CreateBranch {
        branch_name: String,
    },
    SwitchBranch {
        branch_name: String,
    },
    Versions {
        branch_name: Option<String>,
    },
    Files {
        version_id: String,
    },
    CommitDiff {
        version_id: String,
        relative_path: String,
    },
    RestoreFile {
        version_id: String,
        relative_path: String,
    },
}

#[derive(Debug, Serialize)]
struct Failure {
    code: &'static str,
    message: String,
}
type Outcome<T> = Result<T, Failure>;

fn fail(code: &'static str, message: impl Into<String>) -> Failure {
    Failure {
        code,
        message: message.into(),
    }
}
fn invalid(message: impl Into<String>) -> Failure {
    fail("INVALID_ARGUMENT", message)
}
impl From<git2::Error> for Failure {
    fn from(error: git2::Error) -> Self {
        fail("GIT_ERROR", format!("版本操作失败：{error}"))
    }
}
impl From<io::Error> for Failure {
    fn from(error: io::Error) -> Self {
        fail("FILE_ERROR", format!("无法读写工作区文件：{error}"))
    }
}
impl From<String> for Failure {
    fn from(message: String) -> Self {
        fail("GIT_ERROR", message)
    }
}

fn run(request: Request) -> Outcome<Value> {
    use Operation::*;
    let root = env::current_dir()?;
    let rules = [
        ".DS_Store",
        "workspace.db",
        "workspace.db-*",
        &format!("{}/", request.data_directory_name),
    ];
    let repo = match open(&root)? {
        Some(repo) => repo,
        None => match request.operation {
            Status {} => return Ok(repository::empty_status()),
            Changes {} => return Ok(json!([])),
            Initialize {} => {
                let repo = Repository::init(&root)?;
                repository::write_ignore_rules(&root, &rules, &request.author_name)?;
                repo
            }
            _ => return Err(fail("GIT_NOT_INITIALIZED", "工作区尚未初始化 Git")),
        },
    };
    if matches!(
        request.operation,
        Commit { .. }
            | Discard { .. }
            | SwitchBranch { .. }
            | CreateBranch { .. }
            | RestoreFile { .. }
    ) && repo.path().join("index.lock").try_exists()?
    {
        return Err(fail("INDEX_LOCKED", "仓库索引已锁定，请等待其他操作完成"));
    }
    // In-memory rules keep local data out of changes without editing existing repositories.
    repo.add_ignore_rule(&rules.join("\n"))?;
    match request.operation {
        Status {} | Initialize {} => status(&repo),
        Changes {} => Ok(json!(changes::read_status_files(&repo)?)),
        Diff { relative_path } => changes::diff(&repo, &relative_path),
        Discard { relative_path } => {
            changes::discard(&repo, &relative_path)?;
            status(&repo)
        }
        Commit {
            message,
            relative_paths,
        } => {
            let version = changes::commit(
                &repo,
                message.trim(),
                relative_paths,
                &request.author_name,
                &request.author_email,
            )?;
            Ok(json!({"version": version, "status":status(&repo)?}))
        }
        CreateBranch { branch_name } => repository::create_branch(&repo, &branch_name),
        SwitchBranch { branch_name } => repository::switch_branch(&repo, &branch_name),
        Versions { branch_name } => history::versions(&repo, branch_name.as_deref()),
        Files { version_id } => history::files(&repo, &version_id),
        CommitDiff {
            version_id,
            relative_path,
        } => history::diff(&repo, &version_id, &relative_path),
        RestoreFile {
            version_id,
            relative_path,
        } => {
            history::restore(&repo, &version_id, &relative_path)?;
            Ok(Value::Null)
        }
    }
}

fn main() {
    let result = serde_json::from_reader(io::stdin().lock())
        .map_err(|e| invalid(format!("版本操作参数无效：{e}")))
        .and_then(run);
    let response = match result {
        Ok(value) => json!({ "value": value }),
        Err(error) => json!({ "error": error }),
    };
    serde_json::to_writer(io::stdout().lock(), &response).expect("无法输出版本操作结果");
}
