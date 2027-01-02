use crate::{changes::read_status_files, fail, invalid, Outcome};
use git2::{BranchType, ErrorCode, Oid, Reference, Repository, RepositoryOpenFlags};
use serde::Serialize;
use serde_json::{json, Value};
use std::{
    ffi::OsStr,
    fs,
    io::Write,
    path::{Path, PathBuf},
};

pub fn open(root: &Path) -> Outcome<Option<Repository>> {
    match fs::symlink_metadata(root.join(".git")) {
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(error.into()),
        Ok(entry) if entry.is_symlink() => return Err(invalid("不支持符号链接形式的 .git 目录")),
        _ => {}
    }
    let repo = Repository::open_ext(
        root,
        RepositoryOpenFlags::NO_SEARCH,
        std::iter::empty::<&OsStr>(),
    )
    .map_err(|e| {
        fail(
            "GIT_INVALID_REPOSITORY",
            format!("无法打开工作区的 Git 仓库：{e}"),
        )
    })?;
    if repo.workdir().map(fs::canonicalize).transpose()? != Some(fs::canonicalize(root)?) {
        return Err(invalid("仓库工作树与当前工作区不匹配"));
    }
    Ok(Some(repo))
}

pub fn checked_path(repo: &Repository, relative: &str) -> Outcome<PathBuf> {
    if relative.contains(['\\', '\0', ':'])
        || relative
            .split('/')
            .any(|s| matches!(s, "" | "." | "..") || s.eq_ignore_ascii_case(".git"))
    {
        return Err(invalid("请选择工作区内的文件"));
    }
    let mut target = repo
        .workdir()
        .ok_or_else(|| invalid("缺少工作目录"))?
        .to_owned();
    for part in relative.split('/') {
        target.push(part);
        match fs::symlink_metadata(&target) {
            Ok(meta) if meta.is_symlink() => return Err(invalid("不能通过符号链接读写文件")),
            Err(error) if error.kind() != std::io::ErrorKind::NotFound => return Err(error.into()),
            _ => {}
        }
    }
    if target.is_dir() {
        return Err(invalid("请选择单个文件"));
    }
    Ok(target)
}

pub fn write_ignore_rules(root: &Path, rules: &[&str], name: &str) -> Outcome<()> {
    let path = root.join(".gitignore");
    let existing = match fs::symlink_metadata(&path) {
        Ok(meta) if meta.is_file() => fs::read_to_string(&path)?,
        Ok(_) => return Err(invalid(".gitignore 必须是普通文件")),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => String::new(),
        Err(error) => return Err(error.into()),
    };
    let missing = rules
        .iter()
        .copied()
        .filter(|rule| !existing.lines().any(|line| line.trim() == *rule))
        .collect::<Vec<_>>();
    if !missing.is_empty() {
        let mut output = fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(path)?;
        let newline = if existing.is_empty() || existing.ends_with('\n') {
            ""
        } else {
            "\n"
        };
        writeln!(
            output,
            "{newline}# {name} local data\n{}",
            missing.join("\n")
        )?;
    }
    Ok(())
}

pub fn empty_status() -> Value {
    json!({"isEnabled":false,"currentRef":null,"head":null,"branches":[],"hasVersions":false,"hasChanges":false,"files":[]})
}

pub fn status(repo: &Repository) -> Outcome<Value> {
    let files = read_status_files(repo)?;
    let head = head_commit(repo)?.map(|commit| commit.id());
    let branch = if repo.head_detached()? {
        head.map(short_oid)
    } else {
        repo.find_reference("HEAD")?
            .symbolic_target()?
            .and_then(|s| s.strip_prefix("refs/heads/"))
            .map(str::to_owned)
    };
    Ok(json!({
        "isEnabled": true, "head":head.map(|id| id.to_string()), "currentRef":branch,
        "branches":list_local_branches(repo)?, "hasVersions":head.is_some(), "hasChanges":!files.is_empty(),"files":files,
    }))
}

pub fn create_branch(repo: &Repository, name: &str) -> Outcome<Value> {
    let name = normalize_branch_name(name).map_err(invalid)?;
    let commit = head_commit(repo)?.ok_or_else(|| invalid("请先提交一次，再创建分支"))?;
    repo.branch(&name, &commit, false)
        .map_err(|e| format!("无法创建分支：{e}"))?;
    repo.set_head(&branch_ref_name(&name))?;
    status(repo)
}

// set_head also checks this, but by then checkout_tree would have updated the working files.
fn ensure_branch_available(repo: &Repository, reference: &str) -> Outcome<()> {
    let check = |other: Repository| -> Outcome<()> {
        if other.find_reference("HEAD")?.symbolic_target()? == Some(reference) {
            return Err(fail("BRANCH_IN_USE", "该分支已在另一个工作树中使用"));
        }
        Ok(())
    };
    if repo.is_worktree() {
        check(Repository::open(repo.commondir())?)?;
    }
    for name in repo.worktrees()?.iter() {
        let name = name?.ok_or_else(|| invalid("无法读取工作树名称"))?;
        let tree = repo.find_worktree(name)?;
        check(Repository::open_from_worktree(&tree)?)?;
    }
    Ok(())
}

pub fn switch_branch(repo: &Repository, name: &str) -> Outcome<Value> {
    let name = normalize_branch_name(name).map_err(invalid)?;
    let branch = repo
        .find_branch(&name, BranchType::Local)
        .map_err(|e| format!("无法找到分支：{e}"))?;
    if branch.is_head() {
        return status(repo);
    }
    if !read_status_files(repo)?.is_empty() {
        return Err(fail("WORKTREE_DIRTY", "切换分支前请先提交或清理当前变更"));
    }
    ensure_branch_available(repo, &branch_ref_name(&name))?;
    let target = branch.get().peel_to_commit()?;
    let mut checkout = git2::build::CheckoutBuilder::new();
    checkout.safe().overwrite_ignored(false);
    repo.checkout_tree(target.as_object(), Some(&mut checkout))
        .map_err(|e| format!("无法更新工作区文件：{e}"))?;
    repo.set_head(&branch_ref_name(&name))?;
    status(repo)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct WorkspaceVersionBranch {
    name: String,
    short_head: Option<String>,
    is_current: bool,
}

fn list_local_branches(repo: &Repository) -> Result<Vec<WorkspaceVersionBranch>, String> {
    let mut branches = Vec::new();
    let branch_iter = repo
        .branches(Some(BranchType::Local))
        .map_err(|error| format!("无法读取分支列表：{error}"))?;

    for branch_result in branch_iter {
        let (branch, _) = branch_result.map_err(|error| format!("无法读取分支：{error}"))?;
        let Some(name) = branch
            .name()
            .map_err(|error| format!("无法读取分支名称：{error}"))?
        else {
            continue;
        };
        branches.push(WorkspaceVersionBranch {
            name: name.to_string(),
            short_head: branch.get().target().map(short_oid),
            is_current: branch.is_head(),
        });
    }

    branches.sort_by(|left, right| {
        right
            .is_current
            .cmp(&left.is_current)
            .then_with(|| left.name.to_lowercase().cmp(&right.name.to_lowercase()))
            .then(left.name.cmp(&right.name))
    });
    Ok(branches)
}

pub fn normalize_branch_name(branch_name: &str) -> Result<String, String> {
    let branch_name = branch_name.trim();
    if branch_name.is_empty() {
        return Err("分支名称不能为空".to_string());
    }
    if branch_name.starts_with('-')
        || branch_name == "HEAD"
        || branch_name.chars().any(char::is_whitespace)
    {
        return Err("分支名称不能包含空白字符或使用 HEAD".to_string());
    }

    let ref_name = branch_ref_name(branch_name);
    if !Reference::is_valid_name(&ref_name) {
        return Err("分支名称不是有效的 Git 分支名".to_string());
    }

    Ok(branch_name.to_string())
}

fn branch_ref_name(branch_name: &str) -> String {
    format!("refs/heads/{branch_name}")
}

pub fn head_commit(repo: &Repository) -> Outcome<Option<git2::Commit<'_>>> {
    match repo.head() {
        Ok(head) => Ok(Some(head.peel_to_commit()?)),
        Err(error) if error.code() == ErrorCode::UnbornBranch => Ok(None),
        Err(error) => Err(error.into()),
    }
}
pub fn short_oid(oid: Oid) -> String {
    oid.to_string().chars().take(8).collect()
}
