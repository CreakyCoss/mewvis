import { useEffect, useMemo, useState } from "react";
import "./styles.css";
import { bootstrap } from "./bootstrap";
import { ProjectLibraryPage, type Launch } from "./projects/ProjectLibraryPage";
import type { Content } from "./projects/project";
import { assetReader } from "./projects/assets";
import { createEditSession, type EditSession } from "./workbench/edit-session";
import { createRunSession, type RunSession } from "./play/run-session";
import type { TestRun } from "./play/retest";
import { PlayPage } from "./play/PlayPage";
import { WorkbenchPage } from "./workbench/WorkbenchPage";

type Preview = {
  template: NonNullable<Launch["template"]>;
  content: Content;
  run: RunSession;
};
type Workspace = {
  session: EditSession;
  initialTest?: TestRun;
  initialFull?: boolean;
  initialLive?: boolean;
  resume?: boolean;
  recovered?: string;
};

export default function App() {
  const [services] = useState(bootstrap);
  const [stack, edit] = useState<Workspace[]>([]);
  const [previews, keep] = useState<Preview[]>([]);
  const [playing, play] = useState<string>();
  const [returnToProject, select] = useState<string>();
  const preview = previews.find((p) => p.template.key === playing);
  const workspace = stack[0];
  const reader = useMemo(
    () => assetReader(preview?.content.assets ?? []),
    [preview?.content],
  );
  const { editor, renderer } = services;

  useEffect(() => {
    // Inactive projects have no mounted workbench or running clock. They still
    // own their edit history, including any changes awaiting a first save.
    const suspended = stack.slice(1);
    const unload = (e: BeforeUnloadEvent) => {
      if (!suspended.some((w) => w.session.read().dirty)) return;
      for (const w of suspended) void w.session.flush();
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", unload);
    return () => window.removeEventListener("beforeunload", unload);
  }, [stack]);

  function start(
    content: Content,
    { opened, play: tryFirst, recovered, readOnly, template }: Launch,
  ) {
    const last =
      template && previews.find((p) => p.template.key === template.key);
    select(undefined);
    if (template && tryFirst) {
      const run = last?.run ?? createRunSession(editor, content);
      if (last) run.pause(false);
      else previews.find((p) => p.template.id === template.id)?.run.dispose();
      keep([
        { template, content, run },
        ...previews.filter((p) => p.template.id !== template.id),
      ]);
      play(template.key);
      return;
    }
    const session = createEditSession(editor, {
      ...services,
      content,
      opened,
      readOnly,
      recovered: !!recovered,
    });
    const run =
      last?.run ??
      (tryFirst && session.read().canPlay
        ? createRunSession(editor, content)
        : undefined);
    if (last) {
      last.run.pause(false);
      keep(previews.filter((p) => p !== last));
    }
    play(undefined);
    edit([
      {
        session,
        initialTest: run ? { session: run } : undefined,
        initialFull: !!tryFirst,
        initialLive: !!last,
        recovered,
      },
    ]);
  }
  function resume(next: Workspace[]) {
    if (next[0]?.resume) next[0].initialTest?.session.pause(false);
    edit(next);
  }

  return (
    <div className="gs-app">
      <ProjectLibraryPage
        {...services}
        visible={!preview && !workspace}
        returnToProject={returnToProject}
        previews={previews.map((p) => ({
          ...p.template,
          content: p.content,
          started: p.run.read().canRewind,
        }))}
        start={start}
      />
      {preview && (
        <PlayPage
          session={preview.run}
          reader={reader}
          Player={renderer.Player}
          title={preview.content.game.title}
          previousVersion={false}
          template={{
            label: preview.template.label,
            steps: preview.template.steps,
            adapt: () => start(preview.content, { template: preview.template }),
          }}
          back={() => {
            preview.run.pause();
            play(undefined);
          }}
          restart={() => {
            const run = createRunSession(editor, preview.content);
            preview.run.dispose();
            keep(previews.map((p) => (p === preview ? { ...p, run } : p)));
          }}
        />
      )}
      {workspace && (
        <WorkbenchPage
          key={workspace.session.read().stamp.sessionId}
          PlayPage={PlayPage}
          {...workspace}
          {...services}
          others={stack.slice(1).map((w) => w.session)}
          switchProject={(next, { test, live }) => {
            const parked = stack.slice(1);
            const target =
              "workspace" in next
                ? {
                    session: createEditSession(editor, {
                      ...services,
                      content: next.content,
                      opened: next,
                    }),
                  }
                : parked.find((w) => w.session === next);
            if (!target) return;
            const running = !!test && live && !test.session.read().paused;
            test?.session.pause();
            void workspace.session.flush();
            resume([
              target,
              {
                ...workspace,
                initialFull: false,
                initialLive: live,
                initialTest: test,
                resume: running,
              },
              ...parked.filter((w) => w !== target),
            ]);
          }}
          leave={() => {
            if (stack.length === 1)
              select(workspace.session.read().binding?.workspace.id);
            resume(stack.slice(1));
          }}
        />
      )}
    </div>
  );
}
