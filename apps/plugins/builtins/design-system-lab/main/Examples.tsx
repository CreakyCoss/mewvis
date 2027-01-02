import { Code2 } from "lucide-react";
import { ControlPreview, NotebookPreview, type NotebookModel } from "design-system/preview";
import type { AppearanceMode } from "design-system/lib/appearance";
import { ColorRamp, FeedbackColors } from "./Colors";
import { ShapeGuide, SpacingGuide, TypeGuide } from "./Foundations";
import type { Pair } from "./samples";
import { CopyValue, Ratios, ScenePicker, SectionTitle } from "./ui";

type ExampleProps = { model: NotebookModel; mode: AppearanceMode; pair: Pair };

export function FoundationOverview({ model, mode, pair }: ExampleProps) {
  const samples = pair[mode];
  return (
    <>
      <ColorRamp mode={mode} pair={pair} overview key={mode} />
      <FeedbackColors samples={samples} />
      <div className="lab-overview lab-divider">
        <div className="min-w-0">
          <TypeGuide samples={samples} compact />
          <ShapeGuide samples={samples} compact />
          <SpacingGuide samples={samples} compact />
        </div>
        <section className="lab-scenes min-w-0">
          <SectionTitle title="组件预览" page="components">
            <ScenePicker model={model} />
          </SectionTitle>
          <NotebookPreview model={model} />
          <Ratios samples={samples} />
        </section>
      </div>
      <NotebookControls model={model} />
    </>
  );
}

const example = `import { Button } from "design-system/components/ui/button";
import { Input } from "design-system/components/ui/input";
import { Switch } from "design-system/components/ui/switch";

export const NoteFields = ({ onSave }: { onSave: () => void }) => {
  return (
    <div className="grid gap-group rounded-panel bg-card p-inset">
      <label className="grid gap-2 text-label">
        标题
        <Input placeholder="输入笔记标题" />
      </label>
      <label className="flex items-center gap-2 text-label">
        <Switch /> 加入收藏
      </label>
      <Button type="button" onClick={onSave}>保存笔记</Button>
    </div>
  );
};`;

function NotebookControls({ model }: { model: NotebookModel }) {
  return (
    <section className="lab-divider">
      <SectionTitle title="表单与浮层">
        <span>笔记设置 · 组合示例</span>
      </SectionTitle>
      <div className="grid min-w-0 items-start gap-inset @[760px]/lab:grid-cols-2">
        <ControlPreview model={model} />
        <details className="min-w-0">
          <summary className="app-control-focus w-fit cursor-pointer text-label font-medium">
            <Code2 className="mx-2 inline size-icon" aria-hidden />
            查看组件用法
          </summary>
          <div className="lab-sample mt-3">
            <CopyValue value={example} label="复制组件示例" className="mb-3 text-primary">
              复制组件示例
            </CopyValue>
            <pre aria-label="笔记组件用法" tabIndex={0} className="app-control-focus overflow-auto text-caption">
              {example}
            </pre>
          </div>
        </details>
      </div>
    </section>
  );
}
