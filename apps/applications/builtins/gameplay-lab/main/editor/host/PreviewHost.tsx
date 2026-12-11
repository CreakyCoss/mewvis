import { useMemo, useState, type ComponentType } from "react";
import type { BehaviorRegistry } from "../core/behaviors/registry";
import type { ComponentRegistry } from "../core/components/registry";
import {
  createRun,
  dispatch,
  runAction,
  type Run,
} from "../core/runtime/session";
import type { Scene } from "../core/scene/model";
import { parseScene } from "../core/scene/parse";
import { PreviewPage } from "./PreviewPage";
import type { PreviewPageProps } from "./types";

interface PreviewProps {
  initialView?: string;
  registry: ComponentRegistry;
  behaviors: BehaviorRegistry;
  Page?: ComponentType<PreviewPageProps>;
}

export function PreviewHost({
  scene,
  ...props
}: PreviewProps & { scene: unknown }) {
  const { registry, behaviors } = props;
  const result = useMemo(
    () => parseScene(scene, { components: registry, behaviors }),
    [scene, registry, behaviors],
  );
  if (!result.ok) {
    return (
      <main className="empty-view" role="alert">
        <h2>场景校验失败</h2>
        <p>{result.message}</p>
        <code>{result.path}</code>
      </main>
    );
  }
  return <RunningPreview {...props} scene={result.scene} />;
}

function RunningPreview({
  scene,
  initialView,
  registry,
  behaviors,
  Page = PreviewPage,
}: PreviewProps & { scene: Scene }) {
  const initialRun = useMemo(
    () => createRun(scene, behaviors),
    [scene, behaviors],
  );
  const [session, setSession] = useState<{ initial: Run; run: Run }>();
  const run = session?.initial === initialRun ? session.run : initialRun;
  function updateRun(update: (current: Run) => Run) {
    setSession((previous) => ({
      initial: initialRun,
      run: update(previous?.initial === initialRun ? previous.run : initialRun),
    }));
  }

  return (
    <Page
      run={run}
      registry={registry}
      initialView={initialView}
      play={(control) => updateRun((current) => runAction(current, control))}
      dispatch={(event) => updateRun((current) => dispatch(current, event))}
      restart={() => setSession(undefined)}
    />
  );
}
