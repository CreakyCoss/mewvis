import { ArrowRight, Layers3 } from "lucide-react";
import { useState } from "react";
import { SceneEditor } from "./index";

export function Demo() {
  const [open, setOpen] = useState(false);
  return open ? (
    <SceneEditor close={() => setOpen(false)} />
  ) : (
    <main className="scene-editor-root demo">
      <div className="demo-illustration" aria-hidden="true">
        {Array.from({ length: 30 }, (_, i) => (
          <span
            key={i}
            className={
              [7, 8, 9, 10, 13, 16, 19, 20, 21, 22].includes(i) ? "filled" : ""
            }
          />
        ))}
        <Layers3 size={34} />
      </div>
      <h1>场景编辑器</h1>
      <p>摆放组件，编辑属性，挂载行为，再运行当前场景。</p>
      <button
        type="button"
        className="button primary"
        onClick={() => setOpen(true)}
      >
        打开场景编辑器 <ArrowRight size={17} />
      </button>
    </main>
  );
}
