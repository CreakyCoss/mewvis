import { writeClipboardText } from "@mewvis/app-sdk/browser";
import { CircleHelp, Gamepad2, Layers3 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import appIcon from "../../assets/icon-sandbox.png";
import { SceneEditor } from "../editor";
import { Playground, type PlaygroundGameId } from "./playground/Playground";
import type { TemplateId } from "../game-design/registry";
import { frameworkWorkspace } from "./registry/workspaces";
import { Modal } from "./ui/components/Modal";
import "./styles/index.css";
import { IncompatibleDataNotice } from "./projects/components/IncompatibleDataNotice";
import { ProjectCreateForm } from "./projects/components/ProjectForms";
import { ProjectLibrary } from "./projects/components/ProjectLibrary";
import { IncompatibleDataError } from "./projects/incompatible";
import {
  initialWorkspace,
  type AnyProject,
  type DesignModel,
  type Workspace,
} from "./projects/model";
import { projectRepository } from "./projects/repository";
export default function App() {
  const [workspace, setWorkspace] = useState<Workspace<DesignModel>>(() =>
    initialWorkspace<DesignModel>(),
  );
  const [active, setActive] = useState<AnyProject | null>(null),
    [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [revision, setRevision] = useState(0);
  const [preset, setPreset] = useState<TemplateId>();
  const [editorOpen, setEditorOpen] = useState(false);
  const editorButton = useRef<HTMLButtonElement>(null);
  const [modal, setModal] = useState<"project" | "help" | null>(null);
  const [home, setHome] = useState<"library" | "playground" | PlaygroundGameId>(
    "library",
  );
  const inLibrary = home === "library";
  useEffect(() => {
    if (!inLibrary) return;
    let live = true;
    setReady(false);
    void projectRepository()
      .list()
      .then((w) => {
        if (live) {
          setWorkspace(w);
          setReady(true);
        }
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [revision, inLibrary]);
  function accepted(p: AnyProject) {
    setActive(p);
    setModal(null);
    setError("");
  }
  async function open(id?: string) {
    setBusy(true);
    setError("");
    try {
      const p = id ? workspace.projects.find((p) => p.id === id) : null;
      const loaded = p
        ? await projectRepository().reload(p)
        : await projectRepository().open();
      if (loaded) accepted(loaded);
    } catch (e) {
      if (e instanceof IncompatibleDataError)
        setWorkspace((w) => ({
          ...w,
          incompatible: [
            ...w.incompatible.filter((item) => item.path !== e.item.path),
            e.item,
          ],
        }));
      else setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function exit() {
    setActive(null);
    setHome("library");
    setRevision((n) => n + 1);
  }
  if (active) {
    const Workspace = frameworkWorkspace(active);
    return <Workspace key={active.id} initialProject={active} onExit={exit} />;
  }
  if (editorOpen) {
    return (
      <SceneEditor
        copyText={writeClipboardText}
        close={() => {
          setEditorOpen(false);
          requestAnimationFrame(() => editorButton.current?.focus());
        }}
      />
    );
  }
  return (
    <div className="lab-app library-home">
      <header className="lab-header">
        <div className="lab-brand">
          <img className="lab-brand-icon" src={appIcon} alt="" />
          <strong>游戏沙盘</strong>
        </div>
        <nav className="library-navigation" aria-label="游戏沙盘导航">
          <button
            className="button"
            aria-current={inLibrary ? "page" : undefined}
            disabled={busy}
            onClick={() => setHome("library")}
          >
            项目库
          </button>
          <button
            className={inLibrary ? "button primary" : "button"}
            aria-current={!inLibrary ? "page" : undefined}
            disabled={busy}
            onClick={() => setHome("playground")}
          >
            <Gamepad2 size={16} aria-hidden="true" />
            全部玩法
          </button>
        </nav>
        <div className="header-actions">
          {inLibrary && (
            <button
              type="button"
              className="button"
              ref={editorButton}
              aria-label="试用场景编辑器"
              title="试用场景编辑器"
              disabled={busy}
              onClick={() => setEditorOpen(true)}
            >
              <Layers3 size={16} aria-hidden="true" />
              <span>试用场景编辑器</span>
            </button>
          )}
          <button
            className="button"
            aria-label="使用指南"
            onClick={() => setModal("help")}
          >
            <CircleHelp size={16} aria-hidden="true" />
            <span>使用指南</span>
          </button>
        </div>
      </header>
      <div className="lab-shell">
        <main className="lab-main" inert={busy}>
          {inLibrary ? (
            <>
              {error && (
                <p className="form-error" role="alert">
                  {error}
                </p>
              )}
              <IncompatibleDataNotice
                items={workspace.incompatible}
                remove={(id) => projectRepository().deleteIncompatible(id)}
                done={() => setRevision((n) => n + 1)}
                disabled={!ready || busy}
              />
              <ProjectLibrary
                projects={workspace.projects}
                ready={ready && !busy}
                create={() => {
                  setPreset(undefined);
                  setModal("project");
                }}
                open={(id) => void open(id)}
                attach={() => void open()}
                reload={() => setRevision((n) => n + 1)}
                errors={workspace.errors}
              />
            </>
          ) : (
            <Playground
              gameId={home === "playground" ? "" : home}
              select={(id) => setHome(id || "playground")}
              copyPreset={(id) => {
                setPreset(id);
                setModal("project");
              }}
            />
          )}
        </main>
      </div>
      {modal === "project" && (
        <Modal title="新建策划项目" busy={busy} close={() => setModal(null)}>
          <ProjectCreateForm
            initialPreset={preset}
            created={accepted}
            close={() => setModal(null)}
            busyChanged={setBusy}
            beforeCreate={async () => {}}
          />
        </Modal>
      )}
      {modal === "help" && (
        <Modal title="按游戏类型开始策划" close={() => setModal(null)}>
          <div className="help-content">
            <p>首页的「全部玩法」可以直接开始临时试玩，离开对局后清空进度。</p>
            <p>
              先选择游戏类型，再选择要验证的玩法框架。空白项目没有预填内容，示例只作为可选起点。
            </p>
            <p>
              卡牌、回合资源经营、文字冒险和棋盘经济使用各自的规则编辑与试玩场景。每个框架都明确列出支持范围。
            </p>
            <p>
              内容会保存到所选项目目录。就绪检查通过后可以人工试玩，运行记录冻结规则和模拟器版本；修改草稿不会改写旧记录。
            </p>
            <p>
              棋盘经济支持双人试玩和冻结回放。自动实验用于分析已支持的数值机制，叙事体验仍需人工试玩判断。
            </p>
            <button
              className="button primary"
              onClick={() => {
                setHome("library");
                setModal(null);
              }}
            >
              开始策划
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
