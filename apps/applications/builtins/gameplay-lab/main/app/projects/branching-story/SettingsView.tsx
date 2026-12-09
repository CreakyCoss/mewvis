import { branchingStoryDefinition } from "../../../game-design/gameplays/branching-story";
import { projectDesignFile } from "../paths";
import { type Project } from "../model";
import { type NarrativeModel } from "../../../game-design/gameplays/branching-story";

export function SettingsView({
  project,
  update,
  reload,
}: {
  project: Project<NarrativeModel>;
  update(change: (model: NarrativeModel) => void): void;
  reload(): void;
}) {
  const model = project.model;
  return (
    <section className="page-content">
      <div className="page-heading">
        <div>
          <h1>项目设置</h1>
          <p>
            {branchingStoryDefinition.name} · 规则 v
            {branchingStoryDefinition.simulator.version}
          </p>
        </div>
      </div>
      <section className="settings-section">
        <label className="form-field">
          项目名称
          <input
            aria-label="项目名称"
            maxLength={60}
            value={model.name}
            onChange={(e) =>
              update((m) => {
                m.name = e.target.value;
              })
            }
          />
        </label>
        <label className="form-field">
          项目目录
          <input readOnly value={project.path} />
        </label>
        <label className="form-field">
          方案文件
          <input readOnly value={projectDesignFile(project.path)} />
        </label>
        <button className="button" onClick={reload}>
          从项目文件重新读取
        </button>
      </section>
    </section>
  );
}
