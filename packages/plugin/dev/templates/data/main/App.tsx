import { useEffect, useState } from "react";
import { getApplicationHost } from "@mewvis/plugin-sdk/browser";
import { Button } from "design-system/components/ui/button";
import { Checkbox } from "design-system/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "design-system/components/ui/dialog";
import { Input } from "design-system/components/ui/input";
import { SegmentedControl } from "design-system/components/segmented-control";
import { loadTasks, saveTasks, type Task } from "./repository";
import "./styles.css";

const filters = { all: "全部", open: "待完成", done: "已完成" };
const App = () => {
  const [tasks, setTasks] = useState<Task[]>();
  const [filter, setFilter] = useState<keyof typeof filters>("all");
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<Task>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    loadTasks()
      .then((items) => {
        if (active) setTasks(items);
      })
      .catch((err) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, []);

  if (!tasks)
    return (
      <main className="tasks" role="status">
        {error || "正在读取清单…"}
      </main>
    );

  const completed = tasks.filter((task) => task.done).length;
  const visible = tasks.filter(
    (task) =>
      (filter === "all" || task.done === (filter === "done")) &&
      task.title.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const commit = async (next: Task[]) => {
    setSaving(true);
    setError("");
    try {
      await saveTasks(next);
      setTasks(next);
      if (draft && !draft.id) {
        setFilter("all");
        setQuery("");
      }
      setDraft(undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存失败，请重试。");
    } finally {
      setSaving(false);
    }
  };
  const open = (task: Task) => {
    setError("");
    setDraft(task);
  };

  const submit = () => {
    const title = draft?.title.trim();
    if (!title || !draft || saving) return;
    void commit(
      draft.id
        ? tasks.map((task) => (task.id === draft.id ? { ...draft, title } : task))
        : [{ ...draft, id: crypto.randomUUID(), title }, ...tasks],
    );
  };

  return (
    <main className="tasks">
      <header>
        <div>
          <h1>{getApplicationHost().getHost()?.application.name || "待办清单"}</h1>
          <p>
            待完成 {tasks.length - completed} · 已完成 {completed}
          </p>
        </div>
        <Button disabled={saving} onClick={() => open({ id: "", title: "", done: false })}>
          添加待办
        </Button>
      </header>
      <div className="toolbar">
        <SegmentedControl label="完成状态" options={filters} value={filter} onChange={setFilter} />
        <Input
          type="search"
          placeholder="搜索待办"
          aria-label="搜索待办"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {!draft && error && <p role="alert">{error}</p>}
      <ul>
        {visible.map((task) => (
          <li key={task.id}>
            <Checkbox
              checked={task.done}
              disabled={saving}
              aria-label={task.title}
              onCheckedChange={(done) =>
                void commit(tasks.map((t) => (t.id === task.id ? { ...t, done: done === true } : t)))
              }
            />
            <span className={task.done ? "done" : ""}>{task.title}</span>
            <Button variant="ghost" size="sm" disabled={saving} onClick={() => open(task)}>
              编辑
            </Button>
          </li>
        ))}
      </ul>
      {!visible.length && (
        <p className="empty">{tasks.length ? "没有符合条件的待办" : "清单还是空的，添加第一条待办吧。"}</p>
      )}
      <Dialog
        open={!!draft}
        onOpenChange={(value) => {
          if (!value && !saving) setDraft(undefined);
        }}
      >
        {draft && (
          <DialogContent>
            <DialogTitle>{draft.id ? "编辑待办" : "添加待办"}</DialogTitle>
            <DialogDescription className="sr-only">输入待办内容后保存。</DialogDescription>
            <div role="form" aria-label="待办编辑">
              <Input
                autoFocus
                aria-label="待办内容"
                placeholder="接下来要做什么？"
                required
                maxLength={160}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) submit();
                }}
                disabled={saving}
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              />
              {error && <p role="alert">{error}</p>}
              <DialogFooter>
                {draft.id && (
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={saving}
                    onClick={() => void commit(tasks.filter((t) => t.id !== draft.id))}
                  >
                    删除
                  </Button>
                )}
                <Button onClick={submit} disabled={!draft.title.trim()} loading={saving}>
                  保存
                </Button>
              </DialogFooter>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </main>
  );
};
export default App;
