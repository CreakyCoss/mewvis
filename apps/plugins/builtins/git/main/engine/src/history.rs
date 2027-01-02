use crate::{
    changes::path_to_display_string,
    invalid,
    repository::{checked_path, head_commit, normalize_branch_name, short_oid},
    Outcome,
};
use git2::{BranchType, Delta, Diff, DiffDelta, DiffFindOptions, DiffFormat, Repository, Sort};
use serde_json::{json, Value};
use std::path::Path;

const DEFAULT_HISTORY_LIMIT: usize = 30;

pub fn versions(repo: &Repository, branch_name: Option<&str>) -> Outcome<Value> {
    let id = if let Some(name) = branch_name.filter(|s| !s.is_empty()) {
        let name = normalize_branch_name(name).map_err(invalid)?;
        repo.find_branch(&name, BranchType::Local)?
            .get()
            .peel_to_commit()?
            .id()
    } else if let Some(head) = head_commit(repo)? {
        head.id()
    } else {
        return Ok(json!([]));
    };
    let mut revwalk = repo.revwalk()?;
    revwalk.set_sorting(Sort::TIME | Sort::TOPOLOGICAL)?;
    revwalk.push(id)?;
    let mut versions = Vec::new();
    for oid in revwalk.take(DEFAULT_HISTORY_LIMIT) {
        versions.push(serialize_version(&repo.find_commit(oid?)?));
    }
    Ok(Value::Array(versions))
}

pub fn serialize_version(commit: &git2::Commit<'_>) -> Value {
    json!({
        "id":commit.id().to_string(),"shortId":short_oid(commit.id()),
        "summary":commit.summary().ok().flatten().unwrap_or("未命名版本"),
        "authorName":commit.author().name().unwrap_or("Unknown"),
        "timestamp":commit.time().seconds().saturating_mul(1000),
    })
}

fn commit_diff<'a>(repo: &'a Repository, id: &str) -> Outcome<Diff<'a>> {
    if !(4..=40).contains(&id.len()) || !id.bytes().all(|c| c.is_ascii_hexdigit()) {
        return Err(invalid("versionId 必须是提交 ID"));
    }
    let commit = repo
        .revparse_single(id)?
        .into_commit()
        .map_err(|_| invalid("请选择提交型版本"))?;
    let tree = commit.tree()?;
    let parent = commit_parent_tree(&commit)?;
    let mut diff = repo.diff_tree_to_tree(parent.as_ref(), Some(&tree), None)?;
    let mut options = DiffFindOptions::new();
    options.renames(true);
    diff.find_similar(Some(&mut options))?;
    Ok(diff)
}

pub fn files(repo: &Repository, id: &str) -> Outcome<Value> {
    let diff = commit_diff(repo, id)?;
    let files=diff.deltas().filter_map(|delta|{
        let path=diff_delta_display_path(&delta)?;
        Some(json!({"path":path,"previousPath":diff_delta_previous_path(&delta,&path),"status":diff_delta_status_kind(delta.status())}))
    }).collect();
    Ok(Value::Array(files))
}

pub fn diff(repo: &Repository, id: &str, path: &str) -> Outcome<Value> {
    let diff = commit_diff(repo, id)?;
    patch(&diff, path)
}

pub fn patch(diff: &Diff<'_>, path: &str) -> Outcome<Value> {
    let mut patch = String::new();
    let mut selected = false;
    diff.print(DiffFormat::Patch, |delta, _hunk, line| {
        if line.origin() == 'F' {
            selected = diff_delta_display_path(&delta).as_deref() == Some(path);
        }
        if selected {
            if matches!(line.origin(), '+' | '-' | ' ') {
                patch.push(line.origin());
            }
            patch.push_str(&String::from_utf8_lossy(line.content()));
        }
        true
    })?;
    Ok(json!({"path":path,"patch":patch}))
}

pub fn restore(repo: &Repository, id: &str, path: &str) -> Outcome<()> {
    checked_path(repo, path)?;
    let diff = commit_diff(repo, id)?;
    let delta = diff
        .deltas()
        .find(|delta| diff_delta_display_path(delta).as_deref() == Some(path))
        .ok_or_else(|| invalid("提交中没有该文件"))?;
    let commit = repo.revparse_single(id)?.peel_to_commit()?;
    let source = if delta.status() == Delta::Deleted {
        commit.parent(0)?
    } else {
        commit
    };
    let tree = source.tree()?;
    let entry = tree.get_path(Path::new(path))?;
    if !matches!(entry.filemode(), 0o100644 | 0o100755) {
        return Err(invalid("只支持恢复普通文件"));
    }
    // Let libgit2 write the blob and mode, without changing HEAD or the real index.
    let mut checkout = git2::build::CheckoutBuilder::new();
    checkout
        .force()
        .disable_pathspec_match(true)
        .update_index(false)
        .path(path);
    repo.checkout_tree(tree.as_object(), Some(&mut checkout))?;
    Ok(())
}

fn commit_parent_tree<'repo>(
    commit: &git2::Commit<'repo>,
) -> Result<Option<git2::Tree<'repo>>, String> {
    if commit.parent_count() == 0 {
        return Ok(None);
    }

    let parent = commit
        .parent(0)
        .map_err(|error| format!("无法读取父提交：{error}"))?;
    parent
        .tree()
        .map(Some)
        .map_err(|error| format!("无法读取父提交文件树：{error}"))
}

fn diff_delta_display_path(delta: &DiffDelta<'_>) -> Option<String> {
    let file = if delta.status() == Delta::Deleted {
        delta.old_file()
    } else {
        delta.new_file()
    };

    file.path()
        .or_else(|| delta.old_file().path())
        .map(path_to_display_string)
}

fn diff_delta_previous_path(delta: &DiffDelta<'_>, path: &str) -> Option<String> {
    delta
        .old_file()
        .path()
        .map(path_to_display_string)
        .filter(|previous_path| previous_path != path)
}

fn diff_delta_status_kind(status: Delta) -> &'static str {
    match status {
        Delta::Added => "added",
        Delta::Deleted => "deleted",
        Delta::Renamed => "renamed",
        Delta::Typechange => "typechange",
        Delta::Conflicted => "conflicted",
        _ => "modified",
    }
}
