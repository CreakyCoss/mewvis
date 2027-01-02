use crate::{
    fail,
    history::{patch, serialize_version},
    invalid,
    repository::{checked_path, head_commit},
    Outcome,
};
use git2::{DiffOptions, Index, Repository, Signature, Status, StatusEntry, StatusOptions};
use serde::Serialize;
use serde_json::Value;
use std::{collections::HashSet, fs, path::Path};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileStatus {
    path: String,
    previous_path: Option<String>,
    status: String,
    is_staged: bool,
}

pub fn diff(repo: &Repository, relative_path: &str) -> Outcome<Value> {
    checked_path(repo, relative_path)?;
    let mut options = DiffOptions::new();
    options
        .pathspec(relative_path)
        .disable_pathspec_match(true)
        .include_untracked(true)
        .recurse_untracked_dirs(true)
        .show_untracked_content(true)
        .update_index(false);
    let head = head_commit(repo)?.map(|commit| commit.tree()).transpose()?;
    let diff = repo.diff_tree_to_workdir_with_index(head.as_ref(), Some(&mut options))?;
    patch(&diff, relative_path)
}

fn remove_index_path(index: &mut Index, path: &Path) -> Outcome<()> {
    if index.get_path(path, 0).is_some() {
        index.remove_path(path)?;
    }
    Ok(())
}

pub fn commit(
    repo: &Repository,
    message: &str,
    paths: Option<Vec<String>>,
    name: &str,
    email: &str,
) -> Outcome<Value> {
    if message.is_empty() {
        return Err(invalid("提交说明不能为空"));
    }
    if repo.state() != git2::RepositoryState::Clean {
        return Err(invalid("请先完成当前仓库操作"));
    }
    let changes = read_status_files(repo)?;
    let selected = paths.map(|paths| paths.into_iter().collect::<HashSet<_>>());
    let files = changes
        .iter()
        .filter(|file| selected.as_ref().is_none_or(|s| s.contains(&file.path)))
        .collect::<Vec<_>>();
    if selected.is_some_and(|s| s.len() != files.len()) {
        return Err(invalid("所选文件已发生变化，请刷新后重试"));
    }
    if files.is_empty() {
        return Err(fail("NO_CHANGES", "没有可提交的文件变更"));
    }

    // Prepare the commit from HEAD in an in-memory index. Keep unrelated staged blobs intact.
    let parent = head_commit(repo)?;
    let mut snapshot = Index::new()?;
    if let Some(head) = &parent {
        snapshot.read_tree(&head.tree()?)?;
    }
    let mut index = repo.index()?;
    if index.has_conflicts() {
        return Err(invalid("请先解决冲突再提交"));
    }
    for file in files {
        if let Some(old) = &file.previous_path {
            checked_path(repo, old)?;
            remove_index_path(&mut snapshot, Path::new(old))?;
            remove_index_path(&mut index, Path::new(old))?;
        }
        let target = checked_path(repo, &file.path)?;
        let path = Path::new(&file.path);
        if target.try_exists()? {
            index.add_path(path)?;
            let entry = index
                .get_path(path, 0)
                .ok_or_else(|| invalid("无法读取所选文件的索引"))?;
            snapshot.add(&entry)?;
        } else {
            remove_index_path(&mut snapshot, path)?;
            remove_index_path(&mut index, path)?;
        }
    }
    let tree_id = snapshot.write_tree_to(repo)?;
    if parent
        .as_ref()
        .is_some_and(|head| head.tree_id() == tree_id)
    {
        return Err(fail("NO_CHANGES", "没有可提交的文件变更"));
    }
    let signature = repo.signature().or_else(|_| Signature::now(name, email))?;
    let tree = repo.find_tree(tree_id)?;
    let parents = parent.iter().collect::<Vec<_>>();
    let oid = repo
        .commit(
            Some("HEAD"),
            &signature,
            &signature,
            message,
            &tree,
            &parents,
        )
        .map_err(|e| format!("无法提交变更：{e}"))?;
    index
        .write()
        .map_err(|e| format!("已提交变更，无法同步暂存区：{e}"))?;
    Ok(serialize_version(&repo.find_commit(oid)?))
}

pub fn discard(repo: &Repository, path: &str) -> Outcome<()> {
    let dest = checked_path(repo, path)?;
    let file = read_status_files(repo)?
        .into_iter()
        .find(|file| file.path == path)
        .ok_or_else(|| invalid("该文件没有可撤销的修改"))?;
    if file.status == "conflicted" {
        return Err(invalid("请先解决冲突"));
    }
    let target = file.previous_path.as_deref().unwrap_or(path);
    checked_path(repo, target)?;
    let tree = head_commit(repo)?.map(|commit| commit.tree()).transpose()?;
    let original = match tree
        .as_ref()
        .map(|tree| tree.get_path(Path::new(target)))
        .transpose()
    {
        Ok(entry) => entry,
        Err(err) if err.code() == git2::ErrorCode::NotFound => None,
        Err(err) => return Err(err.into()),
    };
    if let Some(entry) = original {
        if !matches!(entry.filemode(), 0o100644 | 0o100755) {
            return Err(invalid("只支持撤销普通文件"));
        }
        let mut checkout = git2::build::CheckoutBuilder::new();
        checkout.force().disable_pathspec_match(true).path(target);
        repo.checkout_head(Some(&mut checkout))?;
        if target == path {
            return Ok(());
        }
    }
    if file.is_staged {
        let mut index = repo.index()?;
        remove_index_path(&mut index, Path::new(path))?;
        index.write()?;
    }
    if dest.try_exists()? {
        fs::remove_file(dest)?;
    }
    Ok(())
}

pub fn read_status_files(repo: &Repository) -> Result<Vec<FileStatus>, String> {
    let mut options = StatusOptions::new();
    options
        .include_untracked(true)
        .recurse_untracked_dirs(true)
        .include_ignored(false)
        .renames_head_to_index(true)
        .renames_index_to_workdir(false)
        .update_index(false);

    let entries = repo
        .statuses(Some(&mut options))
        .map_err(|error| format!("无法读取版本状态：{error}"))?;
    let mut files = entries
        .iter()
        .filter_map(serialize_status_entry)
        .collect::<Vec<_>>();
    files.sort_by(|left, right| {
        left.path
            .to_lowercase()
            .cmp(&right.path.to_lowercase())
            .then(left.path.cmp(&right.path))
    });

    Ok(files)
}

fn serialize_status_entry(entry: StatusEntry<'_>) -> Option<FileStatus> {
    let status = entry.status();
    if status.is_empty() || status.is_ignored() {
        return None;
    }

    let path = status_entry_path(&entry)?;
    let previous_path = status_entry_previous_path(&entry, &path);
    let kind = status_kind(status).to_string();
    Some(FileStatus {
        path,
        previous_path,
        status: kind,
        is_staged: has_index_status(status),
    })
}

fn status_entry_path(entry: &StatusEntry<'_>) -> Option<String> {
    entry
        .head_to_index()
        .and_then(|delta| delta.new_file().path().or_else(|| delta.old_file().path()))
        .or_else(|| {
            entry
                .index_to_workdir()
                .and_then(|delta| delta.new_file().path().or_else(|| delta.old_file().path()))
        })
        .map(path_to_display_string)
}

fn status_entry_previous_path(entry: &StatusEntry<'_>, path: &str) -> Option<String> {
    entry
        .head_to_index()
        .and_then(|delta| delta.old_file().path())
        .or_else(|| {
            entry
                .index_to_workdir()
                .and_then(|delta| delta.old_file().path())
        })
        .map(path_to_display_string)
        .filter(|previous_path| previous_path != path)
}

fn status_kind(status: Status) -> &'static str {
    if status.contains(Status::CONFLICTED) {
        "conflicted"
    } else if status.contains(Status::INDEX_RENAMED) || status.contains(Status::WT_RENAMED) {
        "renamed"
    } else if status.contains(Status::INDEX_TYPECHANGE) || status.contains(Status::WT_TYPECHANGE) {
        "typechange"
    } else if status.contains(Status::INDEX_DELETED) || status.contains(Status::WT_DELETED) {
        "deleted"
    } else if status.contains(Status::INDEX_NEW) {
        "added"
    } else if status.contains(Status::WT_NEW) {
        "untracked"
    } else {
        "modified"
    }
}

fn has_index_status(status: Status) -> bool {
    status.contains(Status::INDEX_NEW)
        || status.contains(Status::INDEX_MODIFIED)
        || status.contains(Status::INDEX_DELETED)
        || status.contains(Status::INDEX_RENAMED)
        || status.contains(Status::INDEX_TYPECHANGE)
}

pub fn path_to_display_string(path: &Path) -> String {
    path.to_string_lossy().replace('\\', "/")
}
